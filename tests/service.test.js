import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { app } from '../server/http.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('checkout persists after restart and logout restricts receipt visibility', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'test-store-'))
  let server,
    base,
    cookie = '',
    shopper = 'visitor'
  const open = async () => {
    server = app(join(dir, 'test.db'))
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = 'http://127.0.0.1:' + server.address().port + '/api/'
  }
  const close = () => new Promise((resolve) => server.close(resolve))
  t.after(async () => {
    if (server.listening) await close()
    rmSync(dir, { recursive: true, force: true })
  })
  await open()
  async function call(op, data, status = 200) {
    const response = await fetch(base + op, {
      headers: { 'Content-Type': 'application/json', 'X-Shopper': shopper, cookie },
      method: data ? 'POST' : 'GET',
      body: JSON.stringify(data),
    })
    assert.equal(response.status, status)
    cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie
    const state = await response.json()
    if (response.ok) shopper = state.user?.id || 'visitor'
    return state
  }
  const body = { items: [{ id: 1, qty: 1 }], method: 'Delivery', request: 'one-unique-request' }
  await call('orders', body, 401)
  const visitor = await call('guest', {})
  const guest = shopper
  shopper = 'visitor'
  for (const op of ['guest', 'orders', 'cancel', 'visit', 'review', 'logout']) {
    await call(op, body, 412)
  }
  assert.deepEqual((await call('store')).orders, [])
  assert.equal(shopper, guest)
  const receipt = (await call('orders', body)).receipt
  await close()
  await open()
  const after = await call('store')
  assert.deepEqual(after.orders, [receipt])
  const visit = { product: 1, starts: after.slots[0] }
  await call('visit', visit)
  const signedOut = await call('logout', {})
  assert.deepEqual(signedOut.orders, [])
  assert.deepEqual(signedOut.products, visitor.products)
  assert.ok(signedOut.slots.includes(visit.starts))

  // Member logout preserves holds. A failed login must also preserve the active guest's holds.
  const credentials = { handle: 'shopper', password: 'testing-guest-holds' }
  await call('register', credentials)
  const member = await call('orders', body)
  assert.deepEqual((await call('logout', {})).products, member.products)
  await call('guest', {})
  await call('orders', body)
  await call('visit', visit)
  await call('login', { ...credentials, password: 'wrong-password' }, 401)
  assert.equal((await call('store')).mine.length, 1)
  const loggedIn = await call('login', credentials)
  assert.deepEqual(loggedIn.orders, member.orders)
  assert.deepEqual(loggedIn.products, member.products)
  assert.ok(loggedIn.slots.includes(visit.starts))

  await call('logout', {})
  await call('guest', {})
  await call('orders', body)
  await call('visit', visit)
  const db = new DatabaseSync(join(dir, 'test.db'))
  db.exec('UPDATE sessions SET expires=0')
  db.close()
  const expired = await call('store')
  assert.equal(expired.user, null)
  assert.deepEqual(expired.products, member.products)
  assert.ok(expired.slots.includes(visit.starts))
})
