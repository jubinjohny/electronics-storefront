import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database, products } from '../server/db.js'
import { setupOrders, place, history, cancel, expire } from '../server/orders.js'

function fixture() {
  const db = database(':memory:')
  setupOrders(db)
  db.exec("INSERT INTO users(id) VALUES('one'),('two')")
  return db
}
const order = {
  items: [{ id: 1, qty: 2, price: 1 }],
  request: 'order-number-123',
  method: 'Pickup',
}
test('totals come from inventory and request retries reserve only once', () => {
  const db = fixture()
  const p = products(db)[0]
  const first = place(db, 'one', order)
  assert.equal(first.total, 2 * p.price)
  assert.deepEqual(place(db, 'one', order), first)
  assert.throws(() => place(db, 'one', { ...order, method: 'Delivery' }), /already used/)
  assert.equal(products(db)[0].stock, p.stock - 2)
  assert.deepEqual(history(db, 'two'), [])
  assert.throws(() => cancel(db, 'two', first.id), /not found/)
  cancel(db, 'one', first.id)
  cancel(db, 'one', first.id)
  assert.equal(products(db)[0].stock, p.stock)
  assert.equal(history(db, 'one')[0].status, 'Cancelled')
  db.close()
})
test('recover the original quote across catalog edits without accepting a different cart', (t) => {
  const db = fixture()
  t.after(() => db.close())
  const items = [
    { id: 1, qty: 1 },
    { id: 2, qty: 1 },
  ]
  const first = place(db, 'one', { ...order, items })
  const stock = products(db)
  const lines = first.lines.map((line) => ({
    ...line,
    name: 'Previous ' + line.name,
    price: line.price - 100,
  }))
  const total = first.total - 200
  db.prepare('UPDATE orders SET lines=?, total=? WHERE id=?').run(
    JSON.stringify(lines),
    total,
    first.id,
  )
  assert.deepEqual(place(db, 'one', { ...order, items: [...items].reverse() }), {
    ...first,
    lines,
    total,
  })
  for (const changed of [[items[0]], [items[0], items[0]], [items[0], { id: 2, qty: 2 }]]) {
    assert.throws(() => place(db, 'one', { ...order, items: changed }), { status: 409 })
  }
  assert.deepEqual(products(db), stock)
  assert.equal(history(db, 'one').length, 1)
})

test('failed orders roll back the entire cart', () => {
  const db = fixture()
  const before = products(db)
  for (const item of [
    { id: 2, qty: 50 },
    { id: 2, qty: -1 },
    { id: 1, qty: 1 },
    { id: 42, qty: 1 },
    { id: 2, qty: 1.2 },
    null,
  ]) {
    assert.throws(() => place(db, 'one', { ...order, items: [...order.items, item] }))
    assert.deepEqual(products(db), before)
    assert.deepEqual(history(db, 'one'), [])
  }
  db.prepare('UPDATE stock SET qty=0 WHERE id=2').run()
  const outOfStock = products(db)
  assert.throws(
    () => place(db, 'one', { ...order, items: [...order.items, { id: 2, qty: 1 }] }),
    /Not enough stock/,
  )
  assert.deepEqual(products(db), outOfStock)
  assert.deepEqual(history(db, 'one'), [])
  db.close()
})

test('expiry returns inventory exactly once, retaining the original receipt for retries', () => {
  const db = fixture()
  const before = products(db)
  const first = place(db, 'one', order)
  const end = Date.parse(first.expires)
  assert.equal(end - Date.parse(first.created), 72 * 3600000)
  expire(db, end - 1)
  assert.equal(products(db)[0].stock, before[0].stock - 2)
  expire(db, end)
  expire(db, end + 1)
  assert.equal(cancel(db, 'one', first.id).status, 'Expired')
  assert.deepEqual(place(db, 'one', order), { ...first, status: 'Expired' })
  assert.deepEqual(products(db), before)
  db.close()
})

test('per-model and account limits apply across orders, including mixed handoff methods', () => {
  const db = fixture()
  const item = (id, qty = 2) => ({ id, qty })
  const submit = (request, items) => place(db, 'one', { ...order, items, request })
  assert.throws(() => submit('single-model-over', [item(1, 3)]), /per model/)
  const first = place(db, 'one', { ...order, method: 'Delivery' })
  assert.throws(() => submit('second-hold-over', [item(1, 1)]), /per model/)
  const before = products(db)
  assert.throws(() => submit('total-count-over', [item(2), item(3), item(4), item(5)]), /8 devices/)
  assert.deepEqual(products(db), before)
  const second = submit('complete-the-limit', [item(2), item(3), item(4)])
  assert.deepEqual(submit('complete-the-limit', [item(2), item(3), item(4)]), second)
  assert.throws(() => submit('ninth-device-over', [item(5, 1)]), /8 devices/)
  assert.equal(place(db, 'two', order).status, 'Reserved')
  cancel(db, 'one', first.id)
  assert.equal(submit('replace-cancelled', [item(1)]).status, 'Reserved')
  expire(db, Date.now() + 72 * 3600000)
  assert.equal(submit('replace-expired', [item(1)]).status, 'Reserved')
  db.close()
})
