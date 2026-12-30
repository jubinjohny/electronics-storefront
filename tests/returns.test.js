import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from '../server/http.js'
import { database } from '../server/db.js'
import { setStaff } from '../server/operations.js'

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'device-returns-'))
  const path = join(dir, 'test.sqlite')
  let base, server
  async function open() {
    server = app(path).listen(0, '127.0.0.1')
    await once(server, 'listening')
    base = 'http://127.0.0.1:' + server.address().port + '/api/'
  }
  const close = () => new Promise((resolve) => server.close(resolve))
  await open()
  const db = database(path)
  t.after(async () => {
    db.close()
    await close()
    rmSync(dir, { recursive: true, force: true })
  })
  async function session(handle) {
    let cookie = ''
    let user = 'visitor'
    async function call(path = 'store', data, status = 200) {
      const res = await fetch(base + path, {
        headers: { 'Content-Type': 'application/json', 'X-Shopper': user, cookie },
        method: data ? 'POST' : 'GET',
        body: JSON.stringify(data),
      })
      const result = await res.json()
      if (status === 'race') return res.status
      assert.equal(res.status, status, path + ' ' + (result.error ?? ''))
      cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie
      if (res.ok) user = result.user?.id || 'visitor'
      return result
    }
    if (handle) {
      const credentials = { handle, password: 'temporary-fixture' }
      await call('register', credentials)
      await call('logout', {})
      setStaff(db, 'grant', handle)
      await call('login', credentials)
    } else await call('guest', {})
    return call
  }
  return {
    db,
    session,
    restart: async () => {
      await close()
      await open()
    },
  }
}

const delivery = {
  method: 'Delivery',
  items: [
    { id: 1, qty: 2 },
    { id: 2, qty: 1 },
  ],
  request: 'delivery-returns',
}
async function dispatch(clerk, id) {
  await clerk('dispatch', { id, expected: 'Reserved', next: 'Shipped' })
  await clerk('dispatch', { id, expected: 'Shipped', next: 'Delivered' })
}

test('guest delivery does not extend access or allow a late claim after expiry', async (t) => {
  const { session, db } = await fixture(t)
  const clerk = await session('counter')
  const guest = await session()
  const { id, guestExpires } = (await guest()).user
  const order = (await guest('orders', delivery)).receipt.id
  await dispatch(clerk, order)
  const delivered = await guest()
  assert.ok(Number.isSafeInteger(guestExpires) && guestExpires > Date.now())
  assert.equal(delivered.user.guestExpires, guestExpires)
  assert.ok(Date.parse(delivered.orders[0].returns.until) > guestExpires)

  // An expired cookie and the original owner ID cannot recover the order.
  db.prepare('UPDATE sessions SET expires=? WHERE owner=?').run(Date.now(), id)
  const credentials = { handle: 'late-claim', password: 'temporary-fixture' }
  await guest('register', credentials, 412)
  await guest('return', { order, product: 1, qty: 1, reason: 'Damaged', revision: 0 }, 412)
  const expired = await guest()
  assert.equal(expired.user, null)
  assert.deepEqual(expired.orders, [])
  const fresh = await guest('register', credentials)
  assert.notEqual(fresh.user.id, id)
  assert.deepEqual(fresh.orders, [])
  await guest('return', { order, product: 1, qty: 1, reason: 'Damaged', revision: 0 }, 404)
})

test('guest can return a partial delivery, withdraw, and recover the remaining quantity after restart', async (t) => {
  const { session, restart } = await fixture(t)
  const clerk = await session('counter')
  const customer = await session()
  const other = await session()
  const order = (await customer('orders', delivery)).receipt.id
  const request = { order, product: 1, qty: 1, reason: 'Changed my mind', revision: 0 }
  await customer('return', request, 409)
  await dispatch(clerk, order)
  await other('return', request, 404)
  for (const bad of [{ qty: 0 }, { qty: 0.1 }, { qty: 3 }, { reason: '???' }]) {
    await customer('return', { ...request, ...bad }, 400)
  }
  await customer('return', { ...request, product: 5 }, 409)
  const requested = await customer('return', request)
  const { id } = requested.orders[0].returns.records[0]
  assert.equal(requested.desk, null)
  assert.equal(requested.orders[0].returns.choices.length, 1)
  await other('withdraw-return', { id }, 409)
  await customer('inspect-return', { id, outcome: 'Restocked' }, 403)
  await customer('withdraw-return', { id })
  await clerk('inspect-return', { id, outcome: 'Restocked' }, 409)
  await customer('return', request, 409)
  const next = await customer('return', { ...request, revision: 1 })
  const nextId = next.orders[0].returns.records[0].id
  await restart()
  const before = await clerk()
  assert.equal(before.desk.returns.pending[0].handle, null)
  const another = await session('receiving')
  const decision = { id: nextId, outcome: 'Restocked', qty: 80, product: 2 }
  const results = await Promise.all(
    [clerk, another].map((user) => user('inspect-return', decision, 'race')),
  )
  assert.deepEqual(results.sort(), [200, 409])
  const after = await clerk()
  assert.equal(after.products[0].stock, before.products[0].stock + 1)
  assert.equal(after.products[1].stock, before.products[1].stock)
  assert.equal(after.desk.stockVersions[1], before.desk.stockVersions[1] + 1)
  assert.equal(after.desk.audit[0].available, before.products[0].stock + 1)
  assert.equal((await customer()).orders[0].returns.choices[0].remaining, 1)
  await customer('return', { ...request, qty: 2, revision: 2 }, 400)
  await customer('return', { ...request, revision: 1 }, 409)
  await customer('logout', {})
  assert.deepEqual((await other()).orders, [])
  await customer('return', request, 401)
})

test('only independent staff can decline or receive a faulty device, even after the request window ends', async (t) => {
  const { session, db } = await fixture(t)
  const clerk = await session('staff')
  const customer = await session('owner')
  const order = (await customer('orders', delivery)).receipt.id
  await dispatch(clerk, order)
  const data = { order, product: 2, qty: 1, reason: 'Not working', revision: 0 }
  const first = await customer('return', data)
  const { id } = first.orders[0].returns.records[0]
  await customer('inspect-return', { id, outcome: 'Inspection' }, 403)
  await clerk('inspect-return', { id, outcome: 'Restocked' }, 400)
  await clerk('inspect-return', { id, outcome: 'Declined' }, 400)
  await clerk('inspect-return', { id, outcome: 'Declined', explanation: 'Missing parts' })
  const second = await customer('return', { ...data, revision: 1 })
  const next = second.orders[0].returns.records[0]
  db.prepare("UPDATE order_events SET changed=? WHERE state='Delivered' AND order_id=?").run(
    new Date(Date.now() - 14 * 86400000).toISOString(),
    order,
  )
  await customer('return', { ...data, product: 1 }, 409)
  const final = await clerk('inspect-return', { id: next.id, outcome: 'Inspection' })
  assert.deepEqual(final.products, first.products)
  assert.deepEqual(final.desk.audit, [])
  const { returns } = (await customer()).orders[0]
  assert.equal(returns.closed, true)
  assert.deepEqual(returns.choices, [])
  assert.deepEqual(
    returns.records.map((r) => r.state),
    ['Inspection', 'Declined'],
  )
  assert.equal(returns.records[1].explanation, 'Missing parts')
})
