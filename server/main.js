import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { file } from './data.js'
import { app } from './http.js'
import catalog from '../catalog.json' with { type: 'json' }

const port = Number(process.env.PORT || catalog.port)
const origin = process.env.STORE_ORIGIN
if (origin !== undefined && process.argv.includes('--dev')) {
  throw new Error('STORE_ORIGIN requires a built storefront. Unset it for local development.')
}
mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
const dev = process.argv.includes('--dev')
  ? await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: { host: '127.0.0.1', port: port + 100 } },
    })
  : null
const server = app(file, dev, origin)
server.listen(port, '127.0.0.1', () =>
  console.log(catalog.brand + ' · ' + (origin || 'http://127.0.0.1:' + server.address().port)),
)
