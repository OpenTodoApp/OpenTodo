// End-to-end check of an offline start (OpenSpec offline-first-sync, web-app) against
// a running server with a FRESH data directory: the built service worker takes
// control, the network goes away, a reload still opens the app from the precache
// with the tasks from IndexedDB, /api/* is never answered from a cache, a task added
// offline is queued, it reaches the server once the network is back, and with the
// server never answering the local copy still opens within seconds (#2296).
// See scripts/README.md.
import { untilOfflineReady } from './e2e-sw.mjs'
// Resolve Playwright locally (npm i / npx -p) or from a global install (npm i -g playwright).
import { launch, loadPlaywright, serverFromEnv } from './lib/harness.mjs'
const pw = await loadPlaywright()

// A fresh server of its own, or OPENTODO_URL (scripts/lib/harness.mjs).
const { base } = await serverFromEnv({ output: 'on-failure' })
const browser = await launch(pw)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
// Offline, the app's own requests fail on purpose; those are not errors of the page.
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::/.test(m.text())) errors.push('console: ' + m.text()) })

const step = (s) => console.log('·', s)
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const row = (title) => page.getByRole('button', { name: new RegExp('^' + esc(title)) })
const serverTitles = () => page.evaluate(async () => ((await (await fetch('/api/v1/tasks')).json()).tasks ?? []).map((t) => t.title))

step('owner setup')
await page.goto(base)
await page.getByText('Create the owner account').waitFor()
await page.getByLabel('Name').fill('Ada')
await page.getByLabel('Email').fill('ada@example.com')
await page.getByLabel(/Password/).fill('correct horse battery staple')
await page.getByRole('button', { name: 'Create owner account' }).click()
const setup = page.locator('[data-setup]')
await setup.locator('[data-setup-skip]').click()
await setup.waitFor({ state: 'detached' })

step('a task synced while online')
const quick = page.getByRole('combobox', { name: 'Add a task' })
await quick.fill('Online before the outage')
await quick.press('Enter')
await row('Online before the outage').waitFor()
for (let i = 0; i < 75 && !(await serverTitles()).includes('Online before the outage'); i++) await page.waitForTimeout(200)
if (!(await serverTitles()).includes('Online before the outage')) throw new Error('the online task did not reach the server')

step('the built service worker controls the page')
// The worker installs from the first load; the reload is made once it is active, so the
// reloaded page is controlled at once (issue 1746).
await untilOfflineReady(page)
await page.reload()
await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 })
const manifest = await page.evaluate(async () => {
  const r = await fetch('/manifest.webmanifest')
  return { status: r.status, type: r.headers.get('content-type') ?? '', body: await r.json() }
})
if (manifest.status !== 200 || !manifest.body.start_url || !manifest.body.icons?.length) throw new Error(`manifest: ${JSON.stringify(manifest)}`)

step('cold start with the network off')
await ctx.setOffline(true)
await page.reload()
await page.getByRole('combobox', { name: 'Add a task' }).waitFor({ timeout: 15000 })
await row('Online before the outage').waitFor({ timeout: 15000 })

step('/api/* is never served from a cache')
const api = await page.evaluate(async () => {
  try {
    const r = await fetch('/api/v1/tasks')
    return `answered ${r.status}`
  } catch {
    return 'network error'
  }
})
if (api !== 'network error') throw new Error(`an API request was answered offline (${api}): the service worker must not cache /api/*`)

step('a task added offline is queued')
await quick.fill('Added while offline')
await quick.press('Enter')
await row('Added while offline').waitFor()

step('back online: the queued task reaches the server')
await ctx.setOffline(false)
let titles = []
for (let i = 0; i < 100; i++) {
  titles = await serverTitles().catch(() => [])
  if (titles.includes('Added while offline')) break
  await page.waitForTimeout(200)
}
if (!titles.includes('Added while offline')) throw new Error(`the offline task did not sync: ${JSON.stringify(titles)}`)

step('cold start while the server never answers (#2296)')
// A weak connection: online, but /api/* hangs. The local copy opens well before the request's 30 s deadline.
const held = []
await ctx.route('**/api/**', (route) => { held.push(route) })
const started = Date.now()
await page.reload()
await row('Added while offline').waitFor({ timeout: 10000 })
console.log(`  the local copy opened after ${Date.now() - started} ms`)
await ctx.unroute('**/api/**')
for (const r of held) await r.abort().catch(() => undefined)

step('a cached task link can open the Android app before browser sign-in')
const android = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/145.0.0.0 Mobile Safari/537.36',
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
})
const tab = await android.newPage()
tab.on('pageerror', (e) => errors.push('android: ' + e.message))
await tab.goto(base)
await untilOfflineReady(tab)
await android.setOffline(true)
const task = base + '/task/offline'
const response = await tab.goto(task + '?complete=1&x=private')
if (!response.fromServiceWorker()) throw new Error('task navigation missed the cache')
const link = tab.getByRole('link', { name: 'Open in OpenTodo' })
const href = await link.getAttribute('href')
if (new URL(href).searchParams.get('url') !== task + '?complete') throw new Error('wrong offline task argument')
// A cached page may also be offering a new release. Both actions must fit on a phone.
await tab.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'opentodo-app', state: 'ready' } })))
const reload = tab.getByRole('button', { name: 'Reload to update' })
await reload.waitFor()
await reload.tap({ trial: true, timeout: 3000 })
await link.tap({ trial: true, timeout: 3000 })
await tab.getByRole('button', { name: 'Dismiss', exact: true }).click()
await link.waitFor({ state: 'detached' })
if (tab.url() !== task + '?complete=1&x=private') throw new Error('dismissing the banner navigated away')
await android.close()

await browser.close()
if (errors.length) { console.log('BROWSER ERRORS:\n' + errors.join('\n')); process.exit(1) }
console.log('E2E OFFLINE OK')
