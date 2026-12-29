import { test } from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../server/http.js'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('checkout persists after restart and logout restricts receipt visibility', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'test-store-'))
  let server,
    base,
    cookie = ''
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
      headers: { 'Content-Type': 'application/json', cookie },
      method: data ? 'POST' : 'GET',
      body: JSON.stringify(data),
    })
    assert.equal(response.status, status)
    cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie
    return response.json()
  }
  const body = { items: [{ id: 1, qty: 1 }], method: 'Delivery', request: 'one-unique-request' }
  await call('orders', body, 401)
  await call('guest', {})
  const receipt = (await call('orders', body)).receipt
  await close()
  await open()
  const after = await call('store')
  assert.deepEqual(after.orders, [receipt])
  await call('logout', {})
  assert.deepEqual((await call('store')).orders, [])
})
