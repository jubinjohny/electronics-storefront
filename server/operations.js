import { atomic, check } from './db.js'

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
    }
  })
}

function allowed(db, user) {
  return Boolean(user?.handle && db.prepare('SELECT 1 FROM staff WHERE owner=?').get(user.id))
}

export function requireStaff(db, user) {
  check(allowed(db, user), 'Staff access required.', 403)
}

export function desk(db, user) {
  if (!allowed(db, user)) return null
  const audit = db
    .prepare(
      `SELECT seq, product, handle, logged, previous, available, reason
      FROM stock_log JOIN users ON operator=users.id ORDER BY seq DESC LIMIT 12`,
    )
    .all()
  return { audit }
}

export function adjustStock(db, user, { product, expected, available, reason }) {
  atomic(db, () => {
    requireStaff(db, user)
    check(Number.isSafeInteger(product), 'Select an item.')
    const current = db.prepare('SELECT qty FROM stock WHERE id=?').get(product)
    check(current, 'Unknown item.', 404)
    check(expected === current.qty, 'Stock changed. Review the new count before saving.', 409)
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
