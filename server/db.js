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
    CREATE TABLE IF NOT EXISTS stock (id INTEGER PRIMARY KEY, qty INTEGER NOT NULL CHECK(qty >= 0));
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, handle TEXT UNIQUE COLLATE NOCASE, salt TEXT, verifier BLOB);
    CREATE TABLE IF NOT EXISTS staff (owner TEXT PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS stock_log (
      seq INTEGER PRIMARY KEY, product INTEGER NOT NULL REFERENCES stock(id),
      operator TEXT NOT NULL REFERENCES users(id), logged TEXT NOT NULL,
      previous INTEGER NOT NULL, available INTEGER NOT NULL, reason TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), expires INTEGER);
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
      'SELECT id,handle FROM users JOIN sessions ON users.id=sessions.owner WHERE token=? AND expires>?',
    )
    .get(digest(token), Date.now())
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
    check(
      typeof secret === 'string' && secret.length >= 10 && secret.length <= 128,
      'Choose a password of 10–128 characters.',
    )
    user = db.prepare('SELECT * FROM users WHERE handle=?').get(handle)
    if (action === 'register') {
      check(!user, 'This username is already taken.', 409)
      const guest = current(db, token)
      check(!guest?.handle, 'Sign out before creating another account.', 409)
      const salt = randomBytes(16).toString('hex')
      const verifier = await derive(secret, salt, 64)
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
  db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(digest(token), Date.now())
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
    digest(fresh),
    user.id,
    Date.now() + 7 * 86400000,
  )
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
