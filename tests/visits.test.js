import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/db.js'
import { setupCommunity, book, schedule, review, reviews } from '../server/community.js'
test('one showroom slot per customer and product, safe rebooking, reviews by account', () => {
  const db = database(':memory:')
  setupCommunity(db)
  db.exec("INSERT INTO users(id,handle) VALUES('one','river'),('two','cloud')")
  const [first, second] = schedule(db, 'one').slots
  book(db, 'one', { product: 1, starts: first })
  book(db, 'two', { product: 1, starts: second })
  assert.throws(() => book(db, 'one', { product: 1, starts: second }), /unavailable/)
  assert.equal(schedule(db, 'one').mine[0].starts, first)
  book(db, 'two', { product: 1, starts: null })
  book(db, 'one', { product: 1, starts: second })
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
