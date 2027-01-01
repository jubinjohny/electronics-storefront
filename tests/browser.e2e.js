import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'
import { app } from '../server/http.js'
import { database } from '../server/db.js'
import { setStaff } from '../server/operations.js'

const engine = process.env.STORE_BROWSER || 'webkit'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const phone = { width: 375, height: 812 }
const desktop = { width: 1366, height: 820 }

async function capture(page, name) {
  if (process.env.STORE_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.STORE_SCREENSHOTS, name + '.png') })
  }
}

async function fits(page) {
  const nodes = page.locator('html, dialog[open]')
  for (const element of await nodes.all()) {
    const { scroll, width } = await element.evaluate((el) => ({
      scroll: el.scrollWidth,
      width: el.clientWidth,
    }))
    assert.ok(
      scroll <= width + 1,
      'Page or dialog overflows its viewport by ' + (scroll - width) + 'px',
    )
  }
}

async function signIn(page, username, register) {
  await button(page, 'Account').click()
  if (register) await button(page, 'Create an account').click()
  await submitAccount(page, username, register)
}

async function submitAccount(page, username, register) {
  await page.locator('[autocomplete=username]').fill(username)
  await page.locator('input[type=password]').fill('isolated-test-account')
  await fits(page)
  await button(page, register ? 'Create account' : 'Sign in').click()
  await page.locator('dialog').waitFor({ state: 'hidden' })
}

async function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'shop-browser-'))
  const file = join(folder, 'test.sqlite')
  const server = app(file).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port
  let browser
  t.after(async () => {
    try {
      // A browser can hold idle connections open while the HTTP server drains.
      await browser?.close()
    } finally {
      await new Promise((resolve) => server.close(resolve))
      rmSync(folder, { recursive: true, force: true })
    }
  })
  browser =
    engine === 'chrome'
      ? await chromium.launch({ channel: 'chrome' })
      : await { chromium, firefox, webkit }[engine].launch()
  const errors = []
  async function visit(viewport) {
    const page = await browser.newPage({
      viewport,
      timezoneId: 'America/Vancouver',
      hasTouch: viewport === phone,
      isMobile: engine !== 'firefox' && viewport === phone,
    })
    page.setDefaultTimeout(6000)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.status() + ' ' + res.url())
    })
    const loaded = page.waitForResponse(base + '/api/store')
    await page.goto(base)
    await loaded
    await fits(page)
    return page
  }

  async function openDesk(clerk) {
    await signIn(clerk, 'operator', true)
    const db = database(file)
    try {
      setStaff(db, 'grant', 'operator')
    } finally {
      db.close()
    }
    await clerk.reload()
    await signIn(clerk, 'operator', false)
    await button(clerk, 'Account').click()
    await button(clerk, 'Store operations').click()
  }
  return { visit, openDesk, errors }
}

test(
  engine + ' · a saved guest code recovers a delivered order after expiry on a fresh phone',
  { timeout: 90000 },
  async (t) => {
    const { visit, openDesk, errors } = await fixture(t)
    const guest = await visit(phone)
    await guest.locator('.price button').first().click()
    await guest.getByLabel('Handoff').selectOption('Delivery')
    await button(guest, 'Confirm as guest').click()
    await guest.getByText('Keep this receipt after guest access ends').click()
    await button(guest, 'Create 30-day receipt code').click()
    const field = guest.getByLabel('Private receipt code')
    const code = await field.inputValue()
    assert.match(code, /^[\w-]{43}$/)
    assert.equal(await guest.evaluate((value) => JSON.stringify(localStorage).includes(value), code), false)
    const receipt = await guest.locator('dialog article strong').first().innerText()
    await fits(guest)
    await button(guest, 'Hide code').click()
    await field.waitFor({ state: 'detached' })
    await guest.close()

    const clerk = await visit(desktop)
    await openDesk(clerk)
    for (const step of ['Ship order', 'Confirm dispatch', 'Mark delivered', 'Confirm delivery']) {
      await button(clerk, step).click()
    }
    await clerk.getByText('No open orders in this queue.').waitFor()
    await clerk.close()

    const now = Date.now
    t.mock.method(Date, 'now', () => now() + 8 * 86400000)
    const member = await visit(phone)
    await signIn(member, 'recipient', true)
    await button(member, 'Orders').click()
    await member.getByText('Recover a guest receipt').click()
    await member.getByLabel('Receipt code', { exact: true }).fill(code)
    await button(member, 'Add receipt to my orders').click()
    await member.getByText(receipt, { exact: true }).waitFor()
    await member.getByText('Delivered · Delivery', { exact: true }).waitFor()
    await button(member, 'Start a return').click()
    await member.getByLabel('Reason for return').selectOption('Wrong model')
    await button(member, 'Request return').click()
    await member.getByText('Awaiting drop-off').waitFor()
    await fits(member)
    await member.reload()
    await button(member, 'Orders').click()
    await member.getByText('Awaiting drop-off').waitFor()
    assert.deepEqual(errors, [])
    await member.close()
  },
)

