import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { atomic, check, current } from './db.js'
import { expire, history } from './orders.js'
import { expireVisits } from './attendance.js'

const derive = promisify(scrypt)

export async function closeCustomer(db, token, { password, confirmed }) {
  const session = current(db, token)
  check(session?.handle, 'Sign in to your customer account.', 403)
  check(confirmed === true, 'Confirm that you want to close this account.')
  const id = session.id
  const user = db.prepare('SELECT salt,verifier FROM users WHERE id=?').get(id)
  check(typeof password === 'string' && password.length >= 10 && password.length <= 128,
    'Enter your current password.')
  const candidate = await derive(password, user.salt, 64)
  check(timingSafeEqual(candidate, user.verifier), 'Check your current password.', 403)
  expire(db)
  expireVisits(db)
  atomic(db, () => {
    // Recheck after password derivation. Another tab can end this session or place a hold.
    check(current(db, token)?.id === id, 'Your session changed. Sign in again.', 412)
    check(!db.prepare('SELECT 1 FROM staff WHERE owner=?').get(id), 'Staff accounts require operator review.', 403)
    check(!db.prepare('SELECT 1 FROM appointments WHERE owner=?').get(id) &&
      !db.prepare("SELECT 1 FROM visit_log WHERE owner=? AND stage='In progress'").get(id),
      'Cancel or finish your visits before closing your account.', 409)
    for (const order of history(db, id)) {
      check(!['Reserved', 'Ready', 'Shipped'].includes(order.status),
        'Finish or cancel your active order first.', 409)
      const pending = order.returns?.records.some((row) => row.state === 'Requested')
      check(!pending && !order.returns?.choices.length,
        'Wait for pending returns and remaining return windows to finish.', 409)
    }
    for (const table of ['sessions', 'password_resets', 'reviews', 'receipt_attempts', 'guest_receipts']) {
      db.prepare('DELETE FROM ' + table + ' WHERE owner=?').run(id)
    }
    // Keep the random internal reference used by historical inventory and attendance records.
    db.prepare('UPDATE users SET handle=NULL, salt=NULL, verifier=NULL WHERE id=?').run(id)
  })
}
