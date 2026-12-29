import test from 'node:test'
import assert from 'node:assert/strict'
import { database, current, signIn, products } from '../server/db.js'

test('account login rotates sessions and never stores a clear password', async () => {
  const db = database(':memory:')
  const credentials = { handle: 'river', password: 'only-for-testing' }
  const guest = await signIn(db, 'guest', {}, '')
  assert.equal(current(db, guest).handle, null)
  const guestId = current(db, guest).id
  const registered = await signIn(db, 'register', credentials, guest)
  assert.equal(current(db, guest), undefined)
  assert.equal(current(db, registered).handle, 'river')
  assert.equal(current(db, registered).id, guestId)
  const row = db.prepare('SELECT * FROM users WHERE handle=?').get('river')
  assert.equal(row.verifier.length, 64)
  await assert.rejects(signIn(db, 'register', credentials, ''), /taken/)
  await assert.rejects(
    signIn(db, 'login', { ...credentials, password: 'wrong-password' }, ''),
    /Incorrect/,
  )
  const login = await signIn(db, 'login', credentials, registered)
  assert.equal(current(db, registered), undefined)
  assert.equal(current(db, login).id, row.id)
  assert.equal(products(db).length, 5)
  db.close()
})

test('signing in to an existing account leaves guest ownership separate', async () => {
  const db = database(':memory:')
  const credentials = { handle: 'brook', password: 'only-for-testing' }
  const member = await signIn(db, 'register', credentials, '')
  const guest = await signIn(db, 'guest', {}, '')
  const guestId = current(db, guest).id
  await assert.rejects(signIn(db, 'register', credentials, guest), /taken/)
  assert.equal(current(db, guest).handle, null)
  const signedIn = await signIn(db, 'login', credentials, guest)
  assert.equal(current(db, signedIn).id, current(db, member).id)
  assert.notEqual(current(db, signedIn).id, guestId)
  assert.equal(current(db, guest), undefined)
  db.close()
})
