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
  await page.locator('[autocomplete=username]').fill(username)
  await page.locator('input[type=password]').fill('isolated-test-account')
  await fits(page)
  await button(page, register ? 'Create account' : 'Sign in').click()
  await page.locator('dialog').waitFor({ state: 'hidden' })
}

for (const [role, customerView, clerkView] of [
  ['phone', phone, desktop],
  ['desktop', desktop, phone],
]) {
  test(
    engine + ' · ' + role + ' customer and independent clerk complete a reservation',
    { timeout: 90000 },
    async (t) => {
      const folder = mkdtempSync(join(tmpdir(), 'shop-browser-'))
      const file = join(folder, 'test.sqlite')
      const server = app(file).listen(0, '127.0.0.1')
      await once(server, 'listening')
      const base = 'http://127.0.0.1:' + server.address().port
      t.after(async () => {
        await new Promise((resolve) => server.close(resolve))
        rmSync(folder, { recursive: true, force: true })
      })
      const browser =
        engine === 'chrome'
          ? await chromium.launch({ channel: 'chrome' })
          : await { chromium, firefox, webkit }[engine].launch()
      t.after(() => browser.close())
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
