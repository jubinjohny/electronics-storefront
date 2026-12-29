import { randomUUID } from 'node:crypto'
import { check, products } from './db.js'

export function setupOrders(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), request TEXT NOT NULL,
    lines TEXT NOT NULL, total INTEGER, method TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL,
    UNIQUE(owner,request)
  )`)
}

// Reserve inventory and save the receipt together. No await may split a transaction.
function atomic(db, operation) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = operation()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}
function receipt(row) {
  const { id, lines, total, method, created, status } = row
  return { id, lines: JSON.parse(lines), total, method, created, status }
}
export function history(db, owner) {
  return db
    .prepare('SELECT * FROM orders WHERE owner=? ORDER BY rowid DESC')
    .all(owner)
    .map(receipt)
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
  return atomic(db, () => {
    // A retry after a dropped response must return the same receipt without decrementing stock twice.
    const previous = db
      .prepare('SELECT * FROM orders WHERE owner=? AND request=?')
      .get(owner, request)
    const all = products(db)
    const seen = new Set()
    const lines = items.map((item) => {
      const p = all.find((p) => p.id === item?.id)
      check(p && !seen.has(p.id), 'Unknown or duplicate product.')
      seen.add(p.id)
      check(Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= 50, 'Invalid quantity.')
      return { id: p.id, name: p.name, price: p.price, qty: item.qty }
    })
    if (previous) {
      check(
        previous.lines === JSON.stringify(lines) && previous.method === method,
        'Checkout reference already used.',
        409,
      )
      return receipt(previous)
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
  return atomic(db, () => {
    const row = db.prepare('SELECT * FROM orders WHERE owner=? AND id=?').get(owner, id)
    check(row, 'Order not found.', 404)
    if (row.status === 'Reserved') {
      for (const line of JSON.parse(row.lines)) {
        db.prepare('UPDATE stock SET qty=qty+? WHERE id=?').run(line.qty, line.id)
      }
      row.status = 'Cancelled'
      db.prepare('UPDATE orders SET status=? WHERE id=?').run(row.status, id)
    }
    return receipt(row)
  })
}
