import assert from 'node:assert/strict'
import { once } from 'node:events'
import { request } from 'node:http'
import test from 'node:test'
import { app } from '../server/http.js'

const host = 'showcase.example:8443'
const site = 'https://' + host

test('reject invalid deployment origins and development middleware before opening storage', () => {
  for (const origin of [
    '',
    'http://demo.example',
    site + '/',
    site + '/store',
    site + '?x=1',
    site + '#home',
    'https://user@showcase.example',
    'https://one.example,https://two.example',
  ]) {
    assert.throws(() => app(':memory:', null, origin), /STORE_ORIGIN/)
  }
  assert.throws(() => app(':memory:', {}, site), /STORE_ORIGIN/)
})

test('a proxy must preserve the expected host and browser origin for secure sessions', async (t) => {
  const server = app(':memory:', null, site).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  function call(action, headers = {}, data) {
    return new Promise((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port: server.address().port,
          path: '/api/' + action,
          method: data ? 'POST' : 'GET',
          headers: { host, 'content-type': 'application/json', 'x-shopper': 'visitor', ...headers },
        },
        async (res) => {
          let body = ''
          for await (const chunk of res) body += chunk
          resolve({
            status: res.statusCode,
            cookie: res.headers['set-cookie']?.[0],
            body: JSON.parse(body),
          })
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify(data))
    })
  }
  assert.equal((await call('store', { host: 'localhost', 'x-forwarded-host': host })).status, 403)
  assert.equal((await call('store')).status, 200)
  for (const headers of [
    {},
    { origin: 'null' },
    { origin: 'https://showcase.example' },
    { origin: 'http://' + host, 'x-forwarded-proto': 'https' },
  ]) {
    assert.equal((await call('register', headers, {})).status, 403)
  }
  const account = await call(
    'register',
    { origin: site },
    { handle: 'customer', password: 'test-passphrase' },
  )
  assert.equal(account.status, 200)
  assert.match(
    account.cookie,
    /^__Host-shop_\w+=\w+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=604800; Secure$/,
  )
  const cookie = account.cookie.split(';')[0]
  assert.equal((await call('store', { cookie })).body.user.handle, 'customer')
  assert.equal((await call('store', { cookie: cookie.replace('__Host-', '') })).body.user, null)
  const logout = await call(
    'logout',
    { origin: site, cookie, 'x-shopper': account.body.user.id },
    {},
  )
  assert.equal(logout.status, 200)
  assert.match(logout.cookie, /^__Host-shop_\w+=; .*Max-Age=0; Secure$/)
  assert.equal((await call('store', { cookie })).body.user, null)
})
