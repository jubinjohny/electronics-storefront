import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/db.js'
import { setupCommunity, book, schedule, review, reviews } from '../server/community.js'

test('demo slots keep their store hours and time zone across the daylight saving boundary', (t) => {
  const before = process.env.TZ
  process.env.TZ = 'America/Toronto'
  const db = database(':memory:')
  t.after(() => {
    db.close()
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  })
  setupCommunity(db)
  const { slots, timeZone } = schedule(db, 'one', Date.parse('2026-03-06T17:00:00Z'))
  assert.equal(timeZone, 'America/Toronto')
  assert.equal(slots.length, 24)
  assert.equal(slots[0], '2026-03-07T15:00:00.000Z')
  assert.equal(slots[4], '2026-03-09T14:00:00.000Z')
})

test('one showroom slot per customer and product, safe rebooking, reviews by account', () => {
  const db = database(':memory:')
  setupCommunity(db)
  db.exec("INSERT INTO users(id,handle) VALUES('one','river'),('two','cloud')")
  const [first, second] = schedule(db, 'one').slots
  book(db, 'one', { product: 1, starts: first })
  book(db, 'two', { product: 1, starts: second })
  const firstRevision = schedule(db, 'one').mine[0].revision
  const secondRevision = schedule(db, 'two').mine[0].revision
  assert.throws(
    () => book(db, 'one', { product: 1, starts: second, expected: first, revision: firstRevision }),
    /unavailable/,
  )
  assert.equal(schedule(db, 'one').mine[0].starts, first)
  book(db, 'two', { product: 1, starts: null, expected: second, revision: secondRevision })
  book(db, 'one', { product: 1, starts: second, expected: first, revision: firstRevision })
  assert.ok(schedule(db, 'two').slots.includes(first))
  assert.deepEqual(schedule(db, 'two').mine, [])
  const data = { product: 1, rating: 4, comment: 'Love this one.' }
  assert.throws(() => review(db, { id: 'one' }, data), /Sign in/)
  const user = { id: 'one', handle: 'river' }
  review(db, user, data)
  review(db, user, { ...data, rating: 5 })
  assert.equal(reviews(db).length, 1)
  assert.equal(reviews(db)[0].rating, 5)
  db.close()
})

test('a stale demo change cannot replace or remove a newer time, and retries are safe', () => {
  const db = database(':memory:')
  setupCommunity(db)
  db.exec("INSERT INTO users(id) VALUES('one')")
  const [first, second, third] = schedule(db, 'one').slots
  const revisions = new Map()
  const submit = (starts, expected) => {
    book(db, 'one', { product: 1, starts, expected, revision: revisions.get(expected) })
    if (starts) revisions.set(starts, schedule(db, 'one').mine[0].revision)
  }
  submit(first)
  submit(first)
  submit(second, first)
  submit(second, first)
  const stale = revisions.get(second)
  submit(first, second)
  submit(second, first)
  assert.throws(
    () =>
      book(db, 'one', {
        product: 1,
        expected: second,
        starts: null,
        revision: stale,
      }),
    /demo changed/,
  )
  assert.throws(() => submit(null, first), /demo changed/)
  assert.throws(() => submit(third, first), /demo changed/)
  assert.throws(() => submit(third), /demo changed/)
  assert.deepEqual(
    schedule(db, 'one').mine.map((v) => v.starts),
    [second],
  )
  submit(null, second)
  submit(null, second)
  assert.throws(() => submit(third, second), /demo changed/)
  assert.deepEqual(schedule(db, 'one').mine, [])
  submit(first)
  db.prepare('UPDATE appointments SET starts=? WHERE revision=?').run(
    new Date(Date.now() - 60_000).toISOString(),
    revisions.get(first),
  )
  assert.throws(() => submit(null, first), /demo changed/)
  db.close()
})
