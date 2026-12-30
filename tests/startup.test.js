import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import catalog from '../catalog.json' with { type: 'json' }

test(
  'standalone server creates only the selected sample database',
  { timeout: 10000 },
  async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'store-startup-'))
    const file = join(directory, 'fixture', 'store.sqlite')
    const script = fileURLToPath(new URL('../server/main.js', import.meta.url))
    const child = spawn(process.execPath, [script], {
      env: { ...process.env, STORE_DB: file, PORT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const exit = once(child, 'exit')
    t.after(async () => {
      if (child.exitCode === null) child.kill('SIGTERM')
      await exit
      rmSync(directory, { recursive: true, force: true })
    })
    const [line] = await Promise.race([once(child.stdout, 'data'), exit])
    const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.ok(url)
    const state = await (await fetch(url + '/api/store')).json()
    assert.equal(state.brand, catalog.brand)
    assert.equal(state.user, null)
    assert.equal(state.desk, null)
    assert.ok(existsSync(file))
  },
)
