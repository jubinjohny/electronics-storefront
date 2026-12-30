import { randomBytes, randomUUID } from 'node:crypto'
import { atomic, check, digest } from './db.js'

const invalid = 'Check the code. It may have expired or already been used.'

export function receiptCode(db, user, { order, revoke }, now = Date.now()) {
  check(!user.handle && user.guestExpires > now, 'An active guest session is required.', 403)
  check(typeof order === 'string', 'Choose an order.')
  return atomic(db, () => {
    const row = db.prepare('SELECT status FROM orders WHERE id=? AND owner=?').get(order, user.id)
    check(row, 'Order not found.', 404)
    db.prepare('DELETE FROM guest_receipts WHERE receipt=? OR expires<=?').run(order, now)
    if (revoke === true) return {}
    check(!['Expired', 'Cancelled'].includes(row.status), 'Choose an active or completed order.', 409)
    const code = randomBytes(32).toString('base64url')
    const expires = now + 30 * 86400000
    db.prepare('INSERT INTO guest_receipts(receipt,owner,token,available,expires) VALUES(?,?,?,?,?)')
      .run(order, user.id, digest(code), user.guestExpires, expires)
    return { code }
  })
}

export function claimReceipt(db, user, { code }, now = Date.now()) {
  check(
    user.handle && !db.prepare('SELECT 1 FROM staff WHERE owner=?').get(user.id),
    'Sign in to a customer account to recover an order.',
    403,
  )
  // Count failed attempts across sessions and restarts, outside the claim rollback.
  db.prepare('DELETE FROM receipt_attempts WHERE until<=?').run(now)
  const { attempts } = db.prepare(
    `INSERT INTO receipt_attempts VALUES(?,?,1)
     ON CONFLICT(owner) DO UPDATE SET attempts=attempts+1 RETURNING attempts`,
  ).get(user.id, now + 10 * 60_000)
  check(attempts <= 6, 'Too many attempts. Wait ten minutes before trying again.', 429)
  check(typeof code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(code.trim()), invalid)
  atomic(db, () => {
    const row = db.prepare(
      `SELECT r.receipt,r.owner,r.available,o.status FROM guest_receipts r
       JOIN orders o ON o.id=r.receipt AND o.owner=r.owner
       JOIN users u ON u.id=r.owner
       WHERE r.token=? AND r.expires>? AND u.handle IS NULL`,
    ).get(digest(code.trim()), now)
    check(row, invalid)
    check(row.available <= now, 'Wait until the original guest session expires.', 409)
    check(
      ['Delivered', 'Picked up'].includes(row.status),
      'Only completed pickups and deliveries can be recovered.',
      409,
    )
    // The old checkout retry key must never collide with a purchase by this account.
    db.prepare('UPDATE orders SET owner=?,request=? WHERE id=? AND owner=?')
      .run(user.id, randomUUID(), row.receipt, row.owner)
    db.prepare('DELETE FROM guest_receipts WHERE receipt=?').run(row.receipt)
    db.prepare('DELETE FROM receipt_attempts WHERE owner=?').run(user.id)
  })
}
