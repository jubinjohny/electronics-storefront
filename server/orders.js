import { randomUUID } from 'node:crypto'
import { setupReturns, returnOptions } from './returns.js'
import { allowance, limits } from '../limits.js'
import { check, products, atomic } from './db.js'
import catalog from '../catalog.json' with { type: 'json' }

const duration = catalog.holdHours * 3600000

export function setupOrders(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), request TEXT NOT NULL,
    lines TEXT NOT NULL, total INTEGER, method TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL,
    UNIQUE(owner,request)
  );
  CREATE TABLE IF NOT EXISTS order_events (
    order_id TEXT NOT NULL REFERENCES orders(id), state TEXT NOT NULL,
    changed TEXT NOT NULL, operator TEXT NOT NULL REFERENCES users(id), code TEXT,
    PRIMARY KEY(order_id,state)
  );
  CREATE INDEX IF NOT EXISTS active_holds ON orders(created) WHERE status IN ('Reserved','Ready')`)
  setupReturns(db)
}

function receipt(row) {
  const { id, lines, total, method, created, status } = row
  const expires = new Date(Date.parse(created) + duration).toISOString()
  return { id, lines: JSON.parse(lines), total, method, created, expires, status }
}
export function release(db, row, status) {
  if (!['Reserved', 'Ready'].includes(row.status)) return
  const restock = db.prepare('UPDATE stock SET qty=qty+? WHERE id=?')
  for (const line of JSON.parse(row.lines)) restock.run(line.qty, line.id)
  row.status = status
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, row.id)
  db.prepare('DELETE FROM guest_receipts WHERE receipt=?').run(row.id)
}

export function expire(db, now = Date.now()) {
  const cutoff = new Date(now - duration).toISOString()
  const due = db.prepare("SELECT * FROM orders WHERE status IN ('Reserved','Ready') AND created<=?")
  if (!due.get(cutoff)) return
  atomic(db, () => {
    for (const row of due.all(cutoff)) release(db, row, 'Expired')
  })
}

// Once a guest session ends, nobody can manage its holds. Members can always sign in again.
export function closeEndedGuests(db) {
  const ended = db.prepare(`SELECT id FROM users
    WHERE handle IS NULL
      AND id IN (SELECT owner FROM orders WHERE status IN ('Reserved','Ready') UNION SELECT owner FROM appointments)
      AND NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.owner=users.id AND expires>?)`)
  const now = Date.now()
  if (!ended.get(now)) return
  atomic(db, () => {
    const reservations = db.prepare(
      "SELECT * FROM orders WHERE owner=? AND status IN ('Reserved','Ready')",
    )
    const clearVisits = db.prepare('DELETE FROM appointments WHERE owner=?')
    for (const guest of ended.all(now)) {
      for (const row of reservations.all(guest.id)) release(db, row, 'Cancelled')
      clearVisits.run(guest.id)
    }
  })
}

export function history(db, owner) {
  const timeline = db.prepare(
    'SELECT state,changed,code FROM order_events WHERE order_id=? ORDER BY rowid',
  )
  return db
    .prepare(
      `SELECT o.*,r.expires AS claimExpiry FROM orders o LEFT JOIN guest_receipts r
       ON r.receipt=o.id AND r.owner=o.owner WHERE o.owner=? ORDER BY o.rowid DESC`,
    )
    .all(owner)
    .map((row) => {
      const order = receipt(row)
      if (row.claimExpiry) order.claimExpiry = row.claimExpiry
      const events = timeline.all(row.id)
      if (events.length) order.events = events.map(({ state, changed }) => ({ state, changed }))
      if (row.status === 'Ready') order.code = events.find((entry) => entry.state === 'Ready')?.code
      const parcel = events.find((entry) => entry.state === 'Shipped')
      if (parcel) order.tracking = parcel.code
      const returns = returnOptions(db, order)
      if (returns) order.returns = returns
      return order
    })
}
export function place(db, owner, { items, request, method }) {
  check(
    typeof request === 'string' && /^[a-z0-9-]{12,64}$/i.test(request),
    'Missing checkout reference.',
  )
  check(['Pickup', 'Delivery'].includes(method), 'Choose pickup or delivery.')
  check(
    Array.isArray(items) && items.length > 0 && items.length <= 5,
    'Select at least one product.',
  )
  expire(db)
  return atomic(db, () => {
    // A retry after a dropped response must return the same receipt without decrementing stock twice.
    const previous = db
      .prepare('SELECT * FROM orders WHERE owner=? AND request=?')
      .get(owner, request)
    if (previous) {
      // Recover the saved quote even when a catalog update changed names, prices or display order.
      const saved = receipt(previous)
      const quantities = new Map(items.map((item) => [item?.id, item?.qty]))
      check(
        saved.method === method &&
          quantities.size === items.length &&
          items.length === saved.lines.length &&
          saved.lines.every((line) => quantities.get(line.id) === line.qty),
        'Checkout reference already used.',
        409,
      )
      return saved
    }
    const all = products(db)
    const seen = new Set()
    const lines = items.map((item) => {
      const p = all.find((p) => p.id === item?.id)
      check(p && !seen.has(p.id), 'Unknown or duplicate product.')
      seen.add(p.id)
      check(Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= 50, 'Invalid quantity.')
      return { id: p.id, name: p.name, price: p.price, qty: item.qty }
    })
    const active = db
      .prepare("SELECT * FROM orders WHERE owner=? AND status IN ('Reserved','Ready','Shipped')")
      .all(owner)
    const remaining = allowance(active.map(receipt))
    check(
      lines.reduce((sum, line) => sum + line.qty, 0) <= remaining.total,
      'Limit of ' + limits.total + ' devices across active reservations. Check your orders.',
      409,
    )
    for (const line of lines) {
      check(
        line.qty <= remaining.model(line.id),
        'Limit of ' + limits.perModel + ' per model across active reservations. Check your orders.',
        409,
      )
    }
    const reserve = db.prepare('UPDATE stock SET qty=qty-? WHERE id=? AND qty>=?')
    for (const line of lines) {
      check(
        reserve.run(line.qty, line.id, line.qty).changes,
        'Not enough stock for ' + line.name + '. Update your cart.',
        409,
      )
    }
    const total = lines.reduce((sum, line) => sum + line.qty * line.price, 0)
    const row = {
      id: randomUUID(),
      lines: JSON.stringify(lines),
      total,
      method,
      created: new Date().toISOString(),
      status: 'Reserved',
    }
    db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)').run(
      row.id,
      owner,
      request,
      row.lines,
      total,
      method,
      row.created,
      row.status,
    )
    return receipt(row)
  })
}
export function cancel(db, owner, id) {
  expire(db)
  return atomic(db, () => {
    const row = db.prepare('SELECT * FROM orders WHERE owner=? AND id=?').get(owner, id)
    check(row, 'Order not found.', 404)
    check(
      ['Reserved', 'Ready', 'Expired', 'Cancelled'].includes(row.status),
      'This order can no longer be cancelled.',
      409,
    )
    release(db, row, 'Cancelled')
    return receipt(row)
  })
}
