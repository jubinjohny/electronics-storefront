import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { build } from 'vite'
import { app } from '../server/http.js'
import { database, signIn } from '../server/db.js'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import catalog from '../catalog.json' with { type: 'json' }

test('compiled client, real HTTP and SQLite complete the shopper journey', async (t) => {
  await build({ logLevel: 'error' })
  const dir = mkdtempSync(join(tmpdir(), 'store-flow-'))
  const file = join(dir, 'test.sqlite')
  const employee = { handle: 'floor-staff', password: 'temporary-staff-password' }
  const db = database(file)
  await signIn(db, 'register', employee, '')
  db.close()
  const staff = fileURLToPath(new URL('../server/staff.js', import.meta.url))
  execFileSync(process.execPath, [staff, 'grant', employee.handle], {
    env: { ...process.env, STORE_DB: file },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const server = app(file).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    rmSync(dir, { recursive: true, force: true })
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const fetchHTTP = globalThis.fetch
  const html = await (await fetchHTTP(base)).text()
  const { window } = new JSDOM(html, { url: base })
  const { document, Event } = window
  t.after(() => window.close())
  Object.assign(globalThis, { window, document })
  for (const key of [
    'Document',
    'ShadowRoot',
    'Element',
    'SVGElement',
    'Node',
    'MutationObserver',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'localStorage',
    'Event',
    'MouseEvent',
  ]) {
    Object.defineProperty(globalThis, key, { value: window[key], configurable: true })
  }
  // jsdom has no native top layer or layout. Track the dialog lifecycle separately from visual checks.
  window.HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  window.HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  window.scrollTo = window.HTMLElement.prototype.scrollIntoView = () => {}
  const errors = []
  t.mock.method(console, 'error', (...args) => errors.push(String(args[0])))
  t.after(() => assert.deepEqual(errors, []))
  let cookie = '',
    fail = false,
    accepted = 0
  globalThis.fetch = async (url, options = {}) => {
    const response = await fetchHTTP(new URL(url, base), {
      ...options,
      headers: { ...options.headers, cookie },
    })
    cookie = response.headers.get('set-cookie')?.split(';')[0] || cookie
    if (url === '/api/orders' && response.ok) {
      accepted++
      if (fail) throw new Error('Connection interrupted')
    }
    return response
  }
  const one = (s) => document.querySelector(s)
  const all = (s) => Array.from(document.querySelectorAll(s))
  const button = (label) => all('button').find((b) => b.textContent.trim() === label)
  async function until(fn, msg) {
    for (let n = 0; n < 200; n++) {
      if (fn()) return
      await wait(10)
    }
    assert.fail(msg + ' · ' + (one('[role=alert]')?.textContent || 'no error message'))
  }
  async function click(el) {
    if (typeof el === 'string') el = one(el)
    assert.ok(el && !el.disabled, 'Missing or disabled control')
    el.click()
    await wait(5)
  }
  async function fill(selector, value) {
    const el = one(selector)
    assert.ok(el, selector)
    el.value = value
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    await wait(5)
  }
  await import(new URL('../dist' + one('script').getAttribute('src'), import.meta.url))
  await until(() => one('.price button:not(:disabled)'), 'Load inventory')
  assert.equal(all('.card').length, 5)
  assert.equal(all('#collection h1').length, 1)
  assert.equal(all('#collection .card h2').length, 5)
  await click(button('Laptops'))
  assert.equal(all('.card').length, 2)
  await fill('.options select', '512 GB')
  assert.equal(all('.card').length, 1)
  assert.equal(one('.card h2').textContent, 'Travel Laptop')
  await fill('.options label:nth-child(2) select', '750')
  assert.ok(one('.empty'))
  await click(button('Clear filters'))
  assert.equal(all('.card').length, 2)
  await click('.logo')
  assert.equal(all('.card').length, 5)
  await fill('[type=search]', 'Missing item')
  assert.ok(one('.empty'))
  await click('.logo')
  assert.equal(all('.card').length, 5)
  await fill('[aria-label="Sort by"]', 'Low price')
  assert.equal(
    one('.card h2').textContent,
    catalog.products.toSorted((a, b) => a.price - b.price)[0].name,
  )
  await click('.heart')
  await click('[aria-label="Saved"]')
  assert.equal(all('.card').length, 1)
  await click('.logo')
  await click(all('.compare input')[0])
  await click(all('.compare input')[1])
  await click('.tray .action')
  assert.equal(all('thead th').length, 3)
  one('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
  await wait(5)
  assert.ok(!one('dialog').open)
  await click('.photo')
  await click('[aria-label="View 2"]')
  assert.match(one('.hero-photo').src, /item-1-2.svg/)
  one('dialog').dispatchEvent(new MouseEvent('click', { clientX: 55, clientY: 55 }))
  await wait(5)
  assert.ok(!one('dialog').open)
  await click('.price button')
  await click('[aria-label^=Increase]')
  await fill('dialog select', 'Delivery')
  await click(button('Sign in to keep your history'))
  await click(button('Create an account'))
  await fill('[autocomplete=username]', 'sample-shopper')
  await fill('input[type=password]', 'just-a-test-phrase')
  await click('dialog form .action')
  await until(() => button('Confirm reservation'), 'Registration returns to checkout')
  assert.equal(one('.line strong').textContent, '2')
  assert.equal(one('dialog select').value, 'Delivery')
  assert.equal(accepted, 0)
  await click('[aria-label^=Remove]')
  await click(button('Keep browsing'))
  await click('.photo')
  await fill('dialog textarea', 'Great finish!')
  await click(button('Save review'))
  await until(
    () => one('dialog').textContent.includes('5 / 5 · sample-shopper'),
    'Review submission',
  )
  await fill('dialog form select', one('dialog form select').options[1].value)
  await click(button('Confirm visit'))
  await until(() => button('Cancel visit'), 'Visit confirmation')
  await click(button('Reschedule'))
  await fill('dialog form select', one('dialog form select').options[1].value)
  await click(button('Change time'))
  await until(() => button('Cancel visit'), 'Visit rescheduled')
  await click(button('Cancel visit'))
  const earlier = await (await fetch('/api/store')).json()
  const updated = await fetch('/api/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopper': earlier.user.id },
    body: JSON.stringify({
      product: earlier.mine[0].product,
      expected: earlier.mine[0].starts,
      revision: earlier.mine[0].revision,
      starts: earlier.slots[0],
    }),
  })
  assert.ok(updated.ok)
  await click(button('Confirm cancellation'))
  await until(() => one('[role=alert]')?.textContent.includes('demo changed'), 'Stale cancellation')
  assert.ok(button('Cancel visit'))
  assert.equal((await (await fetch('/api/store')).json()).mine[0].starts, earlier.slots[0])
  await click(button('Cancel visit'))
  await click(button('Confirm cancellation'))
  await until(() => button('Browse the collection'), 'Visit cancellation')
  await click(button('Browse the collection'))
  await click('.price button')
  const units = 2
  for (let i = 1; i < units; i++) await click('[aria-label^=Increase]')
  assert.equal(one('.line strong').textContent, String(units))
  assert.ok(one('[aria-label^=Increase]').disabled)
  assert.ok(one('.price button').disabled)
  fail = true
  await click(button('Confirm reservation'))
  await until(() => one('[role=alert]') && button('Recover receipt'), 'Dropped response')
  assert.equal(one('.line strong').textContent, String(units))
  fail = false
  await click(button('Recover receipt'))
  await until(() => button('Cancel reservation'), 'Checkout retry')
  assert.equal(all('dialog article').length, 1)
  assert.equal(accepted, 2)
  assert.ok(one('.price button').disabled)
  assert.match(one('.card').textContent, /Model limit reached/)
  await click(button('Cancel reservation'))
  await click(button('Confirm cancellation'))
  await until(() => one('dialog').textContent.includes('Cancelled'), 'Order cancellation')
  await click('[aria-label="Close"]')

  // The cookie is shared with a second tab, but the first still shows the signed-in cart.
  await click('.price button')
  const firstCookie = cookie
  cookie = ''
  const second = await (
    await fetch('/api/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopper': 'visitor' },
      body: '{}',
    })
  ).json()
  localStorage.setItem(catalog.mode + ':v1:' + second.user.id, JSON.stringify({ cart: { 2: 2 } }))
  await click(button('Confirm reservation'))
  await until(() => !one('dialog').open && one('[role=alert]'), 'Account change')
  assert.equal(accepted, 2)
  assert.equal(one('.cart b').textContent, '2')
  assert.equal(one('[aria-label="Saved"] b'), null)
  assert.equal(one('.tray'), null)
  assert.deepEqual((await (await fetch('/api/store')).json()).orders, [])

  // Expiry must drop the guest cart before a visitor can start a fresh checkout.
  await click('[aria-label="Cart"]')
  cookie = ''
  await click(button('Confirm as guest'))
  await until(() => !one('dialog').open && one('[role=alert]'), 'Session expiry')
  assert.equal(one('.cart b').textContent, '0')
  assert.equal(accepted, 2)
  cookie = firstCookie
  window.dispatchEvent(new Event('focus'))
  await until(() => one('.cart b').textContent === '1', 'Original cart restored')
  assert.equal(one('[aria-label="Saved"] b').textContent, '1')
  assert.match(one('.tray').textContent, /Compare 2/)
  await click('[aria-label="Account"]')
  await click(button('Sign out'))
  await until(() => !one('dialog').open, 'Sign out')
  await click('[aria-label="Orders"]')
  assert.ok(button('Browse the collection'))
  await click(button('Browse the collection'))

  // Choosing delivery precedes the first guest session, and a retry must use the same choice.
  await click('.price button')
  await fill('dialog select', 'Delivery')
  fail = true
  await click(button('Confirm as guest'))
  await until(() => one('[role=alert]') && button('Recover receipt'), 'Lost guest confirmation')
  assert.equal(one('dialog select').value, 'Delivery')
  assert.ok(one('dialog select').disabled)
  fail = false
  await click(button('Recover receipt'))
  await until(() => button('Cancel reservation'), 'Guest delivery retry')
  assert.equal(all('dialog article').length, 1)
  assert.match(one('dialog article').textContent, /Reserved · Delivery/)

  await click('[aria-label="Close"]')
  await click('.photo')
  await fill('dialog form select', one('dialog form select').options[1].value)
  await click(button('Confirm visit'))
  await until(() => button('Cancel visit'), 'Guest visit confirmation')
  await click('[aria-label="Close"]')
  await click('.price button')
  await click(button('Create an account to keep guest history'))
  await fill('[autocomplete=username]', 'new-member')
  await fill('input[type=password]', 'another-test-phrase')
  await click(button('Create account'))
  await until(() => button('Confirm reservation'), 'Guest account upgrade returns to checkout')
  assert.equal(one('.cart b').textContent, '1')
  await click('[aria-label="Close"]')
  await click('[aria-label="Account"]')
  await click(button('Sign out'))
  await until(() => !one('dialog').open, 'New account sign out')
  await click('[aria-label="Account"]')
  await fill('[autocomplete=username]', 'new-member')
  await fill('input[type=password]', 'another-test-phrase')
  await click(button('Sign in'))
  await until(() => !one('dialog').open, 'Sign back in')
  await click('[aria-label="Orders"]')
  assert.equal(all('dialog article').length, 2)
  assert.ok(button('Cancel visit'))
  assert.ok(button('Cancel reservation'))
  assert.equal(one('.cart b').textContent, '1')

  await click('[aria-label="Close"]')
  await click('[aria-label="Account"]')
  await click(button('Sign out'))
  await until(() => !one('dialog').open, 'Sign out after upgrade')
  const before = (await (await fetch('/api/store')).json()).products
  await click('.price button')
  await click(button('Confirm as guest'))
  await until(() => button('Cancel reservation'), 'New guest order')
  await click('[aria-label="Close"]')
  await click('[aria-label="Account"]')
  await click(button('Already registered? Sign in'))
  assert.ok(one('dialog [type=checkbox]').required)
  await click(button('End guest session'))
  assert.ok(one('dialog').open)
  await click(button('Cancel holds and end session'))
  await until(() => !one('dialog').open, 'Guest sign out')
  assert.deepEqual((await (await fetch('/api/store')).json()).products, before)

  // A visitor cart must never edit or replace a signed-in checkout awaiting its receipt.
  async function signInAsMember() {
    await click('[aria-label="Account"]')
    await fill('[autocomplete=username]', 'new-member')
    await fill('input[type=password]', 'another-test-phrase')
    await click(button('Sign in'))
  }
  await signInAsMember()
  await until(() => !one('dialog').open, 'Member cart before interruption')
  await click('[aria-label="Cart"]')
  await fill('dialog select', 'Delivery')
  fail = true
  await click(button('Confirm reservation'))
  await until(() => one('[role=alert]') && button('Recover receipt'), 'Pending account receipt')
  fail = false
  assert.ok(one('[aria-label^=Remove]').disabled)
  await click('[aria-label="Close"]')
  await click('[aria-label="Account"]')
  await click(button('Sign out'))
  await until(() => !one('dialog').open, 'Leave interrupted checkout')
  await click(all('.price button')[1])
  await fill('dialog select', 'Pickup')
  await click('[aria-label="Close"]')
  await signInAsMember()
  await until(() => button('Recover receipt'), 'Resume interrupted checkout after sign-in')
  assert.equal(one('dialog select').value, 'Delivery')
  assert.match(one('dialog').textContent, /new items will return/)
  assert.equal(all('.line').length, 1)
  assert.equal(one('.line .text').textContent, catalog.products[0].name)
  const held = (await (await fetch('/api/store')).json()).products
  await click(button('Recover receipt'))
  await until(() => button('Cancel reservation'), 'Receipt recovered')
  assert.deepEqual((await (await fetch('/api/store')).json()).products, held)
  await click('[aria-label="Close"]')
  await click('[aria-label="Cart"]')
  assert.equal(one('dialog select').value, 'Pickup')
  assert.equal(all('.line').length, 1)
  assert.equal(one('.line .text').textContent, catalog.products[1].name)
  await click(button('Confirm reservation'))
  await until(() => button('Cancel reservation'), 'Customer pickup order')
  await click('[aria-label="Close"]')
  await click('[aria-label="Account"]')
  assert.equal(button('Store operations'), undefined)
  await click('[aria-label="Close"]')
  const beforeVisit = await (await fetch('/api/store')).json()
  if (!beforeVisit.mine.length) {
    const booked = await fetch('/api/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopper': beforeVisit.user.id },
      body: JSON.stringify({ product: 1, starts: beforeVisit.slots[0] }),
    })
    assert.ok(booked.ok)
  }
  // Put the isolated appointment inside its check-in window without waiting until tomorrow.
  const scheduleDb = database(file)
  scheduleDb
    .prepare('UPDATE appointments SET starts=? WHERE owner=?')
    .run(new Date(Date.now() - 60000).toISOString(), beforeVisit.user.id)
  scheduleDb.close()
  const memberCookie = cookie
  cookie = ''
  window.dispatchEvent(new Event('focus'))
  await until(() => one('[role=alert]'), 'Change to separate staff browser')
  await click('[aria-label="Account"]')
  await fill('[autocomplete=username]', employee.handle)
  await fill('input[type=password]', employee.password)
  await click(button('Forgot password?'))
  assert.equal(one('[autocomplete=username]').value, employee.handle)
  assert.equal(one('[autocomplete=new-password]').value, '')
  await click(button('Back to sign in'))
  assert.equal(one('[autocomplete=current-password]').value, '')
  await click(button('Forgot password?'))
  const recovery = fileURLToPath(new URL('../server/recovery.js', import.meta.url))
  const secret = execFileSync(process.execPath, [recovery], {
    input: employee.handle + '\n',
    encoding: 'utf8',
    env: { ...process.env, STORE_DB: file },
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim()
  const replacement = 'updated-test-password'
  await fill('[autocomplete=one-time-code]', secret)
  await fill('[autocomplete=new-password]', replacement)
  await fill('dialog form label:last-of-type input', 'wrong-confirmation')
  one('dialog').scrollTop = 260
  await click(button('Reset password'))
  assert.match(one('dialog [role=alert]').textContent, /must match/)
  assert.equal(one('dialog').scrollTop, 0)
  await fill('dialog form label:last-of-type input', replacement)
  await click(button('Reset password'))
  await until(() => button('Sign in'), 'Account recovery')
  assert.match(one('dialog [role=status]').textContent, /Password reset/)
  assert.equal(one('[autocomplete=current-password]').value, '')
  assert.equal(one('[autocomplete=username]').value, employee.handle)
  assert.equal((await (await fetch('/api/store')).json()).user, null)
  for (let n = 0; n < localStorage.length; n++) {
    const saved = localStorage.getItem(localStorage.key(n))
    assert.ok(!saved.includes(secret) && !saved.includes(replacement))
  }
  await fill('input[type=password]', replacement)
  await click(button('Sign in'))
  await until(() => !one('dialog').open, 'Staff sign-in')
  await click('[aria-label="Account"]')
  await click(button('Store operations'))
  await fill('.desk select', 'Pickup')
  await click(button('Ready for pickup'))
  await until(() => one('.desk [inputmode=numeric]'), 'Prepared for customer')
  assert.ok(button('Confirm pickup').disabled)
  await fill('.desk [inputmode=numeric]', '000000')
  await click(button('Confirm pickup'))
  await until(
    () => one('[role=alert]')?.textContent.includes('collection code'),
    'Wrong code refused',
  )
  const memberState = async () =>
    (await fetchHTTP(base + '/api/store', { headers: { cookie: memberCookie } })).json()
  const ready = await memberState()
  assert.equal(ready.desk, null)
  assert.equal(ready.orders[0].status, 'Ready')
  const operatorCookie = cookie
  await click('[aria-label="Close"]')
  cookie = memberCookie
  window.dispatchEvent(new Event('focus'))
  await until(() => one('[role=alert]'), 'Return to customer for collection code')
  await click('[aria-label="Orders"]')
  await click(button('Refresh orders'))
  await until(
    () => one('dialog [role=status]')?.textContent.includes('refreshed'),
    'Receipt updated',
  )
  const code = one('.handoff strong').textContent
  assert.equal(code, ready.orders[0].code)
  await click('[aria-label="Close"]')
  cookie = operatorCookie
  window.dispatchEvent(new Event('focus'))
  await until(() => one('[role=alert]'), 'Staff retrieve the prepared reservation')
  await click('[aria-label="Account"]')
  await click(button('Store operations'))
  await fill('.desk select', 'Pickup')
  await fill('.desk [inputmode=numeric]', code)
  await click(button('Confirm pickup'))
  await until(() => one('.desk .blank'), 'Customer handoff')
  const after = await memberState()
  assert.equal(after.orders[0].status, 'Picked up')
  assert.equal(after.orders[0].code, undefined)
  assert.deepEqual(after.products, ready.products)
  await fill('.desk select', 'Delivery')
  await click(button('Ship order'))
  await click(button('Confirm dispatch'))
  await until(() => button('Mark delivered'), 'Dispatched order')
  await click(button('Mark delivered'))
  await click(button('Confirm delivery'))
  await until(() => one('.desk .activity')?.textContent.includes('Delivered'), 'Delivery complete')
  const delivered = (await memberState()).orders.find((o) => o.status === 'Delivered')
  assert.ok(delivered.tracking.startsWith('SIM-'))
  await click('[aria-label="Store demos"]')
  await click(button('Start demo'))
  await until(() => button('Finish demo'), 'Appointment started')
  assert.equal((await memberState()).visitHistory[0].stage, 'In progress')
  await click(button('Finish demo'))
  await click(button('Confirm finish'))
  await until(() => one('.desk .blank'), 'Appointment finished')
  assert.equal((await memberState()).visitHistory[0].stage, 'Completed')
  await click(button('Inventory'))
  await click('[aria-label^=Adjust]')
  const changed = after.products[0].stock + 1
  await fill('.desk input[type=number]', String(changed))
  await fill('.desk form select', 'Received')
  await click(button('Save count'))
  await until(() => one('.desk .activity')?.textContent.includes('Received'), 'Inventory recorded')
  assert.equal((await memberState()).products[0].stock, changed)
  await click('[aria-label="Close"]')

  // Let just the delivery window expire while its return form is open.
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() })
  const events = database(file)
  events.prepare("UPDATE order_events SET changed=? WHERE order_id=? AND state='Delivered'").run(
    new Date(Date.now() - 14 * 86400000 + 1000).toISOString(),
    delivered.id,
  )
  events.close()
  cookie = memberCookie
  window.dispatchEvent(new Event('focus'))
  await until(() => one('[role=alert]'), 'Return to shopper account')
  await click('[aria-label="Orders"]')
  assert.ok(one('dialog').textContent.includes('Picked up'))
  assert.ok(one('dialog').textContent.includes('Demo completed'))
  const delivery = all('dialog article').find((row) => row.textContent.includes(delivered.tracking))
  await click(delivery.querySelector('.returns .soft'))
  assert.ok(delivery.querySelector('.returns form'))
  t.mock.timers.tick(2000)
  await until(() => delivery.textContent.includes('return window has ended'), 'Return deadline')
  assert.equal(delivery.querySelector('.returns form'), null)
  assert.ok(button('Start a return'), 'The pickup is still eligible')
})
