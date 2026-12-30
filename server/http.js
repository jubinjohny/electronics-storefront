import { expireVisits, visitHistory } from './attendance.js'
import { closeCustomer } from './close-account.js'
import { createServer } from 'node:http'
import { desk, adjustStock, advanceOrder, attend, decideReturn } from './operations.js'
import { startReturn, withdrawReturn } from './returns.js'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { atomic, check, database, current, endSession, products, resetPassword, signIn } from './db.js'
import { claimReceipt, receiptCode } from './guest-receipts.js'
import { setupOrders, expire, closeEndedGuests, history, place, cancel } from './orders.js'
import { setupCommunity, reviews, review, schedule, book } from './community.js'
import catalog from '../catalog.json' with { type: 'json' }

const kinds = {
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.js': 'text/javascript',
}
const readBody = async (req) => {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', 'Expected JSON.', 415)
  let body = ''
  for await (const chunk of req.setEncoding('utf8')) {
    body += chunk
    check(body.length <= 16384, 'Body too large.', 413)
  }
  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    check(false, 'Invalid JSON.')
  }
  check(parsed && typeof parsed === 'object' && !Array.isArray(parsed), 'Invalid body.')
  return parsed
}

export function app(file, dev, origin) {
  // A reverse proxy must preserve Host. Forwarding headers never select the site's origin.
  const site = origin === undefined ? null : URL.parse(origin)
  if (
    origin !== undefined &&
    (!site || site.protocol !== 'https:' || site.origin !== origin || dev)
  ) {
    throw new Error('Set STORE_ORIGIN to a single HTTPS origin without a path or trailing slash.')
  }
  const cookie = (site ? '__Host-' : '') + 'shop_' + catalog.mode
  const db = database(file)
  setupOrders(db)
  setupCommunity(db)
  const server = createServer(async (req, res) => {
    const send = (status, value) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(value))
    }
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    try {
      const host = req.headers.host
      check(
        site ? host === site.host : /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host),
        'Unrecognized store host.',
        403,
      )
      const path = new URL(req.url, 'http://' + host).pathname
      if (!path.startsWith('/api/')) {
        if (dev) return dev.middlewares(req, res)
        const asset = path === '/' ? '/index.html' : path
        check(
          req.method === 'GET' &&
            /^\/(?:assets\/)?[a-zA-Z0-9_.-]+$/.test(asset) &&
            kinds[extname(asset)],
          'Not found.',
          404,
        )
        const bytes = await readFile(new URL('../dist' + asset, import.meta.url))
        res.writeHead(200, {
          'Content-Type': kinds[extname(asset)],
          'Content-Security-Policy':
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
        })
        return res.end(bytes)
      }
      let token =
        (req.headers.cookie || '')
          .split('; ')
          .find((x) => x.startsWith(cookie + '='))
          ?.split('=')[1] || ''
      let shopper = current(db, token)
      const snapshot = () => {
        expireVisits(db)
        expire(db)
        closeEndedGuests(db)
        return {
          ...catalog,
          products: products(db),
          reviews: reviews(db),
          user: shopper || null,
          desk: desk(db, shopper),
          visitHistory: shopper ? visitHistory(db, shopper.id) : [],
          orders: shopper ? history(db, shopper.id) : [],
          ...schedule(db, shopper?.id || ''),
        }
      }
      if (req.method === 'GET' && path === '/api/store') return send(200, snapshot())
      check(req.method === 'POST', 'Not found.', 404)
      check(
        site
          ? req.headers.origin === site.origin
          : !req.headers.origin || req.headers.origin === 'http://' + host,
        'Invalid request origin.',
        403,
      )
      const action = path.slice(5)
      const data = await readBody(req)
      // A different tab can replace the cookie while this tab still shows the previous customer.
      shopper = current(db, token)
      check(
        req.headers['x-shopper'] === (shopper?.id || 'visitor'),
        shopper
          ? 'The active account changed. Check your cart before continuing.'
          : 'Your session expired. Please sign in again.',
        412,
      )
      if (action === 'reset') {
        check(!shopper?.handle, 'Sign out before resetting a password.', 409)
        await resetPassword(db, data)
        return send(200, { ok: true })
      }
      if (['guest', 'login', 'register', 'logout', 'close-account'].includes(action)) {
        if (action === 'close-account') {
          await closeCustomer(db, token, data)
          token = ''
        } else if (action === 'logout') {
          atomic(db, () => endSession(db, token))
          token = ''
        } else token = await signIn(db, action, data, token)
        shopper = current(db, token)
        res.setHeader(
          'Set-Cookie',
          cookie +
            '=' +
            token +
            '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
            (token ? 604800 : 0) +
            (site ? '; Secure' : ''),
        )
        return send(200, snapshot())
      }
      check(shopper, 'Your session expired. Please sign in again.', 401)
      closeEndedGuests(db)
      expireVisits(db)
      let receipt
      if (action === 'receipt-code') {
        expire(db)
        const { code } = receiptCode(db, shopper, data)
        return send(200, { ...snapshot(), privateCode: code })
      }
      if (action === 'claim-receipt') claimReceipt(db, shopper, data)
      else if (action === 'stock') adjustStock(db, shopper, data)
      else if (action === 'attendance') attend(db, shopper, data)
      else if (action === 'dispatch') advanceOrder(db, shopper, data)
      else if (action === 'return') startReturn(db, shopper, data)
      else if (action === 'withdraw-return') withdrawReturn(db, shopper, data)
      else if (action === 'inspect-return') decideReturn(db, shopper, data)
      else if (action === 'orders') receipt = place(db, shopper.id, data)
      else if (action === 'cancel') receipt = cancel(db, shopper.id, data.id)
      else if (action === 'review') review(db, shopper, data)
      else if (action === 'visit') book(db, shopper.id, data)
      else check(false, 'Not found.', 404)
      send(200, { ...snapshot(), receipt })
    } catch (err) {
      if (err.code === 'ENOENT') return send(404, { error: 'Not found.' })
      if (!err.status) console.error(err.message)
      send(err.status || 500, {
        error: err.status ? err.message : 'Could not finish the request. Try again.',
      })
    }
  })
  server.on('close', () => db.close())
  return server
}
