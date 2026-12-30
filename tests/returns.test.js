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

async function member(session, handle) {
  const call = await session()
  await call('register', { handle, password: 'temporary-fixture' })
  return call
}

test('only a saved private code recovers one fulfilled receipt after natural expiry and restart', async (t) => {
  const { session, db, restart } = await fixture(t)
  const clerk = await session('counter')
  const guest = await session()
  const { guestExpires } = (await guest()).user
  const order = (await guest('orders', delivery)).receipt.id
  const first = await guest('receipt-code', { order })
  const { privateCode: code } = await guest('receipt-code', { order })
  assert.notEqual(first.privateCode, code)
  assert.match(code, /^[\w-]{43}$/)
  assert.ok(!JSON.stringify(await guest()).includes(code))
  assert.ok(!JSON.stringify(await clerk()).includes(code))
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM guest_receipts').all()).includes(code))
  await clerk('claim-receipt', { code }, 403)
  await guest('claim-receipt', { code }, 403)
  await (await session())('receipt-code', { order }, 404)
  await (await member(session, 'early'))('claim-receipt', { code }, 409)
  await dispatch(clerk, order)
  const request = { order, product: 1, qty: 1, reason: 'Damaged', revision: 0 }
  const before = await guest('return', request)
  const extra = (await guest('orders', { ...delivery, request: 'a-second-guest-order' })).receipt
  await dispatch(clerk, extra.id)
  await restart()
  t.mock.method(Date, 'now', () => guestExpires)
  assert.deepEqual((await guest()).orders, [])
  const a = await member(session, 'recipient')
  const b = await member(session, 'other')
  await a('claim-receipt', { code: order }, 400)
  await a('claim-receipt', { code: first.privateCode }, 400)
  const result = await Promise.all([a, b].map((call) => call('claim-receipt', { code }, 'race')))
  assert.deepEqual([...result].sort(), [200, 400])
  const winner = result[0] === 200 ? a : b
  const other = result[0] === 200 ? b : a
  await restart()
  const recovered = await winner()
  assert.equal(recovered.orders.length, 1)
  assert.equal(recovered.orders[0].id, order)
  assert.deepEqual(recovered.orders[0].returns, before.orders[0].returns)
  assert.equal(recovered.orders[0].claimExpiry, undefined)
  assert.deepEqual((await other()).orders, [])
  await other('claim-receipt', { code }, 400)
  await other('return', { ...request, product: 2 }, 404)
  await winner('withdraw-return', { id: recovered.orders[0].returns.records[0].id })
  await winner('return', { ...request, revision: 1 })
  assert.equal(db.prepare('SELECT count(*) AS n FROM guest_receipts').get().n, 0)
})

test('explicit session changes, cancellation and revocation discard codes', async (t) => {
  const { session, db } = await fixture(t)
  const credentials = { handle: 'recipient', password: 'temporary-fixture' }
  await member(session, credentials.handle)
  const clerk = await session('counter')
  for (const action of ['logout', 'login', 'register', 'revoke', 'cancel']) {
    const guest = await session()
    const order = (await guest('orders', { ...delivery, items: [{ id: 1, qty: 1 }] })).receipt.id
    if (action !== 'cancel') await dispatch(clerk, order)
    await guest('receipt-code', { order })
    if (action === 'revoke') await guest('receipt-code', { order, revoke: true })
    else if (action === 'cancel') await guest('cancel', { id: order })
    else if (action === 'register') await guest('register', { ...credentials, handle: 'upgraded' })
    else await guest(action, credentials)
    assert.equal(db.prepare('SELECT count(*) AS n FROM guest_receipts').get().n, 0)
  }
})

test('a code issued for a pickup recovers the receipt without restoring the collection code', async (t) => {
  const { session } = await fixture(t)
  const guest = await session()
  const clerk = await session('counter')
  const { receipt, user } = await guest('orders', { ...delivery, method: 'Pickup' })
  const id = receipt.id
  const { privateCode } = await guest('receipt-code', { order: id })
  await clerk('dispatch', { id, expected: 'Reserved', next: 'Ready' })
  const { code } = (await guest()).orders[0]
  await clerk('dispatch', { id, expected: 'Ready', next: 'Picked up', code })
  t.mock.method(Date, 'now', () => user.guestExpires)
  const customer = await member(session, 'recipient')
  const result = await customer('claim-receipt', { code: privateCode })
  assert.equal(result.orders[0].status, 'Picked up')
  assert.equal(result.orders[0].code, undefined)
  assert.equal(result.orders[0].returns.closed, false)
})

test('claim attempts are limited per account across restarts and a code has a hard expiry', async (t) => {
  const { session, restart } = await fixture(t)
  const guest = await session()
  const order = (await guest('orders', delivery)).receipt.id
  const { privateCode: code, orders } = await guest('receipt-code', { order })
  await dispatch(await session('counter'), order)
  const expiry = orders[0].claimExpiry
  t.mock.method(Date, 'now', () => expiry)
  const customer = await member(session, 'recipient')
  await customer('claim-receipt', { code }, 400)
  for (let n = 0; n < 5; n++) await customer('claim-receipt', { code: 'invalid' }, 400)
  await restart()
  await customer('claim-receipt', { code }, 429)
  const other = await member(session, 'other')
  await other('claim-receipt', { code }, 400)
})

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
