import { test } from 'node:test'
import assert from 'node:assert/strict'
import { current, database, products, signIn } from '../server/db.js'
import { setupCommunity } from '../server/community.js'
import { setupOrders, history, place, cancel } from '../server/orders.js'
import { setStaff, desk, adjustStock, advanceOrder } from '../server/operations.js'

const operator = { id: 'clerk', handle: 'Taylor' }
const shopper = { id: 'buyer', handle: 'Casey' }
function fixture(t) {
  const db = database(':memory:')
  t.after(() => db.close())
  setupOrders(db)
  setupCommunity(db)
  db.exec("INSERT INTO users(id,handle) VALUES('clerk','Taylor'),('buyer','Casey')")
  setStaff(db, 'grant', operator.handle)
  return db
}

test('changing staff access invalidates old sessions and never grants guest access', async (t) => {
  const db = fixture(t)
  const credentials = { handle: 'other', password: 'disposable-test-password', staff: true }
  const first = await signIn(db, 'register', credentials, '')
  assert.equal(desk(db, current(db, first)), null)
  assert.equal(desk(db, null), null)
  setStaff(db, 'grant', credentials.handle)
  assert.equal(current(db, first), undefined)
  const second = await signIn(db, 'login', credentials, '')
  const user = current(db, second)
  assert.ok(desk(db, user))
  setStaff(db, 'revoke', credentials.handle)
  assert.equal(current(db, second), undefined)
  assert.equal(desk(db, user), null)
})

test('stock corrections are staff-only, logged and reject stale or invalid counts', (t) => {
  const db = fixture(t)
  const expected = products(db)[0].stock
  const update = { product: 1, expected, available: expected + 1, reason: 'Received' }
  assert.throws(() => adjustStock(db, shopper, update), { status: 403 })
  for (const invalid of [
    { available: -1 },
    { available: 0.5 },
    { available: 1000 },
    { reason: 'Removed' },
    { product: 404 },
  ]) {
    assert.throws(() => adjustStock(db, operator, { ...update, ...invalid }))
  }
  assert.equal(desk(db, operator).audit.length, 0)
  adjustStock(db, operator, update)
  assert.equal(products(db)[0].stock, expected + 1)
  assert.throws(() => adjustStock(db, operator, update), { status: 409 })
  assert.equal(desk(db, operator).audit[0].handle, operator.handle)
})

const order = { items: [{ id: 1, qty: 1 }], method: 'Pickup', request: 'reference-of-order' }
const completed = 'Picked up'

test('handoff requires another staff account, the right step and a customer-only code', (t) => {
  const db = fixture(t)
  const before = products(db)[0].stock
  const { id } = place(db, shopper.id, order)
  const prepare = { id, expected: 'Reserved', next: 'Ready' }
  const collect = { id, expected: 'Ready', next: completed }
  assert.throws(() => advanceOrder(db, shopper, prepare), { status: 403 })
  setStaff(db, 'grant', shopper.handle)
  assert.throws(() => advanceOrder(db, shopper, prepare), { status: 403 })
  assert.throws(() => advanceOrder(db, operator, { ...prepare, next: completed }), { status: 409 })
  advanceOrder(db, operator, prepare)
  assert.throws(() => advanceOrder(db, operator, prepare), { status: 409 })
  const ready = history(db, shopper.id)[0]
  assert.match(ready.code, /^\d{6}$/)
  assert.equal(desk(db, operator).orders[0].code, undefined)
  assert.deepEqual(history(db, operator.id), [])
  assert.throws(() => advanceOrder(db, operator, { ...collect, code: '000000' }), { status: 400 })
  advanceOrder(db, operator, { ...collect, code: ready.code })
  const receipt = history(db, shopper.id)[0]
  assert.equal(receipt.status, completed)
  assert.equal(receipt.code, undefined)
  assert.equal(desk(db, operator).orders.length, 0)
  assert.equal(place(db, shopper.id, order).status, completed)
  assert.throws(() => cancel(db, shopper.id, id), { status: 409 })
  assert.throws(() => advanceOrder(db, operator, { ...collect, code: ready.code }), { status: 409 })
  assert.equal(products(db)[0].stock, before - 1)
})

test('a prepared hold still expires or cancels once and cannot be handed over afterwards', (t) => {
  const db = fixture(t)
  const before = products(db)[0].stock
  for (const request of [
    'cancellation-by-shopper',
    'cancellation-by-staff',
    'expiration-by-time',
  ]) {
    const { id } = place(db, shopper.id, { ...order, request })
    advanceOrder(db, operator, { id, expected: 'Reserved', next: 'Ready' })
    const { code } = history(db, shopper.id)[0]
    if (request === 'cancellation-by-shopper') cancel(db, shopper.id, id)
    else if (request === 'cancellation-by-staff')
      advanceOrder(db, operator, { id, expected: 'Ready', next: 'Cancelled' })
    else db.prepare("UPDATE orders SET created='2020-01-01T00:00:00.000Z' WHERE id=?").run(id)
    assert.throws(
      () => advanceOrder(db, operator, { id, expected: 'Ready', next: completed, code }),
      { status: 409 },
    )
    const receipt = cancel(db, shopper.id, id)
    assert.equal(receipt.status, request === 'expiration-by-time' ? 'Expired' : 'Cancelled')
    assert.equal(products(db)[0].stock, before)
  }
})

test('dispatch consumes stock, retains limits during shipping and cannot be cancelled', (t) => {
  const db = fixture(t)
  const before = products(db)[0].stock
  const { id } = place(db, shopper.id, { ...order, method: 'Delivery' })
  advanceOrder(db, operator, { id, expected: 'Reserved', next: 'Shipped' })
  const shipped = history(db, shopper.id)[0]
  assert.match(shipped.tracking, /^SIM-/)
  assert.throws(() => cancel(db, shopper.id, id), { status: 409 })
  const next = { ...order, items: [{ id: 1, qty: 2 }], request: 'another-order-request' }
  assert.throws(() => place(db, shopper.id, next), /per model/)
  db.prepare("UPDATE orders SET created='2020-01-01T00:00:00.000Z' WHERE id=?").run(id)
  advanceOrder(db, operator, { id, expected: 'Shipped', next: 'Delivered' })
  assert.equal(history(db, shopper.id)[0].tracking, shipped.tracking)
  assert.equal(products(db)[0].stock, before - 1)
  assert.equal(place(db, shopper.id, next).status, 'Reserved')
})
