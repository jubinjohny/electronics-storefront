import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { app } from './http.js'
import catalog from '../catalog.json' with { type: 'json' }

const port = Number(process.env.PORT || catalog.port)
mkdirSync(new URL('../.data/', import.meta.url), { recursive: true })
const file = fileURLToPath(new URL('../.data/store.sqlite', import.meta.url))
const dev = process.argv.includes('--dev')
  ? await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: { host: '127.0.0.1', port: port + 100 } },
    })
  : null
app(file, dev).listen(port, '127.0.0.1', () =>
  console.log(catalog.brand + ' · http://127.0.0.1:' + port),
)
