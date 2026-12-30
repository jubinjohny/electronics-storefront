import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { database } from './db.js'
import { setStaff } from './operations.js'

const file = fileURLToPath(new URL('../.data/store.sqlite', import.meta.url))
const [action, handle] = process.argv.slice(2)
let db
try {
  if (!existsSync(file)) throw new Error('Start the store and create a member account first.')
  db = database(file)
  setStaff(db, action, handle)
  console.log('Access updated. Sign in again to apply the new permissions.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  db?.close()
}
