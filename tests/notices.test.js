import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')

test('catalog identity and full browser dependency notices are available before startup', () => {
  const { brand, label } = JSON.parse(read('catalog.json'))
  const { document } = new JSDOM(read('index.html')).window
  assert.equal(document.title, brand + ' · ' + label)
  assert.equal(document.querySelector('link[rel="license"]').getAttribute('href'), '/NOTICE.txt')
  const notices = read('public/NOTICE.txt')
  for (const name of Object.keys(JSON.parse(read('package.json')).dependencies)) {
    const license = read('node_modules/' + name + '/LICENSE').trim()
    assert.ok(license.length && notices.includes(license), 'Update NOTICE.txt for ' + name)
  }
})
