// Tests of the browser scripts' harness (ui-workbench D3), with a stand-in server so
// they need neither bin/opentodo nor Playwright: `node --test scripts/lib`.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { HIDE_CSS, VIEWPORTS, contextOptions, freePort, heightFor, newContext, serverFromEnv, startServer } from './harness.mjs'

// A stand-in for bin/opentodo: answers /healthz on OPENTODO_ADDR and writes its environment
// into the data directory, so a test sees what the server was given.
const fake = mkdtempSync(join(tmpdir(), 'harness-test-'))
const FAKE = join(fake, 'fake-server.mjs')
writeFileSync(FAKE, `
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
const e = process.env
writeFileSync(e.OPENTODO_DATA_DIR + '/env.json', JSON.stringify({ demo: e.OPENTODO_DEMO, baseUrl: e.OPENTODO_BASE_URL, extra: e.EXTRA }))
if (e.EXIT_AT_ONCE) { console.error('bad config'); process.exit(3) }
console.error('listening')
const [host, port] = e.OPENTODO_ADDR.split(':')
createServer((q, r) => { r.end(q.url === '/healthz' ? 'ok' : 'page') }).listen(Number(port), host)
`)
const opts = { bin: process.execPath, args: [FAKE] }
test.after(() => rmSync(fake, { recursive: true, force: true }))

test('freePort gives a port that can be listened on', async () => {
  const port = await freePort()
  assert.ok(port > 0 && port < 65536)
  const s = createServer()
  await new Promise((ok, fail) => { s.on('error', fail); s.listen(port, '127.0.0.1', ok) })
  await new Promise((ok) => s.close(ok))
})

test('startServer waits for /healthz, passes the environment and removes its data directory on stop', async () => {
  const server = await startServer({ ...opts, demo: true, baseUrl: true, env: { EXTRA: 'x' } })
  assert.match(server.base, /^http:\/\/127\.0\.0\.1:\d+$/)
  assert.equal(await (await fetch(server.base + '/healthz')).text(), 'ok')
  assert.deepEqual(JSON.parse(readFileSync(join(server.dataDir, 'env.json'), 'utf8')), { demo: 'true', baseUrl: server.base, extra: 'x' })
  await server.stop()
  assert.equal(existsSync(server.dataDir), false)
  await assert.rejects(fetch(server.base + '/healthz'))
})

test('startServer keeps a given data directory, copies a fixture database and names the host', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'harness-data-'))
  const db = join(fake, 'opentodo.db')
  writeFileSync(db, 'fixture')
  const server = await startServer({ ...opts, dataDir: dir, db, host: 'localhost' })
  assert.match(server.base, /^http:\/\/localhost:\d+$/)
  assert.equal(readFileSync(join(dir, 'opentodo.db'), 'utf8'), 'fixture')
  await server.stop()
  assert.ok(existsSync(dir), 'a data directory the caller gave is kept')
  rmSync(dir, { recursive: true, force: true })
})

test('startServer fails with the server output when the binary exits', async () => {
  await assert.rejects(startServer({ ...opts, env: { EXIT_AT_ONCE: '1' }, output: 'capture' }), /exited with 3[\s\S]*bad config/)
  await assert.rejects(startServer({ bin: join(fake, 'missing') }), /did not start/)
})

test('a script that ends stops its server; one that fails prints the server output', async () => {
  const { spawnSync } = await import('node:child_process')
  const harness = new URL('./harness.mjs', import.meta.url).href
  const run = (tail) => spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { startServer } from ${JSON.stringify(harness)}
    const s = await startServer({ bin: process.execPath, args: [${JSON.stringify(FAKE)}], output: 'on-failure' })
    console.log(s.proc.pid)
    ${tail}`], { encoding: 'utf8', timeout: 20_000 })
  // Gone or a zombie (a container's init may never reap it).
  const alive = (pid) => {
    try { return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, 'utf8')) } catch { /* no /proc, or gone */ }
    try { process.kill(pid, 0); return true } catch { return false }
  }
  const ok = run('')
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(ok.stderr, '', 'a passing script prints nothing of the server')
  const failed = run('throw new Error("check failed")')
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /server output[\s\S]*listening/)
  await new Promise((r) => setTimeout(r, 200))
  for (const r of [ok, failed]) assert.equal(alive(Number(r.stdout.trim())), false, 'the server is gone')
})

test('serverFromEnv uses OPENTODO_URL and never stops it', async () => {
  process.env.OPENTODO_URL = 'http://127.0.0.1:9/'
  try {
    const s = await serverFromEnv(opts)
    assert.equal(s.base, 'http://127.0.0.1:9')
    assert.equal(s.external, true)
    await s.stop()
  } finally { delete process.env.OPENTODO_URL }
  const own = await serverFromEnv(opts)
  assert.notEqual(own.external, true)
  await own.stop()
})

test('one table of sizes; widths below 768 px are touch phones', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(VIEWPORTS).map(([k, v]) => [k, `${v.width}x${v.height}`])),
    { smallPhone: '360x740', phone: '390x844', tablet: '768x1024', desktop: '1280x800', wide: '1440x900' })
  assert.equal(heightFor(390), 844)
  assert.equal(heightFor(412), 844)
  assert.equal(heightFor(1024), 1024)
  const phone = contextOptions({ width: 390, theme: 'dark', lang: 'de' })
  assert.deepEqual(phone, { viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'de', timezoneId: 'UTC', hasTouch: true, isMobile: true })
  const desk = contextOptions({ width: 1280, deviceScaleFactor: 2 })
  assert.equal(desk.hasTouch, false)
  assert.equal(desk.deviceScaleFactor, 2)
  assert.equal(contextOptions({ width: 1280, touch: true }).hasTouch, true)
})

test('newContext adds the hiding style only when asked', async () => {
  const made = []
  const browser = { newContext: async (o) => { const c = { o, scripts: [], addInitScript: async (fn, arg) => c.scripts.push(arg) }; made.push(c); return c } }
  await newContext(browser, { width: 390 })
  await newContext(browser, { width: 390, hide: true })
  await newContext(browser, { width: 390, hide: 'x{}' })
  assert.deepEqual(made.map((c) => c.scripts), [[], [HIDE_CSS], ['x{}']])
  assert.equal(made[0].o.viewport.width, 390)
  assert.ok(!('hide' in made[1].o))
})
