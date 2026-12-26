// Run with node tools/people/portraits.mjs from the checkout.
import {strict as assert} from 'node:assert'
import {mkdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {createServer} from 'vite'

const {values} = parseArgs({options: {
  out: {type: 'string', default: 'public/people'},
  role: {type: 'string'},
  id: {type: 'string'},
  named: {type: 'boolean'},
  check: {type: 'boolean'}
}})
const roles = values.role ? [values.role] : values.named ? ['guest'] : ['guest', 'staff']
for (const role of roles) assert(['guest', 'staff'].includes(role), 'Role must be guest or staff')
assert(!values.named || !roles.includes('staff'), 'Named portraits are guest-only')
const server = await createServer({logLevel: 'error', cacheDir:'node_modules/.vite-studio',
  server: {host: '127.0.0.1', port: 0, watch:null, hmr: false}})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.route('**/__portrait', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><title>Portrait studio</title>'
  }))
  await page.goto(new URL('/__portrait', server.resolvedUrls.local[0]).href)
  const roster = await page.evaluate(async () => {
    const {studio} = await import('/tools/people/studio.mjs')
    window.paintPortrait = await studio()
    return (await import('/src/sim/customers.ts')).portraitRoster()
  })
  const out = resolve(values.out, values.named ? 'neighbors' : '')
  if (!values.check) await mkdir(out, {recursive: true})
  async function render(id, role, name) {
    const encoded = await page.evaluate(args => window.paintPortrait(...args), [id, role, name])
    const bytes = Buffer.from(encoded, 'base64')
    const filename = (name || (role === 'staff' ? 'staff-portrait' : 'portrait') + id) + '.webp'
    const image = sharp(bytes)
    const info = await image.metadata()
    assert.equal(info.format, 'webp')
    assert.equal(info.width, name ? 112 : 144)
    assert.equal(info.height, info.width)
    assert((await image.stats()).entropy > 3, 'Empty or nearly blank image ' + filename)
    assert.deepEqual(errors, [])
    if (!values.check) await writeFile(resolve(out, filename), bytes)
    console.log(values.check ? 'Checked' : 'Wrote', filename, bytes.length)
  }
  for (const role of roles) {
    const count = role === 'guest' ? 16 : 5
    const ids = values.id === undefined ? Array.from({length: count}, (_, index) => index) : [Number(values.id)]
    for (const id of ids) {
      assert(Number.isInteger(id) && id >= 0 && id < count, 'Out of range portrait index')
      if (values.named) {
        for (const guest of roster) if (guest.portrait === id) await render(id, role, guest.name)
      } else await render(id, role)
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
