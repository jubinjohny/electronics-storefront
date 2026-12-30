import { atomic, check } from './db.js'

const duration = 30 * 60_000

export function setupAttendance(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS visit_log (
    revision TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),
    product INTEGER NOT NULL REFERENCES stock(id), starts TEXT NOT NULL,
    stage TEXT NOT NULL, changed TEXT NOT NULL, operator TEXT REFERENCES users(id)
  )`)
  if (
    !db
      .prepare('PRAGMA table_info(appointments)')
      .all()
      .some((column) => column.name === 'revision')
  ) {
    db.exec('ALTER TABLE appointments ADD COLUMN revision TEXT')
  }
  db.exec('UPDATE appointments SET revision=hex(randomblob(16)) WHERE revision IS NULL')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS visit_revision ON appointments(revision)')
}

// A drive or demo already started stays open until staff record its end.
export function expireVisits(db, now = Date.now()) {
  const until = new Date(now - duration).toISOString()
  if (!db.prepare('SELECT 1 FROM appointments WHERE starts<=?').get(until)) return
  atomic(db, () => {
    db.prepare(
      `INSERT INTO visit_log(revision,owner,product,starts,stage,changed)
      SELECT revision,owner,product,starts,'Missed',? FROM appointments WHERE starts<=?`,
    ).run(new Date(now).toISOString(), until)
    db.prepare('DELETE FROM appointments WHERE starts<=?').run(until)
  })
}

export function assertNoCurrentVisit(db, owner, product, now = Date.now()) {
  // Upserts must not overwrite an appointment while the customer is waiting for staff.
  const active = db
    .prepare('SELECT starts FROM appointments WHERE owner=? AND product=?')
    .get(owner, product)
  if (!active) return
  const start = Date.parse(active.starts)
  check(now < start || now >= start + duration, 'Check in for your current appointment first.', 409)
}

export function visitHistory(db, owner, now = Date.now()) {
  return db
    .prepare(
      `SELECT revision,product,starts,stage,changed FROM visit_log WHERE owner=?
    UNION ALL SELECT revision,product,starts,'Awaiting staff' AS stage,starts AS changed
    FROM appointments WHERE owner=? AND starts<=? ORDER BY changed DESC`,
    )
    .all(owner, owner, new Date(now).toISOString())
}

export function visitQueue(db, staffId, now) {
  const bookings = db
    .prepare(
      `SELECT revision,owner,product,starts,handle,'Booked' AS stage
      FROM appointments JOIN users ON owner=users.id
      UNION ALL SELECT revision,owner,product,starts,handle,stage
      FROM visit_log JOIN users ON owner=users.id WHERE stage='In progress'
      ORDER BY starts`,
    )
    .all()
  return bookings.map(({ owner, ...entry }) => ({
    ...entry,
    mine: owner === staffId,
    canStart:
      entry.stage === 'Booked' &&
      Date.parse(entry.starts) <= now &&
      now < Date.parse(entry.starts) + duration,
  }))
}

// The caller checks staff access and opens the write transaction.
export function recordVisit(db, user, { revision, next }, now) {
  check(typeof revision === 'string', 'Choose an appointment.')
  const changed = new Date(now).toISOString()
  if (next === 'Completed') {
    const result = db
      .prepare(
        `UPDATE visit_log SET stage='Completed',changed=?,operator=?
      WHERE revision=? AND stage='In progress' AND owner<>?`,
      )
      .run(changed, user.id, revision, user.id)
    check(result.changes, 'This appointment is no longer in progress.', 409)
    return
  }
  check(['In progress', 'Cancelled by staff'].includes(next), 'Choose a valid appointment action.')
  const appointment = db.prepare('SELECT * FROM appointments WHERE revision=?').get(revision)
  check(appointment, 'Appointment changed. Refresh the queue.', 409)
  check(appointment.owner !== user.id, 'Another staff member must manage your visit.', 403)
  if (next === 'In progress') {
    const start = Date.parse(appointment.starts)
    check(
      start <= now && now < start + duration,
      'Start within the scheduled 30-minute window.',
      409,
    )
    check(
      !db.prepare("SELECT 1 FROM visit_log WHERE stage='In progress'").get(),
      'Finish the current appointment first.',
      409,
    )
  }
  db.prepare(
    `INSERT INTO visit_log(revision,owner,product,starts,stage,changed,operator)
    VALUES(?,?,?,?,?,?,?)`,
  ).run(
    revision,
    appointment.owner,
    appointment.product,
    appointment.starts,
    next,
    changed,
    user.id,
  )
  db.prepare('DELETE FROM appointments WHERE revision=?').run(revision)
}
