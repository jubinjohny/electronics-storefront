import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app } from '../server/http.js'
import { database, digest, signIn, current, issueRecovery, resetPassword } from '../server/db.js'
import { setStaff } from '../server/operations.js'

test('operator codes are account-specific and expire or become invalid when staff access changes', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const member = { handle: 'shopper', password: 'temporary-first-password' }
  const session = await signIn(db, 'register', member, '')
  const guest = await signIn(db, 'guest', {}, '')
  assert.throws(() => issueRecovery(db, 'missing'), /Could not issue/)
  const first = issueRecovery(db, member.handle)
  const second = issueRecovery(db, member.handle)
  const stored = db.prepare('SELECT token,expires FROM password_resets').all()
  assert.equal(stored.length, 1)
  assert.equal(stored[0].token, digest(second))
  assert.ok(stored[0].expires > Date.now() && stored[0].expires <= Date.now() + 600_000)
  const reset = (code, newPassword = 'replacement-password') =>
    resetPassword(db, { handle: member.handle, code, newPassword })
  await assert.rejects(reset(first), /reset code/)
  await assert.rejects(reset(second, 'short'), /10–128/)
  await assert.rejects(reset(second, member.password), /different/)
  db.prepare('UPDATE password_resets SET expires=?').run(Date.now())
  await assert.rejects(reset(second), /reset code/)
  assert.equal(current(db, session).handle, member.handle)
  const pending = issueRecovery(db, member.handle)
  setStaff(db, 'grant', member.handle)
  await assert.rejects(reset(pending), /reset code/)
  assert.equal(current(db, guest).handle, null)
})

test('an in-flight sign-in cannot restore a revoked session after credential rotation', async (t) => {
  const db = database(':memory:')
  t.after(() => db.close())
  const member = { handle: 'member', password: 'temporary-first-password' }
  await signIn(db, 'register', member, '')
  await signIn(db, 'register', { handle: 'replacement', password: 'temporary-second-password' }, '')
  const pending = signIn(db, 'login', member, '')
  // Simulate a committed reset between reading the previous verifier and completing scrypt.
  db.exec(`UPDATE users SET (salt,verifier)=(SELECT salt,verifier FROM users WHERE handle='replacement')
    WHERE handle='member'; DELETE FROM sessions;`)
  await assert.rejects(pending, { status: 401 })
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 0)
})

test('the CLI issues one code, concurrent resets consume it once and revoke only the owner sessions', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'store-recovery-'))
  const file = join(dir, 'members.sqlite')
  const server = app(file).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  })
  const base = 'http://127.0.0.1:' + server.address().port + '/api/'
  const member = { handle: 'sample', password: 'temporary-account-password' }
  const newPassword = 'replacement-demo-password'
  async function post(action, data, cookie = '', shopper = 'visitor') {
    const response = await fetch(base + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopper': shopper, cookie },
      body: JSON.stringify(data),
    })
    return {
      status: response.status,
      body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    }
  }
  const state = async (cookie) =>
    await (await fetch(base + 'store', { headers: { cookie } })).json()
  const first = await post('register', member)
  const second = await post('login', member)
  const other = await post('register', { ...member, handle: 'other' })
  const guest = await post('guest', {})
  const command = fileURLToPath(new URL('../server/recovery.js', import.meta.url))
  const code = execFileSync(process.execPath, [command], {
    input: 'SAMPLE\n',
    encoding: 'utf8',
    env: { ...process.env, STORE_DB: file },
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim()
  assert.match(code, /^[a-zA-Z0-9_-]{32}$/)
  assert.ok(!JSON.stringify(await state(first.cookie)).includes(code))
  const data = { handle: member.handle, code, newPassword }
  const bad = await post('reset', { ...data, code: 'invalid' })
  assert.equal(bad.status, 400)
  assert.deepEqual(await post('reset', { ...data, handle: 'missing' }), bad)
  assert.deepEqual(await post('reset', { ...data, handle: 'other' }), bad)
  assert.equal((await post('reset', data, first.cookie, first.body.user.id)).status, 409)
  const attempt = () => post('reset', data, guest.cookie, guest.body.user.id)
  const results = await Promise.all([attempt(), attempt()])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
  assert.deepEqual(
    results.find((r) => r.status === 200),
    { status: 200, body: { ok: true }, cookie: undefined },
  )
  assert.deepEqual(await attempt(), bad)
  assert.equal((await state(first.cookie)).user, null)
  assert.equal((await state(second.cookie)).user, null)
  assert.deepEqual((await state(other.cookie)).user, other.body.user)
  assert.deepEqual((await state(guest.cookie)).user, guest.body.user)
  assert.equal((await post('login', member)).status, 401)
  const restored = await post('login', { ...member, password: newPassword })
  assert.deepEqual(restored.body.user, first.body.user)
})
