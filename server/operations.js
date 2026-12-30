import { expireVisits, visitQueue, recordVisit } from './attendance.js'
import { randomInt } from 'node:crypto'
import { release, expire } from './orders.js'
import { atomic, check } from './db.js'
import { inspectReturn, returnQueue } from './returns.js'

export function setStaff(db, action, handle) {
  check(
    ['grant', 'revoke'].includes(action) && handle,
    'Usage: node server/staff.js grant|revoke USERNAME',
  )
  atomic(db, () => {
    const user = db.prepare('SELECT id FROM users WHERE handle=?').get(handle)
    check(user, 'Create a local account with this username first.', 404)
    const query =
      action === 'grant'
        ? 'INSERT OR IGNORE INTO staff(owner) VALUES(?)'
        : 'DELETE FROM staff WHERE owner=?'
    if (db.prepare(query).run(user.id).changes) {
      // Elevated permissions require a fresh sign-in. Revocation also ends existing sessions.
      db.prepare('DELETE FROM sessions WHERE owner=?').run(user.id)
      db.prepare('DELETE FROM password_resets WHERE owner=?').run(user.id)
    }
  })
}

function allowed(db, user) {
  return Boolean(user?.handle && db.prepare('SELECT 1 FROM staff WHERE owner=?').get(user.id))
}

export function requireStaff(db, user) {
  check(allowed(db, user), 'Staff access required.', 403)
}

export function desk(db, user, now = Date.now()) {
  if (!allowed(db, user)) return null
  const audit = db
    .prepare(
      `SELECT seq, product, handle, logged, previous, available, reason
      FROM stock_log JOIN users ON operator=users.id ORDER BY seq DESC LIMIT 12`,
    )
    .all()
  const orders = db
    .prepare(
      `SELECT orders.id,handle,owner,method,created,status,lines
    FROM orders JOIN users ON owner=users.id
    WHERE status IN ('Reserved','Ready','Shipped') ORDER BY created`,
    )
    .all()
    .map(({ owner, lines, ...order }) => ({
      ...order,
      mine: owner === user.id,
      lines: JSON.parse(lines),
      next: nextState(order),
      expires: new Date(Date.parse(order.created) + 72 * 3600000).toISOString(),
    }))
  const activity = db
    .prepare(
      `SELECT order_id AS id,state,handle,changed FROM order_events
    JOIN users ON users.id=operator ORDER BY order_events.rowid DESC LIMIT 10`,
    )
    .all()
  const stockVersions = Object.fromEntries(
    db
      .prepare('SELECT product,revision FROM stock_versions')
      .all()
      .map((row) => [row.product, row.revision]),
  )
  return {
    audit,
    orders,
    activity,
    visits: visitQueue(db, user.id, now),
    stockVersions,
    returns: returnQueue(db, user),
  }
}

export function decideReturn(db, user, data) {
  atomic(db, () => {
    requireStaff(db, user)
    inspectReturn(db, user, data)
  })
}

export function adjustStock(db, user, { product, expected, revision, available, reason }) {
  expire(db)
  atomic(db, () => {
    requireStaff(db, user)
    check(Number.isSafeInteger(product), 'Select an item.')
    const current = db.prepare('SELECT qty FROM stock WHERE id=?').get(product)
    check(current, 'Unknown item.', 404)
    // A hold and its cancellation can restore the exact same count while a recount is open.
    const version = db.prepare('SELECT revision FROM stock_versions WHERE product=?').get(product)
    check(
      expected === current.qty && revision === (version?.revision ?? 0),
      'Stock changed. Review the new count before saving.',
      409,
    )
    check(
      Number.isSafeInteger(available) && available >= 0 && available <= 999,
      'Available stock must be a whole number from 0 to 999.',
    )
    check(available !== expected, 'Enter a different stock count.')
    check(
      reason === 'Recount' ||
        (reason === 'Received' && available > expected) ||
        (reason === 'Removed' && available < expected),
      'Choose a reason that matches the stock change.',
    )
    // Reservations are already set aside and must never be counted as free inventory.
    db.prepare('UPDATE stock SET qty=? WHERE id=?').run(available, product)
    db.prepare(
      `INSERT INTO stock_log(product,operator,logged,previous,available,reason)
      VALUES(?,?,?,?,?,?)`,
    ).run(product, user.id, new Date().toISOString(), expected, available, reason)
  })
}

function nextState(order) {
  if (order.method === 'Pickup')
    return { Reserved: 'Ready', Ready: 'Picked up' }[order.status] ?? null
  if (order.method === 'Delivery')
    return { Reserved: 'Shipped', Shipped: 'Delivered' }[order.status] ?? null
  return null
}

export function advanceOrder(db, user, { id, expected, next, code }) {
  expire(db)
  atomic(db, () => {
    requireStaff(db, user)
    check(typeof id === 'string', 'Choose a reservation.')
    const row = db.prepare('SELECT * FROM orders WHERE id=?').get(id)
    check(row && row.status === expected, 'Reservation changed. Review the updated queue.', 409)
    check(row.owner !== user.id, 'Another staff member must handle your reservation.', 403)
    const cancel = next === 'Cancelled' && ['Reserved', 'Ready'].includes(row.status)
    check(cancel || (next && nextState(row) === next), 'Invalid fulfillment step.', 409)
    if (!cancel && row.status === 'Ready') {
      const ready = db
        .prepare("SELECT code FROM order_events WHERE order_id=? AND state='Ready'")
        .get(id)
      check(
        typeof code === 'string' && ready?.code === code,
        'Check the customer’s collection code.',
      )
    }
    // Reservation already removed these units. Only cancellation or expiry restores them.
    if (cancel) release(db, row, next)
    else db.prepare('UPDATE orders SET status=? WHERE id=?').run(next, id)
    let reference = null
    if (next === 'Ready') reference = String(randomInt(100000, 1000000))
    if (next === 'Shipped') reference = 'SIM-' + id.slice(0, 8).toUpperCase()
    db.prepare(
      'INSERT INTO order_events(order_id,state,changed,operator,code) VALUES(?,?,?,?,?)',
    ).run(id, next, new Date().toISOString(), user.id, reference)
  })
}

export function attend(db, user, data, now = Date.now()) {
  expireVisits(db, now)
  atomic(db, () => {
    requireStaff(db, user)
    recordVisit(db, user, data, now)
  })
}
