import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const file = process.env.STORE_DB
  ? resolve(process.env.STORE_DB)
  : fileURLToPath(new URL('../.data/store.sqlite', import.meta.url))
