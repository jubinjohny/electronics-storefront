import { randomUUID } from 'node:crypto'
import { atomic, check } from './db.js'
import { declineReasons, reasons, requiresInspection } from '../return-policy.js'

const returnWindow = 14 * 86400000
const changed = 'This return changed. Review the latest details before continuing.'

export function setupReturns(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS item_returns (
    id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
    product INTEGER NOT NULL REFERENCES stock(id), qty INTEGER NOT NULL CHECK(qty > 0),
    reason TEXT NOT NULL, created TEXT NOT NULL, decided TEXT,
    state TEXT NOT NULL CHECK(state IN ('Requested','Restocked','Inspection','Declined','Withdrawn')),
    operator TEXT REFERENCES users(id), explanation TEXT
  ) STRICT;
  CREATE INDEX IF NOT EXISTS returns_order ON item_returns(order_id);
  CREATE UNIQUE INDEX IF NOT EXISTS one_pending_per_line
    ON item_returns(order_id,product) WHERE state='Requested';`)
}

export function returnOptions(db, order, now = Date.now()) {
  if (!['Picked up', 'Delivered'].includes(order.status)) return
  const final = db
    .prepare('SELECT changed FROM order_events WHERE order_id=? AND state=?')
    .get(order.id, order.status)
  const until = Date.parse(final?.changed) + returnWindow
  if (!Number.isFinite(until)) return
  const records = db
    .prepare(
      `SELECT id, product, qty, reason, created, decided, state, explanation
    FROM item_returns WHERE order_id=? ORDER BY rowid DESC`,
    )
    .all(order.id)
  const choices = []
  if (now < until) {
    for (const line of order.lines) {
      const prior = records.filter((item) => item.product === line.id)
      if (prior.some((item) => item.state === 'Requested')) continue
      const received = prior.filter((item) => ['Restocked', 'Inspection'].includes(item.state))
      const remaining = line.qty - received.reduce((sum, item) => sum + item.qty, 0)
      if (remaining > 0) choices.push({ ...line, remaining, revision: prior.length })
    }
  }
  return { until: new Date(until).toISOString(), closed: now >= until, choices, records }
}

export function startReturn(db, user, { order, product, qty, reason, revision }, now = Date.now()) {
  check(typeof order === 'string' && Number.isSafeInteger(product), 'Choose an order and device.')
  check(reasons.includes(reason), 'Choose a reason for returning the device.')
  atomic(db, () => {
    const row = db
      .prepare('SELECT id,lines,status FROM orders WHERE owner=? AND id=?')
      .get(user.id, order)
    check(row, 'Order not found.', 404)
    const options = returnOptions(db, { ...row, lines: JSON.parse(row.lines) }, now)
    check(
      options && !options.closed,
      'Only devices received in the last 14 days can be returned.',
      409,
    )
    const line = options.choices.find((item) => item.id === product)
    // A retry must not claim another unit after the first request was already resolved.
    check(line && line.revision === revision, changed, 409)
    check(
      Number.isSafeInteger(qty) && qty >= 1 && qty <= line.remaining,
      'Check the return quantity.',
    )
    db.prepare(
      `INSERT INTO item_returns(id,order_id,product,qty,reason,created,state)
      VALUES(?,?,?,?,?,?,'Requested')`,
    ).run(randomUUID(), order, product, qty, reason, new Date(now).toISOString())
  })
}

export function withdrawReturn(db, user, { id }) {
  check(typeof id === 'string', 'Choose a return.')
  const revoked = db
    .prepare(
      `UPDATE item_returns SET state='Withdrawn', decided=?
    WHERE id=? AND state='Requested' AND order_id IN (SELECT id FROM orders WHERE owner=?)`,
    )
    .run(new Date().toISOString(), id, user.id)
  check(revoked.changes, changed, 409)
}

export function returnQueue(db, user) {
  const select = `SELECT r.id, r.order_id AS receipt, r.product, r.qty, r.created, r.reason, r.state,
    r.decided, r.explanation, orders.owner, orders.lines, users.handle
    FROM item_returns r JOIN orders ON r.order_id=orders.id JOIN users ON orders.owner=users.id`
  const format = ({ owner, lines, ...item }) => ({
    ...item,
    mine: owner === user.id,
    name: JSON.parse(lines).find((line) => line.id === item.product).name,
  })
  const pending = db
    .prepare(select + " WHERE r.state='Requested' ORDER BY r.created")
    .all()
    .map(format)
  const recent = db
    .prepare(select + ' WHERE r.decided IS NOT NULL ORDER BY r.decided DESC LIMIT 10')
    .all()
    .map(format)
  return { pending, recent }
}

// The caller verifies staff privileges inside the same transaction as the decision and stock update.
export function inspectReturn(db, user, { id, outcome, explanation }) {
  check(
    typeof id === 'string' && ['Restocked', 'Inspection', 'Declined'].includes(outcome),
    'Choose an outcome.',
  )
  const item = db
    .prepare(
      `SELECT r.product, r.qty, r.reason, orders.owner FROM item_returns r
    JOIN orders ON r.order_id=orders.id WHERE r.id=? AND r.state='Requested'`,
    )
    .get(id)
  check(item, changed, 409)
  check(item.owner !== user.id, 'Another staff member must handle your return.', 403)
  if (outcome === 'Declined')
    check(declineReasons.includes(explanation), 'Choose a reason for declining.')
  const timestamp = new Date().toISOString()
  if (outcome === 'Restocked') {
    check(!requiresInspection(item.reason), 'Set damaged or faulty devices aside for inspection.')
    // The operator never supplies an inventory quantity. Only the original return line is counted.
    const stock = db
      .prepare('UPDATE stock SET qty=qty+? WHERE id=? RETURNING qty')
      .get(item.qty, item.product)
    db.prepare(
      `INSERT INTO stock_log(product,operator,logged,previous,available,reason)
      VALUES(?,?,?,?,?,?)`,
    ).run(
      item.product,
      user.id,
      timestamp,
      stock.qty - item.qty,
      stock.qty,
      'Return #' + id.slice(0, 8),
    )
  }
  db.prepare('UPDATE item_returns SET state=?,operator=?,decided=?,explanation=? WHERE id=?').run(
    outcome,
    user.id,
    timestamp,
    outcome === 'Declined' ? explanation : null,
    id,
  )
}