test(
  engine + ' · guest delivery survives registration and a fresh sign-in through return inspection',
  { timeout: 90000 },
  async (t) => {
    const { visit, openDesk, errors } = await fixture(t)
    const guest = await visit(phone)
    await guest.locator('.price button').first().click()
    await guest.getByLabel('Handoff').selectOption('Delivery')
    await guest.getByText(/Guest access lasts seven days/).waitFor()
    await button(guest, 'Confirm as guest').click()
    await guest.getByText('Reserved · Delivery', { exact: true }).waitFor()
    await guest.getByText(/Guest access ends/).waitFor()
    const receipt = await guest.locator('dialog article strong').first().innerText()
    assert.match(receipt, /^#[a-f0-9]{8}$/)

    const clerk = await visit(desktop)
    await openDesk(clerk)
    await clerk.getByText(receipt + ' · Guest', { exact: true }).waitFor()
    await button(clerk, 'Ship order').click()
    await button(clerk, 'Confirm dispatch').click()
    await button(clerk, 'Mark delivered').waitFor()
    await button(guest, 'Refresh orders').click()
    await guest.getByText('Shipped · Delivery', { exact: true }).waitFor()
    const tracking = await guest.getByText(/^Simulated tracking/).innerText()
    assert.match(tracking, /SIM-/)
    assert.equal(await button(guest, 'Cancel reservation').count(), 0)
    await fits(guest)

    // A shipped order has no cancellable hold, but ending this session loses return access.
    await button(guest, 'Create an account to keep guest history').click()
    await button(guest, 'End guest session').click()
    await button(guest, 'Lose guest history and end session').waitFor()
    await button(guest, 'Already registered? Sign in').click()
    const consent = guest.getByRole('checkbox', { name: /guest history and returns/ })
    assert.ok(await consent.evaluate((input) => input.required && !input.checked))
    await button(guest, 'Create an account').click()
    await submitAccount(guest, 'recipient', true)
    await guest.close()

    await button(clerk, 'Refresh staff queue').click()
    await clerk.getByText(receipt + ' · recipient', { exact: true }).waitFor()
    await button(clerk, 'Mark delivered').click()
    await button(clerk, 'Confirm delivery').click()
    await clerk.getByText('No open orders in this queue.').waitFor()

    const member = await visit(phone)
    await button(member, 'Orders').click()
    await member.getByText('No reservations yet').waitFor()
    await button(member, 'Close').click()
    await signIn(member, 'recipient', false)
    await button(member, 'Orders').click()
    await member.getByText(receipt, { exact: true }).waitFor()
    await member.getByText(tracking, { exact: true }).waitFor()
    await member.getByText('Delivered · Delivery', { exact: true }).waitFor()
    assert.equal(await member.getByText(/Guest access ends/).count(), 0)
    await button(member, 'Start a return').click()
    await member.getByLabel('Reason for return').selectOption('Damaged')
    await button(member, 'Request return').click()
    await member.getByText('Awaiting drop-off', { exact: true }).waitFor()
    await button(clerk, 'Refresh staff queue').click()
    await button(clerk, 'Returns 1').click()
    await clerk.getByText('Order ' + receipt, { exact: false }).waitFor()
    await button(clerk, 'Review return').click()
    assert.equal(await clerk.locator('option[value="Restocked"]').count(), 0)
    await clerk.getByLabel('Inspection outcome').selectOption('Inspection')
    await button(clerk, 'Confirm outcome').click()
    await clerk.getByText('No returns waiting for review.').waitFor()
    await button(member, 'Refresh orders').click()
    await member.getByText('Received · set aside for inspection', { exact: true }).waitFor()
    assert.equal(await button(member, 'Start a return').count(), 0)
    await fits(member)
    assert.deepEqual(errors, [])
    await member.close()
    await clerk.close()
  },
)

for (const [role, customerView, clerkView] of [
  ['phone', phone, desktop],
  ['desktop', desktop, phone],
]) {
  test(
    engine + ' · ' + role + ' customer and independent clerk complete a reservation',
    { timeout: 90000 },
    async (t) => {
      const { visit, openDesk, errors } = await fixture(t)
      const customer = await visit(customerView)
      const search = customer.getByRole('searchbox')
      await search.fill('absent product')
      await customer.locator('.empty').waitFor()
      await customer.locator('.logo').click()
      assert.equal(await search.inputValue(), '')
      await customer.locator('.photo').first().click()
      await customer.locator('dialog[open]').waitFor()
      await fits(customer)
      if (customerView === phone) await customer.touchscreen.tap(2, 2)
      else await customer.mouse.click(2, 2)
      await customer.locator('dialog').waitFor({ state: 'hidden' })

      await signIn(customer, 'shopper', true)
      await customer.locator('.photo').first().click()
      const storeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
      await customer
        .getByText('Available times · ' + storeZone, { exact: false })
        .first()
        .waitFor()
      assert.match(
        await customer.locator('dialog form select option').nth(1).textContent(),
        /10:00/,
      )
      await customer.locator('dialog form select').first().selectOption({ index: 1 })
      await button(customer, 'Confirm visit').click()
      await button(customer, 'Reschedule').click()
      await customer.locator('dialog form select').first().selectOption({ index: 1 })
      await button(customer, 'Change time').click()
      await button(customer, 'Cancel visit').click()
      await button(customer, 'Confirm cancellation').click()
      await button(customer, 'Browse the collection').click()

      await customer.locator('.price button').first().click()
      await customer.locator('[aria-label^=Increase]').click()
      assert.equal(await customer.locator('[aria-label^=Increase]').isDisabled(), true)
      await fits(customer)
      await button(customer, 'Confirm reservation').click()
      await button(customer, 'Cancel reservation').waitFor()
      await fits(customer)
      await customer.keyboard.press('Escape')
      await customer.locator('dialog').waitFor({ state: 'hidden' })
      await customer.reload()
      await button(customer, 'Orders').click()
      await customer.getByText('Reserved · Pickup', { exact: true }).waitFor()

      const clerk = await visit(clerkView)
      await openDesk(clerk)
      await button(clerk, 'Ready for pickup').click()
      await clerk.getByLabel('Customer’s collection code').waitFor()
      await fits(clerk)
      await button(customer, 'Refresh orders').click()
      const code = await customer.locator('.handoff strong').innerText()
      assert.match(code, /^\d{6}$/)
      await clerk.getByLabel('Customer’s collection code').fill(code)
      await button(clerk, 'Confirm pickup').click()
      await clerk.locator('.ticket').waitFor({ state: 'hidden' })
      await button(customer, 'Refresh orders').click()
      await customer.getByText('Picked up · Pickup', { exact: true }).waitFor()
      assert.equal(await customer.locator('.handoff').count(), 0)
      await button(customer, 'Start a return').click()
      assert.equal(await customer.getByLabel('Quantity to return').locator('option').count(), 2)
      await customer.getByLabel('Reason for return').selectOption('Changed my mind')
      await fits(customer)
      await button(customer, 'Request return').scrollIntoViewIfNeeded()
      await capture(customer, 'return-form-' + role)
      await button(customer, 'Request return').click()
      await button(customer, 'Withdraw return').click()
      await button(customer, 'Confirm withdrawal').click()
      await customer.getByText('Withdrawn', { exact: true }).waitFor()
      await button(customer, 'Start a return').click()
      await customer.getByLabel('Reason for return').selectOption('Wrong model')
      await button(customer, 'Request return').click()
      await button(customer, 'Withdraw return').waitFor()
      await button(clerk, 'Refresh staff queue').click()
      await button(clerk, 'Returns 1').click()
      await button(clerk, 'Review return').click()
      assert.equal(await clerk.getByLabel('Inspection outcome').inputValue(), '')
      assert.ok(await button(clerk, 'Confirm outcome').isDisabled())
      await clerk.getByLabel('Inspection outcome').selectOption('Restocked')
      assert.ok(await button(clerk, 'Confirm outcome').isEnabled())
      await clerk.getByText('Add 1 to available stock.').waitFor()
      await fits(clerk)
      await capture(clerk, 'return-desk-' + (clerkView === phone ? 'phone' : 'desktop'))
      await button(clerk, 'Confirm outcome').click()
      await clerk.getByText('No returns waiting for review.').waitFor()
      await button(customer, 'Refresh orders').click()
      await customer.getByText('Received · back in stock', { exact: true }).waitFor()
      await button(customer, 'Start a return').click()
      assert.equal(await customer.getByLabel('Quantity to return').locator('option').count(), 1)
      await button(customer, 'Never mind').click()
      await customer.setViewportSize({ width: 812, height: 375 })
      await fits(customer)

      // The count at the desk can look identical after another reservation is cancelled.
      await button(clerk, 'Inventory').click()
      const adjust = clerk.locator('[aria-label^="Adjust "]').first()
      await adjust.click()
      const input = clerk.getByLabel('New available count')
      const corrected = String(Number(await input.inputValue()) + 1)
      await input.fill(corrected)
      await button(customer, 'Close').click()
      await customer.locator('.price button').first().click()
      await button(customer, 'Confirm reservation').click()
      await button(customer, 'Cancel reservation').click()
      await button(customer, 'Confirm cancellation').click()
      await customer.getByText('Cancelled · Pickup', { exact: true }).waitFor()
      await button(clerk, 'Refresh staff queue').click()
      await clerk.getByText(/Stock changed/).waitFor()
      assert.equal(await button(clerk, 'Save count').isDisabled(), true)
      await adjust.click()
      await input.fill(corrected)
      await button(clerk, 'Save count').click()
      await clerk.getByText('Available stock updated', { exact: true }).waitFor()
      await fits(clerk)
      assert.deepEqual(errors, [])
      await clerk.close()
      await customer.close()
    },
  )
}

test(
  engine + ' · comparison and delivery cart survive rotation and changes in screen width',
  { timeout: 90000 },
  async (t) => {
    const { visit, errors } = await fixture(t)
    const page = await visit(phone)
    const sizes = [
      [320, 568],
      [568, 320],
      [768, 1024],
      [1024, 768],
      [884, 1104],
      [1104, 884],
      [320, 568],
    ]
    const choices = page.locator('.card .compare input')
    await choices.nth(0).check()
    await choices.nth(1).check()
    await button(page, 'Compare 2 / 3').click()
    const columns = page.locator('dialog thead button')
    await columns.nth(1).waitFor()
    const models = await columns.allTextContents()
    assert.equal(models.length, 2)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await fits(page)
      assert.deepEqual(await columns.allTextContents(), models)
      await columns.last().click({ trial: true })
    }
    await page.keyboard.press('Escape')
    await button(page, 'Clear comparison').click()

    await page.locator('.price button').first().click()
    const handoff = page.getByLabel('Handoff')
    await handoff.selectOption('Delivery')
    await page.locator('[aria-label^=Increase]').click()
    const submit = button(page, 'Confirm as guest')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await fits(page)
      assert.equal(await handoff.inputValue(), 'Delivery')
      assert.equal(await page.locator('dialog .line strong').innerText(), '2')
      await submit.click({ trial: true })
    }
    await submit.click()
    await page.getByText('Reserved · Delivery', { exact: true }).waitFor()
    assert.equal(await button(page, 'Cancel reservation').count(), 1)
    assert.deepEqual(errors, [])
  },
)

