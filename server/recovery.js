import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { file } from './data.js'
import { database, issueRecovery } from './db.js'

let db
const input = createInterface({ input: process.stdin, output: process.stderr })
try {
  if (!existsSync(file)) throw new Error('Start the store and create a member account first.')
  const handle = await input.question('Verified account username: ')
  db = database(file)
  const code = issueRecovery(db, handle)
  console.error('Share privately with the verified owner. Expires in 10 minutes.')
  process.stdout.write(code + '\n')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  input.close()
  db?.close()
}
