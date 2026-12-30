import { DatabaseSync } from 'node:sqlite'
import { randomUUID, randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import catalog from '../catalog.json' with { type: 'json' }

const derive = promisify(scrypt)
export const digest = (token) => createHash('sha256').update(token).digest('hex')
export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}

export function database(file) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS stock (id INTEGER PRIMARY KEY, qty INTEGER NOT NULL CHECK(qty >= 0));
    CREATE TABLE IF NOT EXISTS stock_versions (
      product INTEGER PRIMARY KEY REFERENCES stock(id), revision INTEGER NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS track_stock_change AFTER UPDATE OF qty ON stock
    WHEN NEW.qty <> OLD.qty BEGIN
      INSERT INTO stock_versions(product,revision) VALUES(NEW.id,1)
      ON CONFLICT(product) DO UPDATE SET revision=revision+1;
    END;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, handle TEXT UNIQUE COLLATE NOCASE, salt TEXT, verifier BLOB);
    CREATE TABLE IF NOT EXISTS staff (owner TEXT PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS stock_log (
      seq INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES stock(id),
      operator TEXT NOT NULL REFERENCES users(id), logged TEXT NOT NULL,
      previous INTEGER NOT NULL, available INTEGER NOT NULL, reason TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), expires INTEGER);
    CREATE TABLE IF NOT EXISTS password_resets (
      owner TEXT PRIMARY KEY REFERENCES users(id), token TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guest_receipts (
      receipt TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),
      token TEXT NOT NULL UNIQUE, available INTEGER NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS receipt_attempts (
      owner TEXT PRIMARY KEY REFERENCES users(id), until INTEGER NOT NULL, attempts INTEGER NOT NULL
    );
  `)
  const seed = db.prepare('INSERT OR IGNORE INTO stock VALUES(?,?)')
  for (const p of catalog.products) seed.run(p.id, p.stock)
  return db
}

export function products(db) {
  const find = db.prepare('SELECT qty FROM stock WHERE id=?')
  return catalog.products.map((p) => ({ ...p, stock: find.get(p.id).qty }))
}

export function current(db, token) {
  return db
    .prepare(
      `SELECT id,handle,CASE WHEN handle IS NULL THEN expires END AS guestExpires
       FROM users JOIN sessions ON users.id=sessions.owner WHERE token=? AND expires>?`,
    )
    .get(digest(token), Date.now())
}

function validatePassword(secret) {
  check(
    typeof secret === 'string' && secret.length >= 10 && secret.length <= 128,
    'Choose a password of 10–128 characters.',
  )
}

async function credentials(secret) {
  const salt = randomBytes(16).toString('hex')
  return { salt, verifier: await derive(secret, salt, 64) }
}

export function issueRecovery(db, handle) {
  const code = randomBytes(24).toString('base64url')
  return atomic(db, () => {
    const now = Date.now()
    db.prepare('DELETE FROM password_resets WHERE expires<=?').run(now)
    const user = db.prepare('SELECT id FROM users WHERE handle=?').get(handle.trim())
    check(user, 'Could not issue a code. Check the account and database.')
    db.prepare(
      `INSERT INTO password_resets(owner,token,expires) VALUES(?,?,?)
      ON CONFLICT(owner) DO UPDATE SET token=excluded.token,expires=excluded.expires`,
    ).run(user.id, digest(code), now + 10 * 60_000)
    return code
  })
}

export async function resetPassword(db, { handle, code, newPassword }) {
  const invalid = 'The username or reset code is incorrect or the code has expired.'
  validatePassword(newPassword)
  check(typeof code === 'string' && typeof handle === 'string', invalid)
  const token = digest(code.trim())
  // Look up the code first. An unverified request never searches the account directory by name.
  const user = db
    .prepare(
      `SELECT id,handle,salt,verifier FROM password_resets JOIN users ON owner=id
     WHERE token=? AND expires>?`,
    )
    .get(token, Date.now())
  check(user && user.handle.toLowerCase() === handle.trim().toLowerCase(), invalid)
  const candidate = await derive(newPassword, user.salt, 64)
  check(!timingSafeEqual(candidate, user.verifier), 'Choose a different password.')
  const { salt, verifier } = await credentials(newPassword)
  // A second submission or a newer code can win while scrypt runs outside the transaction.
  atomic(db, () => {
    const result = db
      .prepare('DELETE FROM password_resets WHERE owner=? AND token=? AND expires>?')
      .run(user.id, token, Date.now())
    check(result.changes, invalid)
    db.prepare('UPDATE users SET salt=?,verifier=? WHERE id=?').run(salt, verifier, user.id)
    db.prepare('DELETE FROM sessions WHERE owner=?').run(user.id)
  })
}

// Explicitly leaving an active guest session revokes its optional receipt codes.
// Routine garbage collection of naturally expired sessions must leave them usable.
export function endSession(db, token) {
  const now = Date.now()
  const hash = digest(token)
  db.prepare(
    'DELETE FROM guest_receipts WHERE owner IN (SELECT owner FROM sessions WHERE token=? AND expires>?)',
  ).run(hash, now)
  db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(hash, now)
}

export async function signIn(db, action, data, token) {
  const handle = typeof data.handle === 'string' ? data.handle.trim() : ''
  const secret = data.password
  let user
  if (action === 'guest') {
    if (current(db, token)) return token
    user = { id: randomUUID() }
    db.prepare('INSERT INTO users(id) VALUES(?)').run(user.id)
  } else {
    check(
      /^[a-z0-9_.-]{3,32}$/i.test(handle),
      'Use 3–32 letters, numbers, dots, dashes or underscores.',
    )
    validatePassword(secret)
    user = db.prepare('SELECT * FROM users WHERE handle=?').get(handle)
    if (action === 'register') {
      check(!user, 'This username is already taken.', 409)
      const guest = current(db, token)
      check(!guest?.handle, 'Sign out before creating another account.', 409)
      const { salt, verifier } = await credentials(secret)
      // Registration keeps this guest's order and appointment owner. Never attach them on login.
      if (guest) check(current(db, token)?.id === guest.id, 'Your guest session ended.', 412)
      user = guest || { id: randomUUID() }
      const result = guest
        ? db
            .prepare(
              'UPDATE OR IGNORE users SET handle=?,salt=?,verifier=? WHERE id=? AND handle IS NULL',
            )
            .run(handle, salt, verifier, guest.id)
        : db
            .prepare('INSERT OR IGNORE INTO users VALUES(?,?,?,?)')
            .run(user.id, handle, salt, verifier)
      check(result.changes, 'This username is already taken.', 409)
    } else {
      const candidate = await derive(secret, user?.salt || 'unknown', 64)
      check(
        user && timingSafeEqual(user.verifier, candidate),
        'Incorrect username or password.',
        401,
      )
    }
  }
  const fresh = randomBytes(32).toString('hex')
  atomic(db, () => {
    // A reset during password verification must also invalidate this in-flight sign-in.
    if (action === 'login') {
      check(
        db.prepare('SELECT 1 FROM users WHERE id=? AND salt=?').get(user.id, user.salt),
        'Incorrect username or password.',
        401,
      )
    }
    endSession(db, token)
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      digest(fresh),
      user.id,
      Date.now() + 7 * 86400000,
    )
  })
  return fresh
}

// Reserve inventory and save the receipt together. No await may split a transaction.
export function atomic(db, operation) {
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
