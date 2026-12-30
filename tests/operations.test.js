import { test } from 'node:test'
import assert from 'node:assert/strict'
import { current, database, products, signIn } from '../server/db.js'
import { setupCommunity } from '../server/community.js'
import { setupOrders } from '../server/orders.js'
import { setStaff, desk, adjustStock } from '../server/operations.js'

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
