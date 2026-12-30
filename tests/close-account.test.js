import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closeCustomer } from '../server/close-account.js'
import { database, current, signIn, issueRecovery } from '../server/db.js'
import { setupCommunity } from '../server/community.js'
import { setupOrders } from '../server/orders.js'

const details = { handle: 'sam_123', password: 'temporary-customer', confirmed: true }

async function customer(t) {
  const db = database(':memory:')
  t.after(() => db.close())
  setupCommunity(db)
  setupOrders(db)
  const token = await signIn(db, 'register', details, '')
  return { db, token, id: current(db, token).id }
}

test('closure revokes sessions and codes without connecting a reused name to past activity', async t => {
  const { db, token, id } = await customer(t)
  const another = await signIn(db, 'login', details, '')
  const guest = await signIn(db, 'guest', {}, '')
  issueRecovery(db, details.handle)
  db.prepare("INSERT INTO reviews VALUES (1,?,5,'Good demo')").run(id)
  await assert.rejects(closeCustomer(db, guest, details), /Sign in/)
  await assert.rejects(closeCustomer(db, token, { ...details, confirmed: false }), /Confirm/)
  await assert.rejects(closeCustomer(db, token, { ...details, password: 'wrong-password' }), /password/)
  assert.equal(current(db, token).id, id)
  await closeCustomer(db, token, details)
  assert.equal(current(db, token), undefined)
  assert.equal(current(db, another), undefined)
  assert.ok(current(db, guest))
  for (const table of ['reviews', 'password_resets', 'sessions']) {
    assert.equal(db.prepare('SELECT 1 FROM ' + table + ' WHERE owner=?').get(id), undefined)
  }
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(id)
  assert.deepEqual([user.handle, user.verifier, user.salt], [null, null, null])
  await assert.rejects(signIn(db, 'login', details, ''), /Incorrect/)
  const later = await signIn(db, 'register', details, '')
  assert.notEqual(current(db, later).id, id)
})

test('a sign-out during password verification cancels closure', async t => {
  const { db, token, id } = await customer(t)
  const pending = closeCustomer(db, token, details)
  db.prepare('DELETE FROM sessions WHERE owner=?').run(id)
  await assert.rejects(pending, /session changed/)
  assert.equal(db.prepare('SELECT handle FROM users WHERE id=?').get(id).handle, details.handle)
})

test('staff, visits and outstanding reservations block closure without losing access', async t => {
  const { db, token, id } = await customer(t)
  const close = () => closeCustomer(db, token, details)
  db.prepare('INSERT INTO staff VALUES(?)').run(id)
  await assert.rejects(close(), /Staff/)
  db.exec('DELETE FROM staff')
  const future = new Date(Date.now() + 86400000).toISOString()
  db.prepare("INSERT INTO appointments(owner,product,starts,revision) VALUES(?,1,?,'first')").run(id, future)
  await assert.rejects(close(), /visits/)
  db.exec('DELETE FROM appointments')
  db.prepare("INSERT INTO visit_log VALUES('test',?,1,?,'In progress',?,NULL)").run(id, future, future)
  await assert.rejects(close(), /visits/)
  db.exec("UPDATE visit_log SET stage='Completed'")
  db.prepare("INSERT INTO orders VALUES('first',?,'first',?,100,'Pickup',?,'Ready')")
    .run(id, JSON.stringify([{ id: 1, qty: 1 }]), new Date().toISOString())
  await assert.rejects(close(), /active/)
  assert.equal(current(db, token).id, id)
  db.exec("UPDATE orders SET status='Picked up'")
  db.prepare("INSERT INTO order_events VALUES('first','Picked up',?,?,NULL)").run(new Date().toISOString(), id)
  await assert.rejects(close(), /return windows/)
  db.exec("UPDATE order_events SET changed='2000-01-01T00:00:00Z'")
  db.exec("INSERT INTO item_returns VALUES('r','first',1,1,'Wrong model','2000-01-02',NULL,'Requested',NULL,NULL)")
  await assert.rejects(close(), /pending returns/)
  db.exec("UPDATE item_returns SET state='Withdrawn'")
  await close()
  assert.equal(current(db, token), undefined)
  assert.equal(db.prepare('SELECT owner FROM orders').get().owner, id)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
})
