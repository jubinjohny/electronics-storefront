import { setupAttendance, assertNoCurrentVisit } from './attendance.js'
import { randomUUID } from 'node:crypto'
import catalog from '../catalog.json' with { type: 'json' }
import { check, atomic } from './db.js'
export function setupCommunity(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reviews (
      product INTEGER REFERENCES stock(id), owner TEXT REFERENCES users(id),
      rating INTEGER, comment TEXT, PRIMARY KEY(product,owner));
    CREATE TABLE IF NOT EXISTS appointments (
      owner TEXT REFERENCES users(id), product INTEGER REFERENCES stock(id),
      starts TEXT UNIQUE, revision TEXT, PRIMARY KEY(owner,product));
  `)
  setupAttendance(db)
}
export function reviews(db) {
  return db
    .prepare(
      'SELECT product,handle,rating,comment FROM reviews JOIN users ON owner=users.id ORDER BY reviews.rowid DESC',
    )
    .all()
}
export function review(db, user, { product, rating, comment }) {
  check(user.handle, 'Sign in to publish a review.', 401)
  check(
    catalog.products.some((p) => p.id === product),
    'Choose an item.',
  )
  check(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'Choose a rating.')
  check(
    typeof comment === 'string' && comment.trim().length > 1 && comment.length <= 500,
    'Enter 2–500 characters.',
  )
  db.prepare(
    `INSERT INTO reviews VALUES(?,?,?,?) ON CONFLICT(product,owner)
    DO UPDATE SET rating=excluded.rating,comment=excluded.comment`,
  ).run(product, user.id, rating, comment.trim())
}

export function schedule(db, owner, now = Date.now()) {
  const mine = db
    .prepare(
      'SELECT product,starts,revision FROM appointments WHERE owner=? AND starts>? ORDER BY starts',
    )
    .all(owner, new Date(now).toISOString())
  const reserved = new Set(
    db
      .prepare('SELECT starts FROM appointments WHERE starts>?')
      .all(new Date(now).toISOString())
      .map((r) => r.starts),
  )
  const slots = []
  // Use calendar days in the local showroom timezone rather than repeated 24-hour intervals across DST.
  for (let d = 1; d <= 7; d++) {
    const day = new Date(now)
    day.setDate(day.getDate() + d)
    if (day.getDay() === 0) continue
    for (const hour of [10, 12, 14, 16]) {
      day.setHours(hour, 0, 0, 0)
      if (!reserved.has(day.toISOString())) slots.push(day.toISOString())
    }
  }
  return { mine, slots, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
}
export function book(db, owner, { product, starts, expected = null, revision = null }) {
  check(
    catalog.products.some((p) => p.id === product),
    'Choose a product.',
  )
  atomic(db, () => {
    const { mine, slots } = schedule(db, owner)
    const existing = mine.find((visit) => visit.product === product)
    const previous = existing?.starts ?? null
    const changed = 'Your demo changed. Review its current time and try again.'
    // A cancellation can be retried after removal. A demo already under way is no longer cancellable.
    if (previous === starts) {
      if (starts === null && expected !== null) {
        check(typeof revision === 'string', changed, 409)
        const started = db
          .prepare(
            `SELECT 1 FROM appointments WHERE owner=? AND revision=?
           UNION ALL SELECT 1 FROM visit_log WHERE owner=? AND revision=?`,
          )
          .get(owner, revision, owner, revision)
        check(!started, changed, 409)
      }
      return
    }
    // Moving away and back to the same time creates a different reservation.
    check(previous === expected && (existing?.revision ?? null) === revision, changed, 409)
    if (starts === null) {
      db.prepare('DELETE FROM appointments WHERE owner=? AND product=?').run(owner, product)
      return
    }
    assertNoCurrentVisit(db, owner, product)
    check(slots.includes(starts), 'This slot is unavailable. Choose a new time.', 409)
    db.prepare(
      `INSERT INTO appointments(owner,product,starts,revision) VALUES(?,?,?,?) ON CONFLICT(owner,product)
    DO UPDATE SET starts=excluded.starts,revision=excluded.revision`,
    ).run(owner, product, starts, randomUUID())
  })
}