test(engine + ' · a customer can close an unused demo account from a phone', async t => {
  const { visit, errors } = await fixture(t)
  const page = await visit(phone)
  await signIn(page, 'retiring', true)
  await button(page, 'Account').click()
  const old = await page.evaluate(() => Object.keys(localStorage).find(key =>
    key.includes(':v1:') && !key.endsWith(':visitor')))
  assert.ok(old)
  const summary = page.getByText('Close my account', { exact: true })
  await summary.click()
  const password = page.getByLabel('Current password')
  const confirm = button(page, 'Permanently close account')
  await password.fill('isolated-test-account')
  assert.ok(await confirm.isDisabled())
  await summary.click()
  await password.waitFor({ state: 'hidden' })
  await summary.click()
  await page.waitForFunction(() => document.querySelector('details[open] input[type=password]')?.value === '')
  await password.fill('isolated-test-account')
  // The browser can deliver the opening toggle after filling a saved password.
  await summary.locator('..').dispatchEvent('toggle')
  assert.equal(await password.inputValue(), 'isolated-test-account')
  await page.getByLabel('I understand this cannot be undone.').check()
  await fits(page)
  await confirm.click()
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate(key => localStorage.getItem(key), old), null)
  await page.reload()
  await signIn(page, 'retiring', true)
  assert.deepEqual(errors, [])
})

test(engine + ' · switching account forms keeps only the username', async t => {
  const { visit, errors } = await fixture(t)
  const page = await visit(phone)
  await button(page, 'Account').click()
  const username = page.locator('[autocomplete=username]')
  const password = page.locator('input[type=password]')
  const alert = page.getByRole('alert')
  await username.fill('visitor')
  await password.fill('isolated-sign-in')
  await button(page, 'Sign in').click()
  await alert.waitFor()

  await button(page, 'Create an account').click()
  assert.equal(await password.inputValue(), '')
  assert.equal(await password.getAttribute('autocomplete'), 'new-password')
  assert.equal(await username.inputValue(), 'visitor')
  assert.equal(await alert.count(), 0)

  await password.fill('isolated-registration')
  await button(page, 'Already registered? Sign in').click()
  assert.equal(await password.inputValue(), '')
  assert.equal(await password.getAttribute('autocomplete'), 'current-password')
  assert.equal(await username.inputValue(), 'visitor')
  assert.deepEqual(errors, ['401 ' + new URL('/api/login', page.url()).href])
})
