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
