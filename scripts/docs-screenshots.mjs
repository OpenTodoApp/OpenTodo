// Captures the screenshots of the user guide (docs/images/*.webp) from the seeded
// demo data, in light and dark (OpenSpec change `user-documentation`, task 2.2),
// and F-Droid's phone screenshots (fastlane/metadata/android/en-US/images/
// phoneScreenshots/<n>.png, one theme each).
//
//   make docs-screenshots            builds the app, then runs this script
//   node scripts/docs-screenshots.mjs [only,names]
//
// It starts two throwaway servers from bin/opentodo: a demo instance
// (OPENTODO_DEMO=true; one sandbox with the sample data, the banner hidden) for
// everyday screens, and a fresh ordinary instance for account, settings and
// sharing screens the demo switches off. Each shot is written as
// <name>-light.webp and <name>-dark.webp; shots marked `card` also get a small
// card-<name>-{light,dark}.webp for the docs landing page. WebP is encoded by
// Chromium itself (no image tools). Environment: CHROMIUM_PATH (optional),
// OPENTODO_BIN (default bin/opentodo).
const { chromium } = await import('playwright').catch(async () => {
  const { createRequire } = await import('node:module')
  const { execSync } = await import('node:child_process')
  return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')
})
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { writeIfChanged } from './same-image.mjs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startFakeLLM } from './fake-llm.mjs'
import { chooseProjectLayout, setListColumns } from './lib/harness.mjs'
import { allFeaturesOn } from './lib/features.mjs'

const OUT = 'docs/images'
let eisenhowerPath = null
let completedCalendarFixture = null
let repeatingCalendarFixture = null
let spansCalendarFixture = null
let timeBlocksFixture = null
let locationReminderFixture = null
let nearbyFixture = false
const BIN = process.env.OPENTODO_BIN ?? 'bin/opentodo'
// Every shot: in PARTS processes side by side, each with servers of its own. One after the other
// they take half an hour, and write more than a demo sandbox takes in an hour (demo_limit).
const PARTS = 4
if (!process.argv[2] && !process.env.PART) {
  const codes = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((done) => {
    spawn(process.execPath, [process.argv[1]], { env: { ...process.env, PART: String(i) }, stdio: 'inherit' }).on('exit', (code) => done(code ?? 1))
  })))
  process.exit(codes.some(Boolean) ? 1 : 0)
}
let only = process.argv[2] ? new Set(process.argv[2].split(',')) : null
const want = (name) => !only || only.has(name)
const DESKTOP = { width: 1200, height: 760 }
const PHONE = { width: 390, height: 780 }
const QUALITY = 0.72
// Shots of today's plan read the browser's clock at 08:00 UTC today, so a late run still shows
// the day ahead ("10:00 Get three quotes…") instead of an empty evening.
const MORNING = new Set(['today', 'copy-subtasks', 'today-agenda', 'sidebar-schedule', 'display-today', 'upcoming', 'week', 'day', 'plan',
  'mobile-today', 'mobile-menu', 'store-today', 'store-upcoming-dark', 'store-menu'])
const morning = () => new Date(`${new Date().toISOString().slice(0, 10)}T08:00:00Z`)
const PASSWORD = 'correct horse battery staple'
const STORE = 'fastlane/metadata/android/en-US/images/phoneScreenshots'
mkdirSync(OUT, { recursive: true }); mkdirSync(STORE, { recursive: true })

// ------------------------------------------------------------------ servers
const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) }) })
const servers = []
async function startServer(env) {
  const port = await freePort()
  const dir = mkdtempSync(join(tmpdir(), 'opentodo-docs-'))
  const base = `http://localhost:${port}`
  const proc = spawn(BIN, [], { env: { ...process.env, OPENTODO_ADDR: `127.0.0.1:${port}`, OPENTODO_DATA_DIR: dir, OPENTODO_BASE_URL: base, ...env }, stdio: 'ignore' })
  servers.push({ proc, dir })
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/healthz`)).ok) return base } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`server on ${base} did not start`)
}
function stopServers() {
  for (const s of servers) { s.proc.kill(); rmSync(s.dir, { recursive: true, force: true }) }
}
process.on('exit', stopServers)

const demoBase = await startServer({ OPENTODO_DEMO: 'true' })
const plainBase = only && [...only].every((n) => n.startsWith('assistant-')) ? null : await startServer({})
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})

// ------------------------------------------------------------------ encoder
const enc = await (await browser.newContext()).newPage()
// width > 0 makes a card thumbnail: a full desktop screen is cropped to the main
// column (right of the sidebar) at 16:10 so the text stays readable when small.
async function encode(png, width = 0) {
  const b64 = await enc.evaluate(async ([src, w, q]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode()
    let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight
    if (w && sw >= 1400) { sx = Math.round(sw * 0.215); sw = Math.round(sw * 0.62); sh = Math.min(sh, Math.round(sw * 10 / 16)) }
    const scale = w ? w / sw : 1
    const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale)
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
    return c.toDataURL('image/webp', q).split(',')[1]
  }, [png.toString('base64'), width, QUALITY])
  return Buffer.from(b64, 'base64')
}
let bytes = 0
// A shot that looks the same as the file already there is kept (scripts/same-image.mjs),
// so re-running the capture adds nothing to history unless a screen really changed.
let kept = 0
async function save(name, theme, png, card) {
  const buf = await encode(png)
  const wrote = await writeIfChanged(enc, `${OUT}/${name}-${theme}.webp`, buf); bytes += buf.length
  if (!wrote) kept++
  if (card) { const c = await encode(png, 640); if (!await writeIfChanged(enc, `${OUT}/card-${name}-${theme}.webp`, c)) kept++; bytes += c.length }
  console.log(`  ${name}-${theme}.webp ${(buf.length / 1024).toFixed(0)} KB${wrote ? '' : ' (unchanged)'}`)
}

// ------------------------------------------------------------------ helpers
// The demo's 9:30 reminder fires once a run passes that time of day; its card
// would sit over every later shot, so no capture depends on the hour it runs at.
const HIDE = `[data-testid="demo-banner"]{display:none!important} [role="alertdialog"][aria-label^="Reminder:"]{display:none!important} *,*::before,*::after{caret-color:transparent!important;transition:none!important;animation:none!important}`
async function context(theme, opts = {}) {
  const c = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 1.25, colorScheme: theme, timezoneId: 'UTC', locale: 'en-GB', ...opts })
  await c.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }) }, HIDE)
  // A click on a title edits it in place (inline-task-editing); the scenes open the panel.
  await c.addInitScript(() => { try { localStorage.setItem('opentodo.swipe-cue', '1') } catch { /* no storage */ } })
  return c
}
const settle = (p, ms = 600) => p.waitForTimeout(ms)
/** Clears the assistant's Memory through its card (assistant-memory shots). */
async function clearMemory(p) {
  await p.locator('[data-memory-clear]').click(); await p.getByRole('alertdialog').getByRole('button', { name: 'Clear all' }).click()
  await p.locator('[data-memory-text]').first().waitFor({ state: 'detached' })
}
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const row = (p, title) => p.getByRole('button', { name: new RegExp('^' + esc(title)) }).first()
const detail = (p) => p.locator('[data-detail-for]')
const sidebar = (p) => p.locator('aside').first()
async function go(p, base, path, ready) { await p.goto(base + path); if (ready) await ready(); await settle(p, 800) }
/**
 * How tasks open (user_prefs.task_open): a scene drawn for the task page sets 'page' first and puts the
 * default ('', the side panel) back after. A docked panel narrows the list, whose header then folds its
 * display options and Share into the project menu.
 */
async function taskOpen(p, base, value) {
  await p.goto(base + '/inbox')
  await p.evaluate(async (v) => {
    const ts = Date.now()
    await fetch('/api/v1/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device: 'docs', cursor: 0, ops: [{ id: `docs-task_open-${ts}`, entity: 'user_prefs', entityId: 'me', field: 'task_open', value: v, ts, device: 'docs' }] }) })
  }, value)
}
async function unfold(p, button) { if ((await button.getAttribute('aria-expanded')) === 'false') { await button.click(); await settle(p, 300) } }
async function openProject(p, name) {
  const link = sidebar(p).getByRole('button', { name: new RegExp('^' + esc(name) + '\\b') }).first()
  // The projects arrive with the first sync: wait for the tree before looking for a folded parent.
  await sidebar(p).getByRole('button', { name: /^(Expand|Collapse) / }).first().waitFor({ timeout: 15000 }).catch(() => {})
  // Again until it is pressed: on a slow machine the tree shows open at first and folds under the click.
  for (let i = 0; ; i++) {
    if (!(await link.isVisible())) for (const b of await sidebar(p).getByRole('button', { name: /^Expand / }).all()) await b.click({ timeout: 2000 }).catch(() => {})
    try { await link.click({ timeout: 3000 }); break } catch (err) { if (i === 9) throw err }
  }
  // A sub-project's heading is named "Project path" (project-ancestors-path), so match its text.
  await p.locator('h1').filter({ hasText: name }).waitFor(); await settle(p)
}
/** One subscribed calendar's events for today (UTC, the contexts' zone), as the events route answers. */
function agendaDay() {
  const day = new Date().toISOString().slice(0, 10)
  const next = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const ev = (id, summary, start, end, more = {}) => ({ id, subscriptionId: 'work', uid: id, summary, location: '', allDay: false, free: false, start: { date: day, time: start }, end: { date: day, time: end }, ...more })
  return {
    subscriptions: [{ id: 'work', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() }],
    events: [
      ev('birthday', 'Mia’s birthday', '', '', { allDay: true, free: true, start: { date: day }, end: { date: next } }),
      ev('standup', 'Standup', '09:00', '09:15'),
      ev('dentist', 'Dentist', '11:30', '12:15', { location: 'Via Roma 4' }),
      ev('review', 'Design review', '15:00', '16:00', { location: 'Room 4' }),
      ev('focus', 'Focus time', '16:30', '18:00', { free: true }),
    ],
  }
}
/** Today's menu item that shows or hides the agenda. */
async function toggleTodayEvents(p) {
  await p.locator('[data-page-header] button[aria-label="More actions"]').first().click()
  await p.locator('[data-today-events-toggle]').click(); await settle(p, 300)
}
// The notes of the Sheets' pictures (notes-sheets): a checklist, a quote, a table and plain text, some in the sample data's first projects.
const WALL_NOTES = [
  ['Packing list', '- [x] Passport\n- [x] Chargers\n- [ ] The blue jacket\n- [ ] Tickets for the tram'],
  ['Wi-Fi', 'home-5G, the password is on the router'],
  ['Kitchen planning call', 'The sink stays under the window, so two people can cook.\n\n## Decisions\n\n- Oak worktop, oiled\n- Fridge at the end\n\n## To ask\n\n- [ ] Delivery before the 9th?', 'Home renovation'],
  ['', '> Attention is the rarest and purest form of generosity.\n\nSimone Weil, in a letter.'],
  ['Sunday loaf', 'Eighty per cent water, a long cold night.\n\n| Flour | 500 g |\n| --- | --- |\n| Water | 400 g |\n| Salt | 10 g |\n| Starter | 100 g |'],
  ['Kitchen budget', '| Item | Cost |\n| --- | --- |\n| Cabinets | 5 600 € |\n| Tiles | 480 € |\n| Painting | 900 € |', 'Home renovation'],
  ['Books for the winter', '- The Living Mountain\n- Stoner\n- A Time of Gifts\n- The Summer Book'],
  ['Weekly review', '## What went well\n\nThree mornings without a meeting. The plan for Monday is **one thing**.', 'Work'],
]
async function addWallNotes(p) {
  const ids = await p.evaluate(async (notes) => {
    const post = async (body) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()).id
    const { projects } = await (await fetch('/api/v1/projects')).json()
    const ids = []
    for (const [title, description, project] of notes) ids.push(await post({ title, description, project_id: projects.find((x) => x.name === project)?.id ?? null }))
    return ids
  }, WALL_NOTES)
  await p.locator(`[data-note-key="note:${ids.at(-1)}"]`).waitFor()
  return ids
}
async function removeWallNotes(p) {
  for (const id of p.wallNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
}

async function openTask(p, title) { await row(p, title).press('Enter'); await detail(p).waitFor(); await settle(p, 500) }
/** Clip around one element, with padding, clamped to the viewport. */
async function clipOf(p, locator, pad = 12, extra = {}) {
  const b = await locator.boundingBox()
  const vp = p.viewportSize()
  const x = Math.max(0, b.x - pad), y = Math.max(0, b.y - pad)
  return { x, y, width: Math.min(vp.width - x, b.width + 2 * pad + (extra.width ?? 0)), height: Math.min(vp.height - y, b.height + 2 * pad + (extra.height ?? 0)) }
}
// Scroll the detail panel so the element is near its top.
async function scrollPanelTo(p, locator, offset = 16) {
  await locator.evaluate((el, off) => {
    let sc = el.parentElement
    while (sc && !(sc.scrollHeight > sc.clientHeight && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
    if (sc) sc.scrollTop += el.getBoundingClientRect().top - sc.getBoundingClientRect().top - off
  }, offset)
  await settle(p, 300)
}

// ------------------------------------------------------------------ demo sandbox
// One sandbox serves both themes (the demo allows five new sandboxes per hour).
async function demoState() {
  const c = await context('light'); const p = await c.newPage()
  await p.goto(demoBase)
  await p.getByRole('button', { name: /Try the demo/i }).click()
  await p.getByRole('combobox', { name: 'Add a task' }).waitFor({ timeout: 20000 })
  await settle(p, 1500)
  const state = await c.storageState(); await c.close(); return state
}

// ------------------------------------------------------------------ plain instance
async function plainSetup() {
  const c = await context('light'); const p = await c.newPage()
  await p.goto(plainBase)
  await p.getByText('Create the owner account').waitFor()
  const api = async (method, path, body, ctx = c) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  await p.getByLabel('Name').fill('Ada Lovelace'); await p.getByLabel('Email').fill('ada@example.com'); await p.getByLabel(/Password/).fill(PASSWORD)
  await p.getByRole('button', { name: 'Create owner account' }).click()
  await p.getByRole('combobox', { name: 'Add a task' }).waitFor()
  // The owner's one-time welcome note (welcome-note) is closed before the scenes.
  await p.locator('[data-welcome-close]').click({ timeout: 10000 }).catch(() => {})
  // A second account, a shared project and a pending invitation.
  const { link } = await api('POST', '/api/v1/invitations', { email: 'bob@example.com' })
  const bc = await browser.newContext()
  await api('POST', '/api/v1/auth/register', { email: 'bob@example.com', name: 'Bob Okafor', password: PASSWORD, invitation: link.split('/invite/')[1] }, bc)
  await allFeaturesOn(api)
  await allFeaturesOn((m, path, b) => api(m, path, b, bc))
  await api('POST', '/api/v1/invitations', { email: 'chen@example.com' })
  const home = await api('POST', '/api/v1/projects', { name: 'Home renovation', color: '#f59e0b' })
  await api('POST', `/api/v1/projects/${home.id}/members`, { email: 'bob@example.com', role: 'editor' })
  // Bob shares nothing with Ada yet, so the add is an invitation he accepts (member-add-consent).
  for (const inv of (await api('GET', '/api/v1/me/member-invitations', undefined, bc)).invitations) await api('POST', `/api/v1/me/member-invitations/${inv.id}/accept`, {}, bc)
  await bc.close()
  for (const title of ['Get three quotes for the kitchen', 'Pick paint colours', 'Order new taps']) await api('POST', '/api/v1/tasks', { title, project_id: home.id })
  // Archived projects for Settings → Projects (unarchive-projects).
  const trip = await api('POST', '/api/v1/projects', { name: 'Trip to Lisbon', color: '#0ea5e9' })
  for (const title of ['Book flights', 'Reserve the guesthouse']) {
    const t = await api('POST', '/api/v1/tasks', { title, project_id: trip.id })
    await api('PATCH', `/api/v1/tasks/${t.id}`, { completed_at: Date.now() - 40 * 86_400_000 })
  }
  await api('PATCH', `/api/v1/projects/${trip.id}`, { archived: true })
  const garden = await api('POST', '/api/v1/projects', { name: 'Garden', color: '#22c55e', parent_id: home.id })
  await api('POST', '/api/v1/tasks', { title: 'Plant the spring bulbs', project_id: garden.id })
  await api('PATCH', `/api/v1/projects/${garden.id}`, { archived: true })
  // A published task page with a guest's reply (task-pages).
  const fence = await api('POST', '/api/v1/tasks', { title: 'Paint the fence', description: 'Two coats of **white**. The paint is in the shed; brushes are on the shelf.', due: { date: '2026-10-25' } })
  for (const title of ['Buy primer', 'Sand the boards', 'First coat']) await api('POST', '/api/v1/tasks', { title, parent_id: fence.id })
  const page = await api('POST', `/api/v1/tasks/${fence.id}/page`, { rights: 'tick', label: 'paint-the-fence' })
  const secret = page.link.split('/t/')[1].split('/')[0]
  await api('POST', `/api/v1/pages/${secret}/replies`, { name: 'Marco', body: 'Bought the primer, starting tomorrow morning.' })
  // A published note page (note-public-links).
  const sitter = await api('POST', '/api/v1/notes', { title: 'Babysitter how-to', description: 'Bedtime is at **8**. The door code is on the fridge, next to the emergency numbers.\n\n## Evening\n\n- [x] Dinner at 6\n- [ ] Bath\n- [ ] Two stories, then lights out\n\nCall Anna if anything comes up.' })
  const notePage = await api('POST', `/api/v1/notes/${sitter.id}/page`, { label: 'babysitter' })
  // Automation rules (automation-rules): a label rule, a Sunday sweep and one turned off.
  const waiting = await api('POST', '/api/v1/labels', { name: 'waiting' })
  await api('POST', '/api/v1/rules', { name: 'Waiting for others', trigger: { kind: 'label.added', label_id: waiting.id }, actions: { priority: 3 } })
  await api('POST', '/api/v1/rules', { name: 'Sunday sweep', trigger: { kind: 'schedule', at: '18:00', weekdays: [7] }, condition: { due: 'overdue' }, actions: { due: 'tomorrow' } })
  await api('POST', '/api/v1/rules', { name: 'Due today means urgent', trigger: { kind: 'due.reached' }, actions: { priority: 1, notify: true }, enabled: false })
  await p.reload(); await settle(p, 1500)
  const state = await c.storageState(); await c.close(); return { state, home, pageLink: page.link, notePageLink: notePage.link }
}

// ------------------------------------------------------------------ habits
// The habits of the Habits scenes (habits-home), created on the plain instance
// for each of the two shots and trashed after its dark theme, so other plain scenes have none.
let habitIds = null
let habitShots = 0
// People (docs/people): three circles with rhythms, ten people around you, ties, and Marco's
// page with open tasks, his birthday, gift ideas and town. Made once; People is turned on for
// each People shot and off after its dark one, so the other plain scenes don't show it.
let peopleSeed = null
let peopleShots = 0
async function peopleScene(ctx, off = false) {
  const api = async (method, path, body) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  const ts = Date.now()
  let n = 0
  const op = (entity, entityId, field, value) => ({ id: `docs-people-${ts}-${n++}`, entity, entityId, field, value, ts, device: 'docs-people' })
  await api('POST', '/api/v1/sync', { device: 'docs-people', cursor: 0, ops: [op('user_prefs', 'me', 'people', off ? 'off' : 'on')] })
  if (off || peopleSeed) return peopleSeed
  const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10)
  const c = { family: `docs-family-${ts}`, close: `docs-close-${ts}`, old: `docs-old-${ts}` }
  await api('POST', '/api/v1/sync', { device: 'docs-people', cursor: 0, ops:
    [[c.family, 'Family', '#f97316', 7, 0], [c.close, 'Close friends', '#14b8a6', 14, 1], [c.old, 'Old friends', '#8b5cf6', 90, 2]]
      .flatMap(([id, name, color, every, position]) => [op('circle', id, 'name', name), op('circle', id, 'color', color), op('circle', id, 'every', every), op('circle', id, 'position', position), op('circle', id, 'created_at', ts)]) })
  const ids = {}
  for (const [name, circle, ago, more] of [
    ['Marco Rossi', c.close, 20, { nickname: 'Marco', lives_in: 'Lisbon', timezone: 'Europe/Lisbon', dates: [{ kind: 'birthday', label: '', date: `1988${day(9).slice(4)}` }], gifts: 'A good hand-drill for the new flat. Anything about the Alps.' }],
    ['Giulia Rossi', c.close, 6, { lives_in: 'Lisbon', timezone: 'Europe/Lisbon' }],
    ['Ana Lima', c.family, 2, { lives_in: 'Porto', timezone: 'Europe/Lisbon', dates: [{ kind: 'birthday', label: '', date: `1990${day(0).slice(4)}` }] }],
    ['Mum', c.family, 3, { lives_in: 'Bristol', timezone: 'Europe/London' }],
    ['Tom Berg', c.family, 1, { lives_in: 'Bristol', timezone: 'Europe/London' }],
    ['Yuki Tanaka', c.close, 30, { lives_in: 'Kyoto', timezone: 'Asia/Tokyo' }],
    ['Sam Okafor', c.close, 4, { lives_in: 'London', timezone: 'Europe/London' }],
    ['Lena Fischer', c.old, 140, { lives_in: 'Berlin', timezone: 'Europe/Berlin' }],
    ['Omar Haddad', c.old, 40, { lives_in: 'Berlin', timezone: 'Europe/Berlin' }],
    ['Priya Shah', c.old, 60, { lives_in: 'New York', timezone: 'America/New_York' }],
  ]) ids[name] = (await api('POST', '/api/v1/people', { name, circle_ids: [circle], heard_on: day(-ago), ...more })).id
  for (const [a, b, kind] of [['Marco Rossi', 'Giulia Rossi', 'partner'], ['Marco Rossi', 'Lena Fischer', 'introducer'], ['Ana Lima', 'Tom Berg', 'sibling'], ['Mum', 'Tom Berg', 'child'], ['Lena Fischer', 'Omar Haddad', 'colleague']]) {
    await api('PUT', `/api/v1/people/${ids[a]}/ties/${ids[b]}`, { kind })
  }
  const home = await api('POST', '/api/v1/projects', { name: 'Friends', color: '#14b8a6' })
  for (const [title, group] of [['Quote for the new boiler', 'waiting'], ['Return the ladder', 'waiting'], ['Ask about the summer house in August', 'talk'], ['Book the climbing weekend', 'about']]) {
    const t = await api('POST', '/api/v1/tasks', { title, project_id: home.id })
    await api('PUT', `/api/v1/people/${ids['Marco Rossi']}/tasks/${t.id}`, { group })
  }
  for (const [ago, how, what] of [[20, 'met', 'Lunch by the river. He starts the new job in March.'], [48, 'call', 'The boiler, and who could fix it'], [90, 'message']]) {
    await api('POST', `/api/v1/people/${ids['Marco Rossi']}/history`, { on: day(-ago), how, what })
  }
  peopleSeed = { marco: ids['Marco Rossi'] }
  return peopleSeed
}

async function habitsScene(ctx, remove = false) {
  const api = async (method, path, body) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  if (remove) { for (const id of habitIds ?? []) await api('DELETE', `/api/v1/tasks/${id}`); habitIds = null; return null }
  if (habitIds) return habitIds
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  const make = async (title, recurrence, fields, kept) => {
    const t = await api('POST', '/api/v1/tasks', { title, recurrence, due: { date: day(-kept.length - 1) }, ...fields })
    await api('PATCH', `/api/v1/tasks/${t.id}`, { habit: true })
    // Each kept day: the series stands on it, then its occurrence is completed there.
    for (const n of kept) {
      await api('PATCH', `/api/v1/tasks/${t.id}`, { due: { date: day(n) } })
      await api('POST', `/api/v1/tasks/${t.id}/occurrences/${day(n)}/complete`, {})
    }
    await api('PATCH', `/api/v1/tasks/${t.id}`, { due: { date: day(0) } })
    return t.id
  }
  habitIds = [
    await make('Run', 'every day', { day_part: 'morning' }, [-13, -12, -10, -9, -8, -6, -5, -4, -2, -1]),
    await make('Stretch', 'every day', { day_part: 'afternoon' }, [-6, -5, -4, -3, -1]),
    await make('Read', 'every day', { evening: true }, [-20, -19, -18, -17, -16, -15, -14, -13, -12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1]),
  ]
  return habitIds
}

// The habits of the Targets and amounts shot (habit-targets), trashed after it.
let targetIds = null
async function targetsScene(ctx, remove = false) {
  const api = async (method, path, body) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  if (remove) { for (const id of targetIds ?? []) await api('DELETE', `/api/v1/tasks/${id}`); targetIds = null; return }
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  const make = async (title, fields) => {
    const t = await api('POST', '/api/v1/tasks', { title, recurrence: 'every day', due: { date: day(-20) }, habit: true })
    await api('PATCH', `/api/v1/tasks/${t.id}`, fields)
    return t.id
  }
  const gym = await make('Gym', { habit_target: 3, habit_period: 'week', day_part: 'morning' })
  for (const n of [-18, -16, -15, -11, -9, -4, -2]) await api('POST', `/api/v1/habits/${gym}/log`, { state: 'done', date: day(n) })
  await api('PATCH', `/api/v1/tasks/${gym}`, { due: { date: day(0) } })
  const water = await make('Water', { habit_amount: 8, habit_unit: 'glasses' })
  await api('PATCH', `/api/v1/tasks/${water}`, { due: { date: day(-6) } })
  for (const [n, glasses] of [[-6, 8], [-5, 6], [-4, 8], [-3, 8], [-2, 5], [-1, 8], [0, 3]]) await api('POST', `/api/v1/habits/${water}/log`, { set_amount: glasses, date: day(n) })
  targetIds = [gym, water]
}

// ------------------------------------------------------------------ reusable list
// The Groceries list of the reusable-list scenes, created once on the plain instance
// (or deleted with `remove`): four aisle sections, open items, some with a quantity,
// and two ticked off.
let groceryId = null
let groceryShots = 0
let groceryMilk = null
async function groceries(ctx, remove = false) {
  const api = async (method, path, body) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  if (remove) { if (groceryId) await api('DELETE', `/api/v1/projects/${groceryId}`); groceryId = null; return null }
  if (groceryId) return groceryId
  const g = await api('POST', '/api/v1/projects', { name: 'Groceries', color: '#22c55e', icon: 'shopping-cart', reusable: true, aisles: true })
  const sec = {}
  for (const [aisle, name, icon] of [['produce', 'Produce', 'carrot'], ['bakery', 'Bakery', 'croissant'], ['dairy', 'Dairy and eggs', 'milk'], ['drinks', 'Drinks', 'cup-soda']]) {
    sec[aisle] = (await api('POST', '/api/v1/sections', { name, project_id: g.id, aisle, icon })).id
  }
  const items = [['Bananas', 'produce'], ['Cherry tomatoes 500 g', 'produce'], ['Sourdough loaf', 'bakery'], ['Greek yoghurt', 'dairy'], ['Eggs 12', 'dairy'], ['Sparkling water x6', 'drinks'], ['Milk 1 l', 'dairy', true], ['Butter', 'dairy', true]]
  for (const [title, aisle, done] of items) {
    const t = await api('POST', '/api/v1/tasks', { title, project_id: g.id, section_id: sec[aisle] })
    if (done) await api('PATCH', `/api/v1/tasks/${t.id}`, { completed_at: Date.now() - (title === 'Milk 1 l' ? 3_600_000 : 7_200_000) })
    if (title === 'Milk 1 l') groceryMilk = t.id
  }
  groceryId = g.id
  return g.id
}

// ------------------------------------------------------------------ service desk
// A desk with one form that has a look of its own (desk-form-look), made for the
// request-form shot and deleted after its second theme, with the owner switch back off,
// so the other plain scenes have no desk. The logo is drawn in the browser.
let deskForm = null
let deskShots = 0
async function deskScene(ctx, p, remove = false) {
  const api = async (method, path, body, raw) => {
    const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': raw ? 'image/png' : 'application/json' }, data: raw ?? (body === undefined ? undefined : JSON.stringify(body)) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  if (remove) {
    if (deskForm) await api('DELETE', `/api/v1/projects/${deskForm.project}`)
    await api('PUT', '/api/v1/settings/desks', { enabled: false })
    deskForm = null; return null
  }
  if (deskForm) return deskForm
  await api('PUT', '/api/v1/settings/desks', { enabled: true })
  const project = await api('POST', '/api/v1/projects', { name: 'Printer support', color: '#c2410c' })
  await api('PATCH', `/api/v1/projects/${project.id}`, { desk: true })
  const id = `form-${Date.now()}`
  const ts = Date.now()
  const op = (field, value, i) => ({ id: `${id}-${i}`, entity: 'form', entityId: id, field, value, ts: ts + i, device: 'docs-desk' })
  const fields = [
    { key: 'subject', target: 'title', label: 'Subject', required: true },
    { key: 'details', target: 'description', label: 'Details', help: 'What happened, and since when' },
  ]
  const accent = { input: '#c2410c', light: '#c2410c', dark: '#f2a272', on: '#ffffff' }
  const values = [['project_id', project.id], ['name', 'Printer support'], ['fields', fields], ['created_at', ts], ['brand', 'Studio Verdi'],
    ['intro', 'Write to us here for faults and requests. We answer within one working day, Monday to Friday.'], ['accent', accent]]
  await api('POST', '/api/v1/sync', { device: 'docs-desk', cursor: 0, ops: values.map(([f, v], i) => op(f, v, i)) })
  // The logo: a monogram drawn on a canvas, sent as a PNG.
  const png = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256
    const g = c.getContext('2d'); g.fillStyle = '#c2410c'; g.beginPath(); g.roundRect(0, 0, 256, 256, 64); g.fill()
    g.fillStyle = '#ffffff'; g.font = 'bold 110px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SV', 128, 136)
    const b = await new Promise((done) => c.toBlob(done, 'image/png'))
    return [...new Uint8Array(await b.arrayBuffer())]
  })
  await api('PUT', `/api/v1/forms/${id}/logo`, undefined, Buffer.from(png))
  // Publishing a link needs a recent sign-in (step-up); a long run's session is older.
  await api('POST', '/api/v1/auth/reauth', { password: PASSWORD })
  const link = await api('POST', `/api/v1/forms/${id}/link`, {})
  deskForm = { project: project.id, link: link.link }
  return deskForm
}

// ------------------------------------------------------------------ assistant instance
// The in-app assistant (in-app-assistant) on its own instance, so the other
// screenshots keep their header: the "compatible endpoint" is the scripted fake
// in scripts/fake-llm.mjs, so answers are deterministic and no provider is used.
let assistantBase = null
async function assistantSetup() {
  const llmPort = await freePort()
  const llm = await startFakeLLM(llmPort)
  servers.push({ proc: { kill: () => llm.close() }, dir: mkdtempSync(join(tmpdir(), 'opentodo-docs-llm-')) })
  assistantBase = await startServer({})
  const c = await context('light'); const p = await c.newPage()
  const api = async (method, path, body) => {
    const r = await c.request.fetch(assistantBase + path, { method, headers: { Origin: assistantBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
    if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
    const t = await r.text(); return t ? JSON.parse(t) : null
  }
  await api('POST', '/api/v1/auth/register', { email: 'ada@example.com', name: 'Ada Lovelace', password: PASSWORD })
  await allFeaturesOn(api)
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  const home = await api('POST', '/api/v1/projects', { name: 'Home renovation', color: '#f59e0b' })
  await api('POST', '/api/v1/tasks', { title: 'Water the plants', due: { date: day(-2) } })
  await api('POST', '/api/v1/tasks', { title: 'Renew passport', due: { date: day(-1) }, priority: 2 })
  await api('POST', '/api/v1/tasks', { title: 'Get three quotes for the kitchen', project_id: home.id, due: { date: day(-1) } })
  await api('POST', '/api/v1/tasks', { title: 'Plan the team offsite', due: { date: day(0) } })
  await api('PUT', '/api/v1/settings/assistant', { enabled: true, default_provider: 'compatible', allow_private_endpoint: true,
    providers: { compatible: { enabled: true, model: 'llama3.1', base_url: `http://127.0.0.1:${llmPort}/v1` } } })
  await api('PUT', '/api/v1/me/assistant', { consent: true, provider: 'compatible' })
  await p.goto(assistantBase + '/inbox'); await p.getByRole('combobox', { name: 'Add a task' }).waitFor(); await settle(p, 1000)
  const state = await c.storageState(); await c.close(); return state
}
async function ask(p, question, ready) {
  // The add line of the list, or the phone list, which has none (phone-ui-default).
  await go(p, assistantBase, '/inbox', () => p.locator('[role="combobox"][aria-label="Add a task"], [data-phone-list]').first().waitFor())
  await p.keyboard.press('Shift+I'); await p.locator('[data-assistant-panel]').waitFor(); await settle(p, 400)
  await p.locator('[data-assistant-composer]').fill(question); await p.keyboard.press('Enter')
  await ready(); await settle(p, 600)
}

// ------------------------------------------------------------------ shots
// Each shot runs once per theme on a fresh page. `clip` returns a clip rectangle
// (or nothing for the whole viewport).
const D = 'demo', P = 'plain', FRESH = 'fresh'
const shots = [
  { name: 'demo-signin', server: FRESH, base: () => demoBase, async run(p) {
    await p.goto(demoBase); const card = p.getByRole('button', { name: /Try the demo/i }); await card.waitFor(); await settle(p)
    return clipOf(p, p.locator('div[class*="rounded"]').filter({ has: card }).first(), 32)
  } },
  { name: 'setup-owner', server: 'setup', async run(p, { setupBase }) {
    await p.goto(setupBase); await p.getByText('Create the owner account').waitFor(); await settle(p)
    return clipOf(p, p.locator('div[class*="rounded"]').filter({ has: p.locator('form') }).first(), 32)
  } },
  { name: 'today', server: D, card: true, async run(p) { await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor()) } },
  // Today's agenda of calendar events (today-agenda): the demo has no calendar feeds, so the
  // events route is answered in the browser with one subscribed calendar's day.
  { name: 'today-agenda', server: D, async run(p) {
    await p.route('**/api/v1/calendar-feeds/events**', (r) => r.fulfill({ json: agendaDay() }))
    // The Day view fills the device's cache of calendars, as it would after subscribing.
    await go(p, demoBase, '/day', () => p.getByRole('button', { name: 'Day' }).first().waitFor())
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    if (!(await p.locator('[data-today-agenda]').count())) await toggleTodayEvents(p)
    await p.locator('[data-today-agenda]').waitFor(); await settle(p, 400)
  }, async after(p) { await toggleTodayEvents(p) } },
  // The day's schedule in the sidebar (sidebar-schedule): opened, with the calendar's day from today-agenda.
  { name: 'sidebar-schedule', server: D, async run(p) {
    await p.route('**/api/v1/calendar-feeds/events**', (r) => r.fulfill({ json: agendaDay() }))
    await go(p, demoBase, '/day', () => p.getByRole('button', { name: 'Day' }).first().waitFor())
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    if (!(await p.locator('[data-schedule-body]').count())) await p.locator('[data-sidebar-schedule] button[aria-expanded]').click()
    await p.locator('[data-schedule-body]').waitFor(); await p.mouse.move(900, 300); await settle(p, 400)
    // The sidebar alone: the demo's reminder card sits over the list.
    const s = await p.locator('[data-sidebar-schedule]').boundingBox()
    return { x: 0, y: 0, width: s.x + s.width, height: s.y + s.height + 64 }
  } },
  { name: 'quick-add', server: D, card: true, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    const qa = p.getByRole('combobox', { name: 'Add a task' }); await qa.click()
    await qa.pressSequentially('Call Sam about the tiles tomorrow at 4pm #Home @call p2 +15m', { delay: 5 }); await settle(p, 500)
    const main = p.locator('main'); const b = await main.boundingBox()
    const h1 = await p.getByRole('heading', { level: 1 }).boundingBox()
    return { x: b.x, y: h1.y - 16, width: b.width, height: 250 }
  } },
  // display-mode: Today full screen in large type, without the shell.
  { name: 'display-today', server: D, async run(p) { await go(p, demoBase, '/display/today', () => p.locator('[data-screen="display"] [data-display-row]').first().waitFor()) } },
  { name: 'triage', server: D, async run(p) { await go(p, demoBase, '/triage', () => p.locator('[data-triage-card]').waitFor()); await settle(p, 300) } },
  // Notes (notes-sheets): the Sheets with a few notes of every kind; removed after.
  { name: 'notes', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.wallNotes = await addWallNotes(p)
    await p.mouse.move(900, 940); await settle(p, 900)
  }, after: removeWallNotes },
  // Pinned notes (notes-home, notes-sheets): two of them pinned from their menus, first on the wall; removed after.
  { name: 'notes-home', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.wallNotes = await addWallNotes(p)
    for (const id of p.wallNotes.slice(0, 2)) {
      const sheet = p.locator(`[data-note-key="note:${id}"]`); await sheet.hover()
      await sheet.locator('[data-note-menu]').click(); await p.locator('[data-note-pin="pin"]').click()
      await p.locator(`[data-note-key="note:${id}"][data-pinned]`).waitFor()
    }
    await p.mouse.move(900, 940); await settle(p, 900)
  }, after: removeWallNotes },
  // Search tokens (notes-space): a kind chip, then `in:` typed with the project suggestions open.
  { name: 'note-tokens', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const field = p.locator('[data-note-search]'); await field.click()
    await field.pressSequentially('kind:task in:', { delay: 15 })
    await p.locator('[data-note-suggestions] [role="option"]').first().waitFor(); await p.mouse.move(900, 700); await settle(p, 500)
  } },
  // Sort (notes-sort): the header's menu open on Sort with Title checked, the list A to Z behind it.
  { name: 'notes-sort', server: D, async run(p) {
    await p.addInitScript(() => { try { localStorage.setItem('ot.notes.sort', '{"by":"title","reversed":false}') } catch { /* no storage */ } })
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.wallNotes = await addWallNotes(p)
    await p.locator('[data-page-header] button[aria-label="More actions"]').first().click()
    await p.locator('[data-notes-sort="title"]').waitFor(); await p.mouse.move(900, 700); await settle(p, 400)
  }, async after(p) {
    await p.keyboard.press('Escape'); await p.evaluate(() => localStorage.removeItem('ot.notes.sort'))
    await removeWallNotes(p)
  } },
  // The outline (note-outline, notes-sheets): a note with four headings, the names beside their marks; removed after.
  { name: 'note-outline', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const body = '# Flights\n\nTuesday at 9:40 from Terminal 2, window seats.\n\n## Outbound\n\nOne bag each.\n\n# Hotels\n\nTwo nights near the river, check-in after 15:00.\n\n# Days\n\nWalks, the tram, the market on Saturday.\n\n## Budget\n\nAbout 600 in all.'
    p.outlineNote = await p.evaluate(async (d) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Trip to Lisbon', description: d }) })).json()).id, body)
    const row = p.locator(`[data-note-key="note:${p.outlineNote}"]`); await row.waitFor(); await row.click()
    await p.locator('[data-note-form] .notes-editor').waitFor(); await settle(p, 600)
    // Beside the text the names come with the pointer; a narrow page keeps the menu button.
    const marks = p.locator('[data-note-form] .note-outline__list'); await p.locator('[data-note-form] :is(.note-outline__list, [data-outline-open])').first().waitFor()
    if (await marks.count()) await marks.hover()
    else { await p.locator('[data-note-form] [data-outline-open]').click(); await p.mouse.move(600, 700) }
    await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
    await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.outlineNote).catch(() => {})
  } },
  // The Markdown source (note-markdown-source): a task note of the sample data with a heading and a checklist, in its source.
  { name: 'note-markdown-source', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const body = '## Hallway\n\n- [ ] Pick the paint colour\n- [x] Book the painter\n\n> Measure twice, paint once.\n\nAsk **Bob** about Saturday.'
    p.sourceNote = await p.evaluate(async (d) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Paint the hall', description: d }) })).json()).id, body)
    const row = p.locator(`[data-note-key="note:${p.sourceNote}"]`); await row.waitFor(); await row.click()
    await p.locator('[data-note-form] .notes-editor').waitFor(); await settle(p, 600)
    await p.locator('[data-note-form] .notes-editor').click(); await p.keyboard.press('Control+Shift+M')
    await p.locator('textarea[data-notes-source]').waitFor(); await p.mouse.move(700, 300); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Control+Shift+M'); await p.keyboard.press('Escape')
    await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.sourceNote).catch(() => {})
  } },
  // A code block's Copy button (copy-code-block): a project note whose text holds a code
  // block, as a viewer reads it (the rendered Markdown, not the editor), the pointer on the block.
  { name: 'copy-code-block', server: D, async run(p) {
    const note = '## Deploy\n\nRun it from the repository root, then open **localhost:8080**:\n\n```bash\nmake dev\n```'
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await p.evaluate(async (d) => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: d }) }) }, note)
    await p.reload()
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await openProject(p, 'Home renovation')
    await p.locator('[data-project-note] [data-code-copy]').first().waitFor()
    await settle(p, 600)
    await p.locator('[data-project-note] [data-code-block]').first().hover(); await settle(p, 400)
  }, async after(p) {
    await p.evaluate(async () => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: '' }) }) }).catch(() => {})
  } },
  // Formulas and diagrams (note-math-diagrams): a project note with a formula and a
  // diagram, as a reader sees it (the rendered Markdown draws them in place of the source).
  { name: 'formulas-diagrams', server: D, async run(p) {
    const note = '## Budget\n\n```math\n\\text{total} = 4 \\times 1250 + 600\n```\n\n## Order of work\n\n```mermaid\nflowchart LR\n  A[Measure] --> B[Order] --> C[Fit] --> D[Paint]\n```'
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await p.evaluate(async (d) => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: d }) }) }, note)
    await p.reload()
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await openProject(p, 'Home renovation')
    await p.locator('[data-project-note] [data-drawing="diagram"] svg').first().waitFor()
    await p.locator('[data-project-note] [data-drawing="math"] .katex').first().waitFor()
    await settle(p, 600)
  }, async after(p) {
    await p.evaluate(async () => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: '' }) }) }).catch(() => {})
  } },
  // Callouts (note-callouts): a project note with two callouts, as a reader sees it.
  { name: 'callouts', server: D, async run(p) {
    const note = 'Before the kitchen is fitted:\n\n> [!WARNING]\n> The fitters come on Tuesday. Clear the counters the night before.\n\n> [!TIP]\n> Measure the alcove twice: walls are never square.'
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await p.evaluate(async (d) => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: d }) }) }, note)
    await p.reload()
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await openProject(p, 'Home renovation')
    await p.locator('[data-project-note] [data-callout="tip"]').first().waitFor()
    await settle(p, 600)
  }, async after(p) {
    await p.evaluate(async () => { const j = await (await fetch('/api/v1/projects')).json(); const home = j.projects.find((x) => x.name === 'Home renovation'); await fetch(`/api/v1/projects/${home.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: '' }) }) }).catch(() => {})
  } },
  // A note shown in place (note-embeds): a weekly review showing the Budget section of a kitchen note; removed after.
  { name: 'note-embeds', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const add = (title, description) => p.evaluate(async ([t, d]) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: t, description: d }) })).json()).id, [title, description])
    const kitchen = await add('Kitchen plan', '## Budget\n\nCabinets 4 × 1250, worktop 600, fitting 900.\n\n## Order of work\n\n1. Measure\n2. Order\n3. Fit')
    const review = await add('Weekly review', `Where the kitchen stands:\n\n![Kitchen plan#Budget](?note=${kitchen})\n\nNext week: book the fitters.`)
    p.embedNotes = [kitchen, review]
    const row = p.locator(`[data-note-key="note:${review}"] [data-note-open]`); await row.waitFor(); await row.click()
    await p.locator('[data-note-embed] [data-embed-section]').first().waitFor()
    await settle(p, 600)
  }, async after(p) {
    for (const id of p.embedNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // A note's versions (note-versions): a note written through the API, then edited in the app, its versions open; removed after.
  { name: 'note-versions', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const id = await p.evaluate(async () => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Kitchen budget', description: 'Cabinets 4 × 1 100 €\nWorktop 600 €\nPainting 900 €' }) })).json()).id)
    p.versionNote = id
    const row = p.locator(`[data-note-key="note:${id}"] [data-note-open]`); await row.waitFor(); await row.click()
    const editor = p.locator('.notes-editor[contenteditable="true"]').last(); await editor.waitFor(); await editor.click()
    await p.keyboard.press('Control+End'); await p.keyboard.press('Enter'); await p.keyboard.type('Ask for the second quote')
    await p.locator('[data-note-title-field]').first().click()
    await settle(p, 2500)
    await p.locator('[data-note-details-open]').click()
    await p.locator('[data-details-tabs] [data-segment="versions"]').click(); await p.locator('[data-details-version]').first().click()
    await p.locator('[data-version]').nth(1).click()
    await p.locator('[data-version-diff] ins').first().waitFor()
    await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
    if (p.versionNote) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.versionNote).catch(() => {})
  } },
  // The journal (note-journal): Daily notes switched on, three days written, the journal beside the list; all undone after.
  { name: 'journal', server: D, async run(p) {
    await go(p, demoBase, '/settings/features/notes', () => p.getByRole('switch', { name: /daily notes/i }).first().waitFor())
    const sw = p.getByRole('switch', { name: /daily notes/i }).first()
    p.journalWasOn = (await sw.getAttribute('aria-checked')) === 'true'
    if (!p.journalWasOn) { await sw.click(); await settle(p, 800) }
    const texts = [[0, '## Plan\n- Finish the kitchen budget\n- Call the fitters'], [1, 'Slept badly. **Long walk** in the evening.\n\n> [!TIP]\n> Try the new café on Via Roma'], [3, 'Ran 5 km. Read two chapters.']]
    p.journalNotes = await p.evaluate(async (list) => {
      const ids = []
      for (const [back, text] of list) {
        const d = new Date(); d.setDate(d.getDate() - back)
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const { id } = await (await fetch(`/api/v1/daily-notes/${day}`, { method: 'PUT' })).json()
        await fetch(`/api/v1/notes/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: text }) })
        ids.push(id)
      }
      return ids
    }, texts)
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    await settle(p, 1500)
    await go(p, demoBase, '/notes/journal', () => p.locator('[data-journal-day]').nth(2).waitFor())
    await settle(p, 500)
  }, async after(p) {
    for (const id of p.journalNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
    if (p.journalWasOn === false) {
      await go(p, demoBase, '/settings/features/notes', () => p.getByRole('switch', { name: /daily notes/i }).first().waitFor())
      await p.getByRole('switch', { name: /daily notes/i }).first().click(); await settle(p, 500)
    }
  } },
  // The note page (notes-sheets): a note with headings, a callout and a link; removed after.
  { name: 'note-insert-and-details', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.studioNotes = await p.evaluate(async () => {
      const post = async (title, description) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description }) })).json()).id
      const budget = await post('Budget 2027', 'Kitchen 5 600 €, painting 900 €.')
      const call = await post('Kitchen planning call', `> [!NOTE]\n> The fitters come on Tuesday at 8:00.\n\n## Agenda\n\n- [ ] Pick the worktop\n- [ ] Measure the window wall\n\n## Budget\n\n\`\`\`math\n\\text{total} = 4 \\times 1250 + 600\n\`\`\`\n\n## Next steps\n\nSee [Budget 2027](?note=${budget}).`)
      return [budget, call]
    })
    await go(p, demoBase, '/notes', () => p.locator(`[data-note-key="note:${p.studioNotes[1]}"]`).waitFor())
    await settle(p, 1500)
    await p.locator(`[data-note-key="note:${p.studioNotes[1]}"] [data-note-open]`).click()
    await p.locator('[data-notes-insert]').waitFor()
    await settle(p, 800)
  }, async after(p) {
    for (const id of p.studioNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // Several notes at once (notes-bulk-actions): three new notes ticked, the Actions menu open; removed after.
  { name: 'notes-bulk', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const add = (title, description) => p.evaluate(async ([t, d]) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: t, description: d }) })).json()).id, [title, description])
    p.bulkNotes = [await add('Agenda 3 Nov', 'Budget, rota'), await add('Agenda 4 Nov', 'Hiring'), await add('Agenda 5 Nov', 'Launch plan')]
    const first = p.locator(`[data-note-key="note:${p.bulkNotes[2]}"] [data-note-open]`); await first.waitFor(); await first.focus()
    await p.keyboard.press('x'); await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Shift+ArrowDown')
    await p.locator('[data-selection-bar]').waitFor(); await p.keyboard.press('.')
    await p.locator('[role="menu"]').waitFor(); await p.mouse.move(900, 100); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
    for (const id of p.bulkNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // Resurface (notes-resurface): a note written "yesterday" (the page's clock a day ahead) comes back first; removed after.
  { name: 'notes-resurface', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.resurfaceNote = await p.evaluate(async () => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Kitchen ideas', description: 'Open shelves instead of top cupboards, so the window gets the whole wall.\n\n- Oak for the shelves, to match the table\n- Ask the fitters about a socket under the window\n- Paint sample: warm white' }) })).json()).id)
    await p.clock.install({ time: Date.now() + 86_400_000 })
    await go(p, demoBase, '/notes/resurface', () => p.locator(`[data-resurface-card]`).first().waitFor())
    await p.mouse.move(900, 700)
  }, async after(p) {
    if (p.resurfaceNote) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.resurfaceNote).catch(() => {})
  } },
  // The Stream (notes-stream): three short notes written from the composer's API path, the page in Stream mode; removed after.
  { name: 'notes-stream', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const add = (description) => p.evaluate(async (d) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: d }) })).json()).id, description)
    p.streamNotes = [
      await add('Ask the fitters about a socket under the kitchen window.'),
      await add('Book club picks for spring:\n\n- The Overstory\n- Piranesi\n- A Gentleman in Moscow'),
      await add('Idea: one evening a week without screens. Try Thursdays first.'),
    ]
    await go(p, demoBase, '/notes?view=stream', () => p.locator('[data-stream-composer]').waitFor())
    await p.locator('[data-stream-composer-field]').blur().catch(() => {})
    await p.mouse.move(10, 700); await settle(p, 400)
  }, async after(p) {
    await p.evaluate(() => localStorage.removeItem('opentodo.notes.view'))
    for (const id of p.streamNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // Voice notes (voice-notes): a note holding a generated six-second recording and its words, open; removed after.
  // The demo refuses files, so this one runs on the plain server.
  { name: 'voice-notes', server: P, async run(p) {
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.voiceNote = await p.evaluate(async () => {
      // A tone that rises and falls like speech, as 16-bit mono WAV at 8 kHz.
      const rate = 8000, n = rate * 6, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf)
      const text = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
      text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
      v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 2, true)
      for (let i = 0; i < n; i++) { const t = i / rate; const env = Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 7.1)) ** 0.7; v.setInt16(44 + i * 2, Math.sin(t * 2 * Math.PI * 220) * env * 26000, true) }
      const id = (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Ask the tiler about grout' }) })).json()).id
      const form = new FormData(); form.append('file', new File([buf], 'Voice note.wav', { type: 'audio/wav' }))
      const file = await (await fetch(`/api/v1/notes/${id}/attachments`, { method: 'POST', body: form })).json()
      const description = `![Voice note](attachment:${file.id})\n\nAsk the tiler about grout. Matte, not glossy, and a shade darker than the tiles.\n\nThen call the plumber about moving the sink before Thursday.`
      await fetch(`/api/v1/notes/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description }) })
      return id
    })
    // A fresh page sends /notes/<id> back to the list until the note has synced: open it from the list.
    await go(p, plainBase, '/notes', () => p.getByText('Ask the tiler about grout').first().waitFor())
    await p.locator('[data-note-key]', { hasText: 'Ask the tiler about grout' }).first().click(); await p.locator('[data-voice-wave]').first().waitFor()
    await p.mouse.move(10, 700); await settle(p, 800)
  }, async after(p) {
    await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.voiceNote).catch(() => {})
  } },
  // Make a project (note-to-plan): a note with two headings and lists, turned into a project; both removed after.
  { name: 'note-to-plan', server: P, async run(p) {
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.planNote = await p.evaluate(async () => {
      const description = 'Small changes, done by March.\n\n## Before the plumber\n\n- Choose the new taps\n- [x] Measure the mirror wall\n- Order grout, matte grey\n\n## Painting\n\n- Pick a colour for the ceiling\n- Buy mould-resistant paint'
      return (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Bathroom refresh', description }) })).json()).id
    })
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key]').first().waitFor())
    await go(p, plainBase, `/notes/${p.planNote}`, () => p.getByText('Choose the new taps').first().waitFor())
    await p.getByText('Choose the new taps').first().click(); await p.locator('.ProseMirror').first().waitFor()
    await p.keyboard.press('Control+End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('/project', { delay: 20 })
    await p.getByRole('option', { name: 'Make a project' }).click()
    await p.locator('.task-line').nth(4).waitFor()
    await p.locator('.ProseMirror').first().blur(); await p.mouse.move(10, 700); await settle(p, 1500)
  }, async after(p) {
    await p.evaluate(async (nid) => {
      const project = (await (await fetch('/api/v1/projects')).json()).projects.find((x) => x.name === 'Bathroom refresh')
      if (project) await fetch(`/api/v1/projects/${project.id}`, { method: 'DELETE' })
      await fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' })
    }, p.planNote).catch(() => {})
  } },
  // Scan to note (scan-to-note): a receipt photo goes into the note with its text; the browser's text detector is stubbed with the receipt's lines.
  { name: 'scan-to-note', server: P, async run(p) {
    await p.addInitScript(() => {
      globalThis.TextDetector = class { async detect() { return ['Corner Hardware', '2 brushes 11.80', 'Masking tape 3.40', 'Total 15.20'].map((rawValue, i) => ({ rawValue, boundingBox: { top: i * 40, left: 0 } })) } }
    })
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.scanNote = await p.evaluate(async () => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Painting receipts', description: 'For the bathroom budget.' }) })).json()).id)
    const png = Buffer.from((await p.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 480; c.height = 300
      const g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 480, 300); g.fillStyle = '#222'; g.font = '24px monospace'
      ;['Corner Hardware', '2 brushes      11.80', 'Masking tape    3.40', 'Total          15.20'].forEach((l, i) => g.fillText(l, 40, 70 + i * 55))
      return c.toDataURL('image/png')
    })).split(',')[1], 'base64')
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key]').first().waitFor())
    await go(p, plainBase, `/notes/${p.scanNote}`, () => p.getByText('For the bathroom budget.').first().waitFor())
    await p.getByText('For the bathroom budget.').first().click(); await p.locator('.ProseMirror').first().waitFor()
    await p.keyboard.press('Control+End'); await p.keyboard.press('Enter'); await p.keyboard.type('/scan', { delay: 20 })
    const chooser = p.waitForEvent('filechooser')
    await p.getByRole('option', { name: 'Scan text' }).click()
    await (await chooser).setFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: png })
    await p.getByText('Total 15.20').first().waitFor()
    await p.locator('.ProseMirror img').first().waitFor()
    await p.locator('.ProseMirror').first().blur(); await p.mouse.move(10, 700); await settle(p, 2000)
  }, async after(p) {
    await p.evaluate(async (nid) => { await fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }) }, p.scanNote).catch(() => {})
  } },
  // Writing together (notes-presence): Bob has a note of the shared project open with his caret in it, Ada opens it too; removed after.
  { name: 'write-together', server: P, async run(p) {
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    p.sharedNote = await p.evaluate(async () => {
      const home = (await (await fetch('/api/v1/projects')).json()).projects.find((x) => x.name === 'Home renovation')
      const description = 'We meet the fitters on Thursday at nine.\n\n## Before then\n\n- Measure the wall by the window\n- Choose the counter top: oak or stone\n- Ask about taking the old kitchen away\n\nBudget stays under the quote we agreed in May.'
      return (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Kitchen plan', project_id: home.id, description }) })).json()).id
    })
    const bc = await browser.newContext({ viewport: DESKTOP, timezoneId: 'UTC', locale: 'en-GB' }); p.bobContext = bc
    const login = await bc.request.post(plainBase + '/api/v1/auth/login', { headers: { Origin: plainBase }, data: { email: 'bob@example.com', password: PASSWORD } })
    if (!login.ok()) throw new Error(`Bob's sign-in: ${login.status()}`)
    const bp = await bc.newPage()
    await bp.goto(plainBase + '/notes'); await bp.locator('[data-note-key]').first().waitFor(); await settle(bp, 1500)
    await bp.goto(`${plainBase}/notes/${p.sharedNote}`); await bp.getByText('oak or stone').first().click()
    await bp.locator('.ProseMirror').first().getByText('oak or stone').click(); await bp.keyboard.press('End')
    await go(p, plainBase, '/notes', () => p.locator('[data-note-key]').first().waitFor())
    await go(p, plainBase, `/notes/${p.sharedNote}`, () => p.getByText('Measure the wall').first().waitFor())
    await p.getByText('Measure the wall').first().click(); await p.locator('.ProseMirror').first().waitFor()
    await bp.keyboard.press('ArrowLeft'); await bp.keyboard.press('ArrowRight')
    await p.locator('.remote-caret').waitFor(); await p.locator('[data-note-presence]').waitFor()
    await p.mouse.move(10, 700); await settle(p, 800)
  }, async after(p) {
    await p.bobContext?.close()
    await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), p.sharedNote).catch(() => {})
  } },
  // Note links (note-links): a new note, `[[` typed and the picker open on a task of the sample data; the note is removed after.
  { name: 'note-links', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    // Exact: the sidebar's brand line ("OpenTodo 1.12.0, new notes") also holds the words.
    await p.getByRole('button', { name: 'New note', exact: true }).first().click(); await settle(p, 800)
    const title = p.locator('[data-note-title-field]')
    await title.waitFor(); await title.fill('Kitchen meeting'); await title.press('Enter')
    const editor = p.locator('[data-note-form] .notes-editor[contenteditable="true"]'); await editor.waitFor(); await editor.click()
    await p.keyboard.type('Agenda for Thursday. Next: [[quotes', { delay: 15 })
    await p.locator('[data-suggest="link"] [role="option"]').first().waitFor(); await p.mouse.move(600, 700); await settle(p, 500)
  }, async after(p) {
    const id = new URL(p.url()).pathname.split('/').pop()
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
    await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // Connections (notes-graph): a note linked with three others, one of them linked onward, its graph open; the notes are removed after.
  { name: 'note-connections', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    const add = (title, description) => p.evaluate(async ([t, d]) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: t, description: d }) })).json()).id, [title, description])
    const times = await add('Ferry times', 'Every 20 minutes from Cais do Sodré')
    const food = await add('Places to eat', 'Cafés near the river')
    const trip = await add('Trip to Lisbon', `Ferry: [Ferry times](?note=${times}). Food: [Places to eat](?note=${food}).`)
    const packing = await add('Packing list', `For the [Trip to Lisbon](?note=${trip}): light jacket, sandals.`)
    const tram = await add('Tram 28', `Starts near [Places to eat](?note=${food}).`)
    p.connections = [times, food, trip, packing, tram]
    // Open the note from its row once it has synced, then the graph button of its Linked references (Packing list links to it).
    const row = p.locator(`[data-note-key="note:${trip}"]`); await row.waitFor(); await row.click()
    await p.locator('[data-connections-open]').waitFor(); await settle(p, 300)
    await p.locator('[data-connections-open]').click()
    await p.locator('[data-connections-graph]').waitFor(); await p.mouse.move(10, 700); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape')
    for (const id of p.connections ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // The graph of all notes (notes-graph-page): a dozen linked notes in the Notes page's Graph mode; removed after.
  { name: 'notes-graph', server: D, async run(p) {
    await go(p, demoBase, '/notes', () => p.locator('[data-note-key], [data-empty-state]').first().waitFor())
    // Each cluster in a project of the sample data, so the graph shows its colours.
    const projects = await p.evaluate(async () => ((await (await fetch('/api/v1/projects')).json()).projects ?? []).map((x) => x.id))
    let cluster = 0
    const add = (title, description) => p.evaluate(async ([t, d, pid]) => (await (await fetch('/api/v1/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: t, description: d, project_id: pid }) })).json()).id, [title, description, projects[cluster] ?? null])
    const link = (title, id) => `[${title}](?note=${id})`
    const index = await add('Index', '')
    const made = { Index: index }
    const groups = [['Trip to Lisbon', 'Packing list', 'Ferry times', 'Places to eat', 'Tram 28'], ['Reading list', 'Deep Work', 'Quotes', 'Book club'], ['Garden', 'Tomatoes', 'Compost', 'Seed swap']]
    for (const g of groups) {
      cluster++
      let prev = null
      for (const title of g) {
        const parts = [prev && link(prev, made[prev]), g[0] !== title && link(g[0], made[g[0]])].filter(Boolean)
        made[title] = await add(title, parts.length ? `See ${parts.join(' and ')}.` : '')
        prev = title
      }
    }
    made['Weekly review'] = await add('Weekly review', `${link('Index', index)}, ${link('Reading list', made['Reading list'])}, ${link('Garden', made.Garden)} and ${link('Trip to Lisbon', made['Trip to Lisbon'])}.`)
    p.graphNotes = Object.values(made)
    await go(p, demoBase, '/notes?view=graph', () => p.locator('[data-notes-graph][data-ready]').waitFor())
    // The demo's reminder toast would cover the graph.
    await p.addStyleTag({ content: '[aria-label^="Reminder:"] { display: none !important }' })
    await p.mouse.move(10, 700); await settle(p, 600)
  }, async after(p) {
    await p.evaluate(() => localStorage.removeItem('opentodo.notes.view'))
    for (const id of p.graphNotes ?? []) await p.evaluate((nid) => fetch(`/api/v1/notes/${nid}`, { method: 'DELETE' }), id).catch(() => {})
  } },
  // Focus (focus-mode 7.2): a task of the sample data, its session started a moment ago.
  { name: 'focus', server: D, async run(p) {
    await go(p, demoBase, '/focus', () => p.locator('[data-focus-timer], [data-empty-state="focus"]').first().waitFor())
    if (await p.locator('[data-empty-state="focus"]').count()) {
      await p.getByRole('button', { name: 'Choose a task' }).click()
      await p.getByRole('option').first().click()
      await p.locator('[data-focus-timer]').waitFor()
    }
    await p.locator('[data-focus-toggle]').click(); await p.mouse.move(0, 0); await settle(p, 1200)
  }, async after(p) {
    // The session leaves no time entry behind (Statistics would show a 0m entry): stop it and delete it.
    await p.locator('[data-focus-toggle]').click().catch(() => {}); await settle(p, 1500)
    await p.evaluate(async () => {
      const json = (r) => (r.ok ? r.json() : {})
      await fetch('/api/v1/time-entries/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {})
      const { entries = [] } = await fetch('/api/v1/time-entries').then(json)
      for (const e of entries) if (e.startedAt > Date.now() - 10 * 60_000) await fetch(`/api/v1/time-entries/${e.id}`, { method: 'DELETE' })
    })
  } },
  // stats-and-review: the weekly review on its first unfinished step, and Statistics.
  { name: 'review', server: D, async run(p) { await go(p, demoBase, '/review', () => p.locator('#review-step-title').waitFor()); await settle(p, 300) } },
  // Anytime's next actions (fewer-destinations D1), the image of the Do guide.
  { name: 'next', server: D, async run(p) { await go(p, demoBase, '/anytime/first', () => p.locator('[data-group]').first().waitFor()); await settle(p, 300) } },
  // close-the-day-redesign: the What moves step with its decisions.
  { name: 'close-day', server: D, async run(p) {
    await go(p, demoBase, '/review/close', () => p.locator('#close-step-title').waitFor())
    await p.keyboard.press(']'); await p.locator('[data-close-step="moves"]').waitFor(); await settle(p, 300)
  } },
  { name: 'review-walk', server: D, async run(p) { await go(p, demoBase, '/review/projects', () => p.locator('[data-walk-card]').waitFor()); await settle(p, 300) } },
  // Statistics with 45 minutes tracked on the kitchen quotes earlier today, deleted after the shot.
  { name: 'stats', server: D, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    p.statsEntry = await p.evaluate(async () => {
      const { tasks = [] } = await fetch('/api/v1/tasks').then((r) => r.json())
      const task = tasks.find((t) => t.title === 'Get three quotes for the kitchen')
      const end = Math.floor((Date.now() - 2 * 3_600_000) / 900_000) * 900_000
      const r = await fetch('/api/v1/time-entries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId: task.id, startedAt: end - 45 * 60_000, endedAt: end }) })
      return (await r.json()).id
    })
    await go(p, demoBase, '/stats', () => p.locator('[data-period-chooser]').waitFor()); await settle(p, 600)
  }, async after(p) { if (p.statsEntry) await p.evaluate((id) => fetch(`/api/v1/time-entries/${id}`, { method: 'DELETE' }), p.statsEntry) } },
  { name: 'upcoming', server: D, card: true, async run(p) { await go(p, demoBase, '/upcoming', () => p.getByRole('heading', { name: 'Tomorrow' }).first().waitFor()) } },
  { name: 'project-list', server: D, card: true, async run(p) { await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation') } },
  { name: 'task-detail', server: D, async run(p) { await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Get three quotes for the kitchen') } },
  { name: 'board', server: D, card: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Q4 launch')
    await chooseProjectLayout(p, 'Board')
    await p.mouse.move(0, 0); await p.locator('body').evaluate(() => (document.activeElement)?.blur()); await settle(p, 800)
  }, async after(p) { await chooseProjectLayout(p, 'List').catch(() => {}) } },
  // Board polish (board-polish): the Q4 launch board with Review folded and the notes preview on; both are put back.
  { name: 'board-fold-notes', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Q4 launch')
    await chooseProjectLayout(p, 'Board'); await p.locator('[data-board]').waitFor()
    await p.getByRole('button', { name: 'Project menu' }).click(); await p.locator('[data-menu-label="Show notes on cards"]').click()
    await p.getByRole('button', { name: 'Section menu for Review' }).click(); await p.locator('[data-menu-label="Fold column"]').click()
    await p.locator('[data-column-strip]').first().waitFor(); await p.mouse.move(700, 40)
    await p.locator('body').evaluate(() => (document.activeElement)?.blur()); await settle(p, 800)
  }, async after(p) {
    await p.locator('[data-column-strip]').first().click().catch(() => {})
    await p.getByRole('button', { name: 'Project menu' }).click().catch(() => {}); await p.locator('[data-menu-label="Show notes on cards"]').click().catch(() => {})
    await chooseProjectLayout(p, 'List').catch(() => {})
  } },
  // Custom fields (custom-fields): the Side project's list in the columns layout.
  { name: 'custom-fields', server: D, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Side project')
    await setListColumns(p, true); await p.getByRole('table', { name: 'Tasks and fields' }).waitFor(); await p.mouse.move(700, 700); await settle(p, 800)
  }, async after(p) { await setListColumns(p, false).catch(() => {}) } },
  // Billable tasks (billable-tasks): Billing on with three snippets, then a task made billable with its
  // billing text and a suggestion open under it. Billing and the snippets sync, so the scene puts them back.
  { name: 'billing', server: D, async run(p) {
    const billing = p.locator('[data-billing-switch] [role="switch"]')
    await go(p, demoBase, '/settings/features', () => billing.waitFor())
    if ((await billing.getAttribute('aria-checked')) !== 'true') await billing.click()
    await p.locator('[data-billing-snippets]').fill('Site visit and measurements\nQuote comparison\nCall with the contractor')
    await p.locator('[data-billing-snippets]').blur(); await settle(p, 400)
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Get three quotes for the kitchen')
    const billable = detail(p).locator('[data-billable-switch] [role="switch"]')
    if ((await billable.getAttribute('aria-checked')) !== 'true') await billable.click()
    await detail(p).locator('[data-billing-text]').waitFor(); await detail(p).locator('[data-billing-text]').fill('')
    await p.keyboard.type('Site visit and measurements'); await p.keyboard.press('Enter'); await p.keyboard.type('quo')
    await p.locator('[data-billing-suggestions] [role="option"]').first().waitFor(); await settle(p, 500)
    await detail(p).locator('[data-billing-group]').scrollIntoViewIfNeeded(); await settle(p, 300)
  }, async after(p) {
    await p.keyboard.press('Escape').catch(() => {})
    await detail(p).locator('[data-billing-text]').fill('').catch(() => {}); await detail(p).locator('[data-billing-text]').blur().catch(() => {})
    await detail(p).locator('[data-billable-switch] [role="switch"]').click().catch(() => {}); await settle(p, 300)
    await go(p, demoBase, '/settings/account/profile', () => p.locator('#billing-switch').waitFor()).catch(() => {})
    await p.locator('[data-billing-snippets]').fill('').catch(() => {}); await p.locator('[data-billing-snippets]').blur().catch(() => {})
    if ((await p.locator('#billing-switch').getAttribute('aria-checked').catch(() => 'false')) === 'true') await p.locator('#billing-switch').click()
    await settle(p, 400)
  } },
  { name: 'sidebar', server: D, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    return clipOf(p, sidebar(p), 0)
  } },
  { name: 'labels', server: D, card: true, async run(p) {
    await go(p, demoBase, '/today'); await unfold(p, sidebar(p).getByRole('button', { name: /^Labels/ }).first())
    await sidebar(p).getByRole('button', { name: /^errand/ }).click(); await settle(p, 800)
  } },
  // labels-and-menus: the shared object menus.
  { name: 'label-menu', server: D, async run(p) {
    await go(p, demoBase, '/labels', () => p.getByRole('heading', { level: 1, name: 'Labels' }).waitFor())
    await p.locator('main').getByRole('button', { name: 'Menu for label errand' }).click(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'view-menu', server: D, async run(p) {
    await go(p, demoBase, '/views', () => p.getByRole('button', { name: 'New view' }).waitFor())
    await p.locator('main').getByRole('button', { name: /^Menu for view Deep work/ }).first().click(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // A project grouped by priority with its display options open (list-display-options); the choice syncs, so the scene puts it back.
  { name: 'group-and-order', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation')
    await p.locator('main [data-display-trigger]').first().click(); await p.locator('[data-display-panel]').waitFor()
    await p.locator('[data-display-panel] select[aria-label="Group by"]').selectOption('priority')
    await p.locator('[data-group-label]').first().waitFor(); await settle(p, 500)
  }, async after(p) {
    await p.locator('[data-display-panel] select[aria-label="Group by"]').selectOption('section').catch(() => {})
    await p.keyboard.press('Escape')
  } },
  // A project ordered by urgency (urgency-sort) with the first row's breakdown open, as Enter on its score opens it; the order syncs, so the scene puts it back.
  { name: 'urgency-order', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation')
    await p.locator('main [data-display-trigger]').first().click(); await p.locator('[data-display-panel]').waitFor()
    await p.locator('[data-display-panel] select[aria-label="Order by"]').selectOption('urgency')
    await p.keyboard.press('Escape'); await p.locator('[data-urgency-chip]').first().waitFor(); await p.mouse.move(700, 40)
    await p.locator('[data-urgency-chip]').first().focus(); await p.keyboard.press('Enter')
    await p.locator('[data-urgency-breakdown]').waitFor(); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape')
    await p.locator('main [data-display-trigger]').first().click().catch(() => {})
    await p.locator('[data-display-panel] select[aria-label="Order by"]').selectOption('position').catch(() => {})
    await p.keyboard.press('Escape')
  } },
  // Priority names (priority-names): three levels named in Settings → General → Priorities, then Home renovation
  // grouped by priority under those names. Names and grouping sync, so the scene puts both back.
  // Keep open subtasks (keep-open-subtasks): Settings → General → Tasks with its one switch.
  { name: 'keep-open-subtasks', server: D, async run(p) {
    await go(p, demoBase, '/settings/general/tasks', () => p.locator('#tasks-complete-subtasks-switch').waitFor())
    await p.mouse.move(900, 600); await settle(p, 500)
  } },
  // Task fields (task-fields): Settings → Appearance → Layout → Task details → Fields with Start and Deadline
  // set to Always, as a person sets them. The layout syncs, so the scene resets it afterwards.
  { name: 'task-fields', server: D, async run(p) {
    await go(p, demoBase, '/settings/appearance/layout', () => p.locator('[data-task-fields]').waitFor())
    for (const f of ['start', 'deadline']) await p.locator(`[data-task-field="${f}"] [role="radio"]`).first().click()
    await p.locator('#task-fields').scrollIntoViewIfNeeded()
    await p.mouse.move(900, 600); await settle(p, 500)
  }, async after(p) {
    await p.locator('[data-task-fields-reset]').click().catch(() => {})
  } },
  { name: 'app-links', server: D, async run(p) {
    // Links to other apps (app-links): two schemes added through the page, as a person adds them.
    await go(p, demoBase, '/settings/integrations/app-links', () => p.locator('[data-app-link-input]').waitFor())
    for (const scheme of ['zotero', 'obsidian:open']) {
      if (await p.locator(`[data-app-link-remove="${scheme}"]`).count()) continue
      await p.locator('[data-app-link-input]').fill(scheme); await p.locator('[data-app-link-add]').click()
      await p.locator(`[data-app-link-remove="${scheme}"]`).waitFor()
    }
    await p.mouse.move(900, 600); await settle(p, 500)
  } },
  { name: 'your-apps', server: D, async run(p) {
    // Your apps (your-apps): Family and Read added through the page; their icons are at the foot of the sidebar too.
    await go(p, demoBase, '/settings/integrations/your-apps', () => p.locator('[data-your-app-input]').waitFor())
    for (const app of ['family', 'read']) {
      if (await p.locator(`[data-your-app-remove="${app}"]`).count()) continue
      await p.locator('[data-your-app-kind]').selectOption(app)
      await p.locator('[data-your-app-input]').fill(`https://${app}.example.com`); await p.locator('[data-your-app-add]').click()
      await p.locator(`[data-your-app-remove="${app}"]`).waitFor()
    }
    await p.mouse.move(900, 600); await settle(p, 500)
  } },
  { name: 'priorities', server: D, page: true, async run(p) {
    await go(p, demoBase, '/settings/general/priorities', () => p.locator('[data-priority-name="1"]').waitFor())
    for (const [n, name] of [[1, 'Must'], [2, 'Should'], [3, 'Could']]) await p.locator(`[data-priority-name="${n}"]`).fill(name)
    await settle(p, 400)
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation')
    await p.locator('main [data-display-trigger]').first().click(); await p.locator('[data-display-panel]').waitFor()
    await p.locator('[data-display-panel] select[aria-label="Group by"]').selectOption('priority')
    await p.keyboard.press('Escape'); await p.locator('[data-group-label]', { hasText: 'Must' }).first().waitFor()
    // The demo's reminder toast would cover the last group.
    await p.addStyleTag({ content: '[aria-label^="Reminder:"] { display: none !important }' })
    await p.mouse.move(700, 40); await p.locator('body').evaluate(() => (document.activeElement)?.blur()); await settle(p, 500)
  }, async after(p) {
    await p.locator('main [data-display-trigger]').first().click().catch(() => {})
    await p.locator('[data-display-panel] select[aria-label="Group by"]').selectOption('section').catch(() => {})
    await p.keyboard.press('Escape')
    await go(p, demoBase, '/settings/general/priorities', () => p.locator('[data-priority-names-reset]').waitFor())
    await p.locator('[data-priority-names-reset]').click(); await settle(p, 400)
  } },
  // Detailed rows (row-layouts): the project's own choice in Display options; the choice syncs, so the scene puts it back.
  { name: 'row-layouts', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation')
    await p.locator('main [data-display-trigger]').first().click(); await p.locator('[data-display-panel]').waitFor()
    await p.locator('[data-display-row-layout] [data-row-layout="detailed"]').click()
    await p.locator('li[data-row-layout="detailed"]').first().waitFor(); await p.keyboard.press('Escape'); await p.mouse.move(700, 40)
    await p.locator('body').evaluate(() => (document.activeElement)?.blur()); await settle(p, 500)
  }, async after(p) {
    await p.locator('main [data-display-trigger]').first().click().catch(() => {})
    await p.locator('[data-display-row-layout] [data-row-layout="line"]').click().catch(() => {})
    await p.keyboard.press('Escape')
  } },
  // An expanded row (row-expand): Today with the kitchen quotes' details open under the row, as → opens them.
  { name: 'expand-a-row', server: D, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { level: 1, name: 'Today' }).waitFor())
    const li = p.locator('li[data-task-id]', { has: p.locator('[data-row-title]', { hasText: 'Get three quotes for the kitchen' }) }).first()
    // Select the row, then → (the hover cluster has Edit in Show details' place, row-edit-action D1).
    await li.locator('[data-row-title]').click(); await p.keyboard.press('ArrowRight'); await p.locator('[data-row-details] [data-subtasks]').waitFor()
    await p.mouse.move(700, 40); await p.locator('body').evaluate(() => (document.activeElement)?.blur()); await settle(p, 500)
  } },
  // Copy subtasks to project (copy-subtasks): the kitchen quotes' row menu on its project picker.
  { name: 'copy-subtasks', server: D, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { level: 1, name: 'Today' }).waitFor())
    const li = p.locator('li[data-task-id]', { has: p.locator('[data-row-title]', { hasText: 'Get three quotes for the kitchen' }) }).first()
    await li.locator('[data-row-title]').click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Copy subtasks to project/ }).click()
    await p.locator('[data-picker-step]').waitFor(); await p.keyboard.type('Shopping'); await p.locator('[data-picker-step]').hover(); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape')
  } },
  // Completed tasks kept in the project (project-completed-section): the switch is per device, so the scene turns it on and off again.
  { name: 'project-completed', server: D, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Work')
    // Every list ends with its folded Completed group: unfold it, and fold it again after.
    await unfold(p, p.locator('[data-completed-group] button[aria-expanded]').first()); await p.locator('[data-completed-group] [data-task-id]').first().waitFor(); await p.mouse.move(700, 120); await settle(p, 500)
  }, async after(p) {
    await p.locator('[data-completed-group] button[aria-expanded="true"]').first().click().catch(() => {})
  } },
  // Won't do (wont-do): a Work row's menu on Won't do.
  { name: 'wont-do', server: D, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Work')
    await p.locator('li[data-task-id] [data-row-title]').first().click({ button: 'right' })
    const item = p.getByRole('menuitem', { name: /^Won.t do/ }); await item.waitFor(); await item.hover(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape'); await p.keyboard.press('Escape') } },
  { name: 'project-move', server: D, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Side project')
    await p.keyboard.press('m'); await p.locator('[data-picker-step]').waitFor(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape'); await p.keyboard.press('Escape') } },
  { name: 'filter', server: D, card: true, async run(p) {
    await go(p, demoBase, '/views/new', () => p.getByLabel('Filter query').waitFor())
    await p.getByLabel('Filter query').fill('(@call | @errand) & due <= 7 days'); await p.getByLabel('Filter query').press('Enter'); await settle(p, 800)
  } },
  { name: 'dashboard', server: D, card: true, async run(p) {
    await go(p, demoBase, '/today'); await sidebar(p).getByRole('button', { name: /^Weekly review/ }).click(); await settle(p, 1000)
  } },
  // The Eisenhower board (rule-boards 4.2): created from its template once, opened again for the dark shot.
  { name: 'eisenhower', server: D, async run(p) {
    if (!eisenhowerPath) {
      await go(p, demoBase, '/views', () => p.getByRole('button', { name: 'New dashboard' }).waitFor())
      await p.getByRole('button', { name: 'New dashboard' }).click(); await p.locator('[data-board-choice="eisenhower"] input').check()
      await p.getByRole('button', { name: 'Next' }).click(); await p.getByRole('button', { name: 'Create' }).click()
      await p.locator('section[aria-label="Urgent and important"]').waitFor(); eisenhowerPath = new URL(p.url()).pathname
    } else await go(p, demoBase, eisenhowerPath, () => p.locator('section[aria-label="Urgent and important"]').waitFor())
    await settle(p, 800)
  } },
  { name: 'repeat', server: D, page: true, async run(p) {
    // Dated tasks are not in the Inbox (inbox-means-unplaced): Run club is in Today.
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor()); await openTask(p, 'Run club')
    await detail(p).getByRole('button', { name: /^Repeat: every/ }).click(); const editor = p.getByRole('dialog', { name: 'When' }); await editor.waitFor(); await settle(p, 400)
    return clipOf(p, editor, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'reminders', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Get three quotes for the kitchen')
    await detail(p).getByRole('button', { name: /^Reminder: / }).first().click(); const editor = p.getByRole('dialog', { name: 'When' }); await editor.waitFor()
    await editor.getByRole('tab', { name: /^Reminders/ }).click(); await settle(p, 400)
    return clipOf(p, editor, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // Location reminders (location-reminders D5): "Arriving at Post office · 150 m" in a browser, where it fires on the phone.
  { name: 'location-reminders', server: P, async run(p, { ctx }) {
    if (!locationReminderFixture) {
      const api = async (method, path, body) => {
        const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: JSON.stringify(body) })
        if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
        return r.json()
      }
      const task = await api('POST', '/api/v1/tasks', { title: 'Buy stamps', location: { name: 'Post office', lat: 45.4642, lon: 9.19 } })
      await api('POST', '/api/v1/reminders', { task_id: task.id, kind: 'arrive', radius_m: 150 })
      await api('POST', '/api/v1/reminders', { task_id: task.id, kind: 'leave', radius_m: 300 })
      locationReminderFixture = task.id
    }
    await go(p, plainBase, '/inbox'); await openTask(p, 'Buy stamps')
    await detail(p).getByRole('button', { name: /\d+ reminders?/ }).first().click(); const editor = p.getByRole('dialog', { name: 'When' }); await editor.waitFor()
    await editor.getByRole('tab', { name: /^Reminders/ }).click(); await editor.locator('[data-location-chip]').first().waitFor(); await settle(p, 400)
    return clipOf(p, editor, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // Nearby (nearby-tasks): errands within 2 km of a position in central Milan, nearest first.
  { name: 'nearby', server: P, async run(p, { ctx }) {
    if (!nearbyFixture) {
      const api = async (method, path, body) => {
        const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: JSON.stringify(body) })
        if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
        return r.json()
      }
      const at = { gym: { name: 'Sport Center', lat: 45.466, lon: 9.1915 }, pharmacy: { name: 'Pharmacy', lat: 45.4688, lon: 9.1979 }, friend: { name: 'Via Roma 12', lat: 45.4552, lon: 9.2071 } }
      for (const [title, location] of [['Pick up the sportswear', at.gym], ['Ask about size 42 shoes', at.gym], ['Prescription for Mum', at.pharmacy], ['Return the drill to Luca', at.friend]]) {
        await api('POST', '/api/v1/tasks', { title, location })
      }
      nearbyFixture = true
    }
    await ctx.grantPermissions(['geolocation'], { origin: plainBase }); await ctx.setGeolocation({ latitude: 45.4642, longitude: 9.19 })
    await go(p, plainBase, '/nearby', () => p.locator('[data-nearby-distance]').first().waitFor()); await settle(p, 400)
  }, async after(p, { ctx }) { await ctx.clearPermissions() } },
  // Habits (habits-home): the Habits screen, and a habit's page with its numbers and month.
  { name: 'habits', server: P, async run(p, { ctx }) {
    await habitsScene(ctx)
    await go(p, plainBase, '/habits', () => p.locator('[data-habit-row]').first().waitFor()); await settle(p, 400)
  }, async after(p, { ctx }) { if (++habitShots % 2 === 0) await habitsScene(ctx, true) } },
  { name: 'habit-page', server: P, async run(p, { ctx }) {
    const [, , read] = await habitsScene(ctx)
    // A habit opens a page of its own (habits-polish D3): its facts with the anchor, the tiny
    // version, its numbers and month. The other Habits shot keeps Read plain.
    const r = await ctx.request.fetch(`${plainBase}/api/v1/tasks/${read}`, { method: 'PATCH', headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: JSON.stringify({ habit_tiny: 'One page', habit_anchor: 'After dinner' }) })
    if (!r.ok()) throw new Error(`PATCH habit → ${r.status()} ${await r.text()}`)
    await go(p, plainBase, `/habits/${read}`, () => p.locator('[data-habit-numbers]').waitFor()); await settle(p, 400)
  }, async after(p, { ctx }) { if (++habitShots % 2 === 0) await habitsScene(ctx, true) } },
  // Away (away-periods): the dialog over the three daily habits, from Today's menu.
  { name: 'away', server: P, async run(p, { ctx }) {
    await habitsScene(ctx)
    await go(p, plainBase, '/today', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await p.locator('[data-page-header] button[aria-label="More actions"]').click()
    await p.locator('[data-away-item]').click()
    const dialog = p.getByTestId('away')
    await dialog.locator('[data-away-preview]', { hasText: /Skips/ }).waitFor(); await settle(p, 400)
    return clipOf(p, dialog, 16)
  }, async after(p, { ctx }) { await p.keyboard.press('Escape'); if (++habitShots % 2 === 0) await habitsScene(ctx, true) } },
  // Habits on a phone (habits-complete D1): the day strip, a ring per habit and its week.
  { name: 'habits-phone', server: P, phone: true, async run(p, { ctx }) {
    await habitsScene(ctx)
    await go(p, plainBase, '/habits', () => p.locator('[data-phone-habit]').first().waitFor()); await settle(p, 400)
  }, async after(p, { ctx }) { if (++habitShots % 2 === 0) await habitsScene(ctx, true) } },
  // People (docs/people): Orbit, Marco's page, and In touch above Today's tasks.
  { name: 'people-orbit', server: P, async run(p, { ctx }) {
    await peopleScene(ctx)
    await go(p, plainBase, '/people', () => p.getByRole('radio', { name: 'Orbit' }).or(p.getByRole('button', { name: 'Orbit', exact: true })).first().waitFor())
    await p.getByRole('radio', { name: 'Orbit' }).or(p.getByRole('button', { name: 'Orbit', exact: true })).first().click()
    await p.locator('[data-orbit-person]').first().waitFor(); await settle(p, 600)
  }, async after(p, { ctx }) { if (++peopleShots % 2 === 0) await peopleScene(ctx, true) } },
  { name: 'people-person', server: P, async run(p, { ctx }) {
    const { marco } = await peopleScene(ctx)
    await go(p, plainBase, `/people/${marco}`, () => p.getByText('Quote for the new boiler').first().waitFor()); await settle(p, 600)
  }, async after(p, { ctx }) { if (++peopleShots % 2 === 0) await peopleScene(ctx, true) } },
  { name: 'people-today', server: P, async run(p, { ctx }) {
    await peopleScene(ctx)
    await go(p, plainBase, '/today', () => p.getByText('Ana Lima').first().waitFor()); await settle(p, 600)
  }, async after(p, { ctx }) { if (++peopleShots % 2 === 0) await peopleScene(ctx, true) } },
  // Habit partners (habit-partners): Run done together with Bob, both done today, with his words and a sealed note; ended after each shot.
  { name: 'habit-partners', server: P, phone: true, async run(p, { ctx }) {
    const caller = (c) => async (method, path, data) => {
      const r = await c.request.fetch(plainBase + path, { method, headers: { Origin: plainBase }, data })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      const t = await r.text(); return t ? JSON.parse(t) : null
    }
    const bc = await browser.newContext({ timezoneId: 'UTC', locale: 'en-GB' })
    const ada = caller(ctx); const bob = caller(bc)
    await bob('POST', '/api/v1/auth/login', { email: 'bob@example.com', password: PASSWORD })
    const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
    const habit = async (call, kept) => {
      const h = await call('POST', '/api/v1/tasks', { title: 'Run', recurrence: 'every day', habit: true, habit_color: '#3b82f6', due: { date: day(-6) } })
      for (const n of kept) await call('POST', `/api/v1/habits/${h.id}/log`, { state: 'done', date: day(n) })
      await call('PATCH', `/api/v1/tasks/${h.id}`, { due: { date: day(0) } })
      await call('POST', `/api/v1/habits/${h.id}/log`, { state: 'done', date: day(0) })
      return h.id
    }
    const mine = await habit(ada, [-6, -5, -3, -2, -1]); const his = await habit(bob, [-6, -4, -3, -1])
    await ada('POST', `/api/v1/habits/${mine}/partners`, { email: 'bob@example.com', mode: 'together' })
    const { id } = (await bob('GET', '/api/v1/habit-partners')).partners.find((x) => x.status === 'received')
    await bob('POST', `/api/v1/habit-partners/${id}/accept`, { habit_id: his })
    await bob('POST', `/api/v1/habit-partners/${id}/cheers`, { text: 'Rain and you still went. Hero 🌧️' })
    await bob('POST', `/api/v1/habit-partners/${id}/cheers`, { kind: 'sealed', text: 'Dinner is on me', after_days: 3 })
    p.endPartners = async () => {
      await ada('DELETE', `/api/v1/habit-partners/${id}`)
      await ada('DELETE', `/api/v1/tasks/${mine}`); await bob('DELETE', `/api/v1/tasks/${his}`); await bc.close()
    }
    await go(p, plainBase, `/habits/with/${id}`, () => p.locator('[data-two-rings="joined"]').waitFor()); await settle(p, 600)
  }, async after(p) { await p.endPartners() } },
  // Targets and amounts (habit-targets): Gym three times a week, Water eight glasses.
  { name: 'habit-targets', server: P, async run(p, { ctx }) {
    await targetsScene(ctx)
    await go(p, plainBase, '/habits', () => p.locator('[data-board-row]').first().waitFor()); await settle(p, 400)
  }, async after(p, { ctx }) { await targetsScene(ctx, true) } },
  { name: 'week', server: D, card: true, async run(p) {
    await go(p, demoBase, '/week', () => p.getByRole('button', { name: 'Week' }).first().waitFor())
    await p.getByRole('button', { name: 'Hide task list' }).click().catch(() => {}); await settle(p, 500)
  }, async after(p) { await p.getByRole('button', { name: /Show task list/ }).click().catch(() => {}) } },
  { name: 'day', server: D, async run(p) { await go(p, demoBase, '/day', () => p.getByRole('button', { name: 'Day' }).first().waitFor()) } },
  { name: 'completed-calendar', server: P, async run(p, { ctx }) {
    const api = async (method, path, body) => {
      const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      return r.json()
    }
    if (!completedCalendarFixture) {
      const date = new Date().toISOString().slice(0, 10)
      const project = await api('POST', '/api/v1/projects', { name: 'Website launch', color: '#3b82f6' })
      const task = (title, time, estimate_minutes) => api('POST', '/api/v1/tasks', { title, project_id: project.id, due: { date, ...(time ? { time } : {}) }, estimate_minutes })
      const timed = await task('Send the project update', '09:00', 30)
      const allDay = await task('Book the train tickets', undefined, 15)
      const open = await task('Review the launch checklist', '14:00', 60)
      for (const done of [timed, allDay]) await api('PATCH', `/api/v1/tasks/${done.id}`, { completed_at: Date.now() })
      completedCalendarFixture = { date, timed: timed.id, allDay: allDay.id, open: open.id }
    }
    const fixture = completedCalendarFixture
    await p.setViewportSize({ width: 1280, height: 800 })
    await p.clock.setFixedTime(new Date(`${fixture.date}T12:00:00Z`))
    await go(p, plainBase, `/day/${fixture.date}`, () => p.locator(`[data-block="${fixture.open}"]`).waitFor())
    await p.getByRole('button', { name: 'More actions' }).first().click(); await p.getByRole('menuitemcheckbox', { name: 'Show completed tasks' }).click()
    await p.locator(`[data-block="${fixture.timed}"] .line-through`).waitFor()
    await p.locator(`[data-lane-task="${fixture.allDay}"] .line-through`).waitFor()
    await p.mouse.move(0, 0)
  } },
  // Projected occurrences of repeating tasks in the Week (series-occurrences): a weekday
  // study session at 18:00 and a Monday, Wednesday and Friday habit, both due next Monday.
  { name: 'repeating-calendar', server: P, async run(p, { ctx }) {
    const api = async (method, path, body) => {
      const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      return r.json()
    }
    if (!repeatingCalendarFixture) {
      const d = new Date()
      d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7))
      const date = d.toISOString().slice(0, 10)
      const project = await api('POST', '/api/v1/projects', { name: 'Course', color: '#8b5cf6' })
      const study = await api('POST', '/api/v1/tasks', { title: 'Study', project_id: project.id, due: { date, time: '18:00' }, recurrence: 'every weekday', estimate_minutes: 60 })
      await api('POST', '/api/v1/tasks', { title: 'Morning run', due: { date, time: '07:00' }, recurrence: 'every mon, wed, fri', estimate_minutes: 45 })
      await api('POST', '/api/v1/tasks', { title: 'Write the weekly report', project_id: project.id, due: { date, time: '10:00' }, estimate_minutes: 90 })
      repeatingCalendarFixture = { date, study: study.id }
    }
    const fixture = repeatingCalendarFixture
    await p.setViewportSize({ width: 1280, height: 800 })
    await p.clock.setFixedTime(new Date(`${fixture.date}T09:00:00`))
    await go(p, plainBase, `/week/${fixture.date}`, () => p.locator(`[data-block="${fixture.study}"]`).waitFor())
    await p.locator('[data-projected]').first().waitFor()
    await p.locator(`[data-block="${fixture.study}"]`).scrollIntoViewIfNeeded()
    await p.mouse.move(0, 0)
  } },
  // Tasks that span days (multi-day-tasks 7.1): a three-day trip and a conference that
  // runs into the next week as bars in the Week's all-day strip, beside a one-day task.
  { name: 'spans-calendar', server: P, async run(p, { ctx }) {
    const api = async (method, path, body) => {
      const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      return r.json()
    }
    if (!spansCalendarFixture) {
      // Next Monday, so the week is the same in both themes.
      const d = new Date()
      d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7))
      const day = (n) => new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10)
      const travel = await api('POST', '/api/v1/projects', { name: 'Travel', color: '#0ea5e9' })
      const work = await api('POST', '/api/v1/projects', { name: 'Work', color: '#8b5cf6' })
      const trip = await api('POST', '/api/v1/tasks', { title: 'Lisbon trip', project_id: travel.id, start: day(1), due: { date: day(3) }, span: true })
      await api('POST', '/api/v1/tasks', { title: 'Design conference', project_id: work.id, start: day(5), due: { date: day(8) }, span: true, estimate_minutes: 240 })
      await api('POST', '/api/v1/tasks', { title: 'Pack the bags', project_id: travel.id, due: { date: day(0) }, estimate_minutes: 30 })
      await api('POST', '/api/v1/tasks', { title: 'Send the slides', project_id: work.id, due: { date: day(4), time: '10:00' }, estimate_minutes: 60 })
      spansCalendarFixture = { date: day(0), trip: trip.id }
    }
    const fixture = spansCalendarFixture
    await p.setViewportSize({ width: 1280, height: 800 })
    await p.clock.setFixedTime(new Date(`${fixture.date}T09:00:00`))
    await go(p, plainBase, `/week/${fixture.date}`, () => p.locator(`[data-span-bar="${fixture.trip}"]`).waitFor())
    await p.mouse.move(0, 0)
  } },
  // One task in three time blocks (task-time-blocks 5.3): a nine-hour proofread on Monday,
  // Wednesday and Friday of next week, open in the task panel with its list of blocks.
  { name: 'several-time-blocks', server: P, async run(p, { ctx }) {
    const api = async (method, path, body) => {
      const r = await ctx.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      return r.json()
    }
    if (!timeBlocksFixture) {
      const d = new Date()
      d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7))
      const day = (n) => new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10)
      const books = await api('POST', '/api/v1/projects', { name: 'Book', color: '#0d9488' })
      const task = await api('POST', '/api/v1/tasks', { title: 'Proofread the manuscript', project_id: books.id, due: { date: day(4), time: '13:00' }, estimate_minutes: 180 })
      await api('PATCH', `/api/v1/tasks/${task.id}`, { time_blocks: [{ date: day(0), time: '09:00', minutes: 180 }, { date: day(2), time: '09:00', minutes: 180 }] })
      await api('POST', '/api/v1/tasks', { title: 'Call the publisher', project_id: books.id, due: { date: day(1), time: '11:00' }, estimate_minutes: 30 })
      timeBlocksFixture = { date: day(0), task: task.id }
    }
    const fixture = timeBlocksFixture
    await p.setViewportSize({ width: 1280, height: 800 })
    await p.clock.setFixedTime(new Date(`${fixture.date}T08:00:00`))
    await go(p, plainBase, `/week/${fixture.date}`, () => p.locator(`[data-block="tb:${fixture.task}:0"]`).waitFor())
    await p.locator(`[data-block="tb:${fixture.task}:0"]`).dblclick()
    await p.locator('[data-time-blocks]').first().waitFor()
    await p.locator(`[data-block="tb:${fixture.task}:0"]`).scrollIntoViewIfNeeded()
    await p.mouse.move(0, 0)
  } },
  // Frames (calendar-frames 5.2): "Deep work" on weekday mornings and "Admin" late in the afternoon behind the Week's blocks.
  { name: 'frames', server: D, async run(p) {
    const api = async (method, body) => {
      const r = await p.request.fetch(demoBase + '/api/v1/frames', { method, headers: { Origin: demoBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} /api/v1/frames → ${r.status()} ${await r.text()}`)
      return r.json()
    }
    // Once for both themes: the second run finds them there.
    if (!(await api('GET')).frames.length) {
      await api('POST', { title: 'Deep work', weekdays: '1,2,3,4,5', start: '09:00', end: '11:00', color: '#7c3aed' })
      await api('POST', { title: 'Admin', weekdays: '1,2,3,4', start: '16:00', end: '16:45', color: '#0d9488' })
    }
    await go(p, demoBase, '/week', () => p.locator('[data-frame-band]').first().waitFor())
    // The demo's reminder toast would cover the late afternoon.
    await p.addStyleTag({ content: '[aria-label^="Reminder:"] { display: none !important }' })
    await p.getByRole('button', { name: 'Hide task list' }).click().catch(() => {}); await settle(p, 500)
  }, async after(p) { await p.getByRole('button', { name: /Show task list/ }).click().catch(() => {}) } },
  // Slots (calendar-slots 5.2): today's "Admin" slot holding six small tasks, one done, in the Day.
  { name: 'slots', server: D, async run(p) {
    const api = async (method, path, body) => {
      const r = await p.request.fetch(demoBase + path, { method, headers: { Origin: demoBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      return r.status() === 204 ? null : r.json()
    }
    // Once for both themes: the second run finds it there.
    if (!(await api('GET', '/api/v1/slots')).slots.length) {
      const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
      const ids = []
      for (const [i, title] of ['Reply to Marco', 'Pay the invoice', 'Book the venue', 'Renew the domain', 'Send the slides', 'File the receipt'].entries()) {
        ids.push((await api('POST', '/api/v1/tasks', { title, estimate_minutes: 5 + (i % 3) * 5 })).id)
      }
      await api('POST', '/api/v1/slots', { title: 'Admin', date: today, start: '14:00', minutes: 150, color: '#0d9488', task_ids: ids, move_tasks: true })
      await api('PATCH', `/api/v1/tasks/${ids[0]}`, { completed_at: Date.now() })
    }
    await go(p, demoBase, '/day', () => p.locator('[data-slot]').first().waitFor())
    await p.addStyleTag({ content: '[aria-label^="Reminder:"] { display: none !important }' })
    await p.locator('[data-slot]').first().scrollIntoViewIfNeeded()
    await p.getByRole('button', { name: 'Hide task list' }).click().catch(() => {}); await settle(p, 500)
  }, async after(p) { await p.getByRole('button', { name: /Show task list/ }).click().catch(() => {}) } },
  // The Plan (planner-view 5.2): two rows of columns with their capacity bars and a dimmed projected row.
  { name: 'plan', server: D, async run(p) { await go(p, demoBase, '/plan', () => p.locator('[data-plan-grid]').waitFor()); await settle(p, 300) } },
  { name: 'comments', server: D, card: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Get three quotes for the kitchen')
    // Comments and changes are one timeline under the task (task-panel-timeline).
    await scrollPanelTo(p, detail(p).locator('[data-timeline]'), 8)
  } },
  { name: 'notifications', card: true, server: D, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    await p.getByRole('button', { name: /^Notifications/ }).click(); const d = p.getByRole('dialog', { name: 'Notifications' }); await d.waitFor(); await settle(p, 500)
    const b = await d.boundingBox(); const vp = p.viewportSize()
    const x = Math.max(0, b.x - 240)
    return { x, y: 0, width: vp.width - x, height: Math.min(vp.height, b.y + b.height + 24) }
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'activity', server: D, card: true, async run(p) { await go(p, demoBase, '/activity', () => p.getByRole('heading', { level: 1, name: 'Updates' }).waitFor()) } },
  { name: 'workspace-activity', server: D, async run(p) {
    // Opened from the workspace menu (workspace-activity D1).
    await go(p, demoBase, '/inbox'); await p.locator('[data-workspace-trigger]').click()
    // Once the workspaces are read: before that, Activity has none to open.
    await p.locator('[data-workspace-item]').first().waitFor(); await p.locator('[data-workspace-activity]').click()
    await p.getByRole('heading', { level: 1, name: /activity$/ }).waitFor(); await p.mouse.move(900, 400); await settle(p, 800)
  } },
  { name: 'history', server: D, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Pick paint colours')
    // Version history is a dialog from the task's ⋯ menu (task-panel-timeline D4); expand the newest version.
    await detail(p).getByRole('button', { name: 'Task actions' }).click(); await p.getByRole('menuitem', { name: /^Version history/ }).click()
    const d = p.locator('[data-task-dialog="history"]'); await d.waitFor(); await settle(p, 1200)
    await d.getByRole('list', { name: 'Versions' }).getByRole('button', { expanded: false }).first().click().catch(() => {}); await settle(p, 400)
    const b = await d.boundingBox()
    return { x: b.x, y: b.y, width: b.width, height: b.height }
  }, async after(p) { await p.keyboard.press('Escape') } },
  // The time-zone popover of a timed due (task-detail-redesign 5.4).
  { name: 'time-zone', server: D, page: true, async run(p) {
    await go(p, demoBase, '/inbox'); await openProject(p, 'Home renovation'); await openTask(p, 'Get three quotes for the kitchen')
    await detail(p).getByRole('button', { name: /^Do: / }).first().click(); await p.getByRole('dialog', { name: 'When' }).waitFor()
    // The zone is quiet text at the end of the time line, "Floating" or the city (when-picker D3).
    await p.getByRole('dialog', { name: 'When' }).locator('[data-zone-inline]').click()
    const d = p.getByRole('dialog', { name: 'Time zone' }); await d.waitFor(); await settle(p, 400)
    return clipOf(p, d, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // A task's location editor (task-locations): coordinates typed into the field, set as the location.
  { name: 'locations', server: D, page: true, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor()); await openTask(p, 'Pick up groceries')
    const d = p.getByRole('dialog', { name: 'Location' })
    const part = detail(p).getByRole('button', { name: /^Location: .*45\.4642/ }).first()
    if (!(await part.count())) {
      // The first theme sets it; the second finds it set (one sandbox for both).
      // An unset location is an item of the facts' Add menu (task-facts-set-only).
      await detail(p).getByRole('button', { name: /^(Add a property|Add details)$/ }).click(); await p.getByRole('menuitem', { name: 'Location' }).click(); await d.waitFor()
      await d.getByRole('combobox').fill('45.4642, 9.19'); await d.getByRole('option').first().waitFor(); await p.keyboard.press('Enter'); await settle(p, 400)
    }
    await part.click(); await d.waitFor(); await settle(p, 400)
    return clipOf(p, d, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'trash', server: D, card: true, async run(p) { await go(p, demoBase, '/trash', () => p.getByRole('heading', { level: 1, name: 'Trash' }).waitFor()) } },
  { name: 'shortcuts', server: D, card: true, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    await p.keyboard.press('?'); await p.getByText('Keyboard shortcuts').first().waitFor(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'sync-status', card: true, server: D, async run(p, { ctx }) {
    await go(p, demoBase, '/inbox', () => p.getByRole('combobox', { name: 'Add a task' }).waitFor())
    await ctx.setOffline(true); await settle(p, 800)
    const qa = p.getByRole('combobox', { name: 'Add a task' }); await qa.click(); await qa.fill('Buy stamps'); await qa.press('Enter'); await settle(p, 1200)
    // The status shows only while it needs attention, in the brand line's place at the sidebar's end (sync-indicator-attention).
    await p.locator('[data-sync-attention]').waitFor()
    const a = await p.locator('aside').first().boundingBox()
    return { x: a.x, y: a.y + a.height - 240, width: a.width, height: 240 }
  }, async after(p, { ctx }) { await ctx.setOffline(false); await settle(p, 2500) } },
  // Phone
  { name: 'mobile-today', card: true, server: D, phone: true, async run(p) { await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor()) } },
  { name: 'mobile-menu', server: D, phone: true, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    await p.getByRole('button', { name: 'Open menu' }).click(); await settle(p, 600)
  } },
  // F-Droid's phone screenshots (fastlane/README.md): one theme each, as PNG, at a sharper scale.
  { name: 'store-today', store: 1, server: D, phone: true, async run(p) { await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor()) } },
  { name: 'store-upcoming-dark', store: 2, dark: true, server: D, phone: true, async run(p) { await go(p, demoBase, '/upcoming', () => p.getByRole('heading', { name: 'Tomorrow' }).first().waitFor()) } },
  { name: 'store-menu', store: 3, server: D, phone: true, async run(p) {
    await go(p, demoBase, '/today', () => p.getByRole('heading', { name: 'Earlier' }).waitFor())
    await p.getByRole('button', { name: 'Open menu' }).click(); await settle(p, 600)
  } },
  // Ordinary instance: account, settings and sharing
  { name: 'signin', card: true, server: FRESH, async run(p) {
    await p.goto(plainBase); await p.getByRole('button', { name: 'Sign in', exact: true }).first().waitFor(); await settle(p)
    return clipOf(p, p.locator('div[class*="rounded"]').filter({ has: p.locator('form') }).first(), 32)
  } },
  { name: 'share-dialog', server: P, page: true, async run(p, { home }) {
    await go(p, plainBase, `/project/${home.id}`, () => row(p, 'Pick paint colours').waitFor())
    await p.getByRole('button', { name: /^Share/ }).first().click(); const d = p.getByRole('dialog', { name: /Share/ }); await d.waitFor()
    await d.getByRole('textbox').first().fill('chen@example.com').catch(() => {}); await settle(p, 500)
    return clipOf(p, d, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'settings', server: P, card: true, async run(p) { await go(p, plainBase, '/settings', () => p.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()) } },
  { name: 'settings-security', card: true, server: P, async run(p) {
    await go(p, plainBase, '/settings/account/security', () => p.getByRole('heading', { name: 'Security', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Two-factor authentication' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 350 }
  } },
  // The confirmation of a device sign-in (device-sign-in D7), opened with the link a device shows.
  // The code is a new one each time, so the picture shows the example of docs/api.md.
  { name: 'device-sign-in', server: P, async run(p, { ctx }) {
    const res = await ctx.request.post(`${plainBase}/api/v1/device/sign-in`, { data: { device: 'Kitchen', scope: 'full' } })
    await p.goto(`${plainBase}/device?code=${(await res.json()).user_code}`)
    const d = p.getByRole('dialog', { name: 'Sign in a device' }); await d.waitFor()
    await d.locator('[data-device-code]').evaluate((el) => { el.textContent = 'WDJB-MJHT' }); await settle(p, 500)
    return clipOf(p, d, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // The custom accent picker (accent-colour D5): a pale yellow typed, previewed and adjusted for contrast.
  { name: 'custom-accent', server: P, async run(p) {
    await go(p, plainBase, '/settings/appearance', () => p.locator('[data-theme-tile="custom"]').waitFor())
    await p.locator('[data-theme-tile="custom"]').click()
    const field = p.locator('[data-accent-hex]'); await field.waitFor()
    await field.fill('#ffe066'); await p.locator('[data-accent-adjusted]').waitFor(); await settle(p, 400)
  } },
  // The built-in catalogue (theme-catalogue): Solarized Light chosen, the Light and Dark lists and the offer of Solarized Dark at night.
  { name: 'theme-catalogue', server: P, async run(p) {
    await p.setViewportSize({ width: DESKTOP.width, height: 1300 })
    await go(p, plainBase, '/settings/appearance', () => p.locator('[data-theme-card="solarized-light"]').waitFor())
    await p.locator('[data-theme-card="solarized-light"]').click(); await p.locator('[data-theme-offer]').waitFor(); await settle(p, 600)
    return clipOf(p, p.locator('#appearance-themes'), 16)
  }, async after(p) { await p.locator('[data-theme-card="opentodo-light"]').click(); await settle(p, 600) } },
  // A task page as a guest sees it (task-pages): its own document at /t/<secret>.
  { name: 'task-page', server: P, async run(p) {
    await p.goto(plain.pageLink); await p.getByRole('heading', { level: 1, name: 'Paint the fence' }).waitFor(); await settle(p, 800)
  } },
  // A note page as a guest sees it (note-public-links): the same document at /n/<secret>.
  // A request form with a look of its own, as a client sees it (desk-form-look): /f/<token>.
  { name: 'request-form', server: P, async run(p, { ctx }) {
    const { link } = await deskScene(ctx, p)
    await p.goto(link); await p.getByRole('heading', { level: 1, name: 'Printer support' }).waitFor(); await p.locator('[data-form-logo]').waitFor(); await settle(p, 800)
  }, async after(p, { ctx }) { if (++deskShots % 2 === 0) await deskScene(ctx, p, true) } },
  { name: 'note-page', server: P, async run(p) {
    await p.goto(plain.notePageLink); await p.getByRole('heading', { level: 1, name: 'Babysitter how-to' }).waitFor(); await settle(p, 800)
  } },
  { name: 'settings-passkeys', server: P, async run(p) {
    await go(p, plainBase, '/settings/account/security', () => p.getByRole('heading', { name: 'Security', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Passkeys', exact: true }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 270 }
  } },
  { name: 'settings-notifications', server: P, permissions: ['notifications'], async run(p) {
    await go(p, plainBase, '/settings/notifications/push', () => p.getByRole('heading', { name: 'Push notifications', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Notifications' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 240 }
  } },
  // Settings → Features (features-one-list): the Planning group, each row with its icon, line, Learn more and switch.
  { name: 'settings-features', server: P, async run(p) {
    await go(p, plainBase, '/settings/features', () => p.getByRole('heading', { name: 'Features', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Planning' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 520 }
  } },
  // The AI overview (ai-settings-clarity): the three ways to use AI, each with its line and state, then routines and memory.
  { name: 'settings-ai', server: P, async run(p) {
    await go(p, plainBase, '/settings/ai', () => p.locator('[data-settings-overview-list="ai"] [data-settings-status]').first().waitFor())
    await settle(p, 400)
    const main = await p.locator('main').boundingBox()
    return { x: main.x, y: main.y, width: main.width, height: 460 }
  } },
  // Default reminders (default-reminders D8): 30 minutes before a time, 1 day before a date.
  { name: 'settings-default-reminders', server: P, async run(p) {
    await go(p, plainBase, '/settings/notifications/push', () => p.getByRole('heading', { name: 'Push notifications', level: 1 }).waitFor())
    await p.evaluate(async () => {
      const op = (field, value) => ({ id: `docs-${field}`, entity: 'user_prefs', entityId: 'me', field, value, ts: Date.now(), device: 'docs' })
      await fetch('/api/v1/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device: 'docs', cursor: 0, ops: [op('reminder_default_timed', '-30'), op('reminder_default_dated', '-1440')] }) })
    })
    await go(p, plainBase, '/settings/notifications/reminders', () => p.locator('#default-reminder-timed').waitFor())
    await p.waitForFunction(() => document.querySelector('#default-reminder-timed')?.value === '-30', null, { timeout: 20000 })
    const h = p.getByRole('heading', { level: 2, name: 'Default reminders' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 230 }
  } },
  // Delivery channels (notification-channels): one ntfy channel added through the API.
  { name: 'settings-notification-channels', server: P, async run(p) {
    await go(p, plainBase, '/settings/notifications/channels', () => p.getByRole('heading', { name: 'Delivery channels', level: 1 }).waitFor())
    await p.evaluate(async () => {
      const { channels } = await (await fetch('/api/v1/notification-channels')).json()
      if (channels.length) return
      await fetch('/api/v1/notification-channels', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'ntfy', name: 'Phone', url: 'https://ntfy.sh', topic: 'ana-tasks', events: ['reminder', 'assigned', 'mentioned'] }) })
    })
    await go(p, plainBase, '/settings/notifications/channels', () => p.locator('[data-channel]').first().waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Delivery channels' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 330 }
  } },
  // Settings → Notifications → Delivery channels → iPhone app (ios-push-relay): the owner's switch, on.
  { name: 'settings-iphone-push', server: P, async run(p) {
    await go(p, plainBase, '/settings/notifications/channels', () => p.getByRole('heading', { name: 'Delivery channels', level: 1 }).waitFor())
    await p.evaluate(() => fetch('/api/v1/settings/push/apple-relay', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true }) }))
    await go(p, plainBase, '/settings/notifications/channels', () => p.getByRole('switch', { name: "Push through OpenTodo's relay" }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'iPhone app' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 200 }
  } },
  // All projects as a table with health (projects-table): the header, the tabs and the table.
  { name: 'all-projects', server: P, async run(p) {
    // Each row carries its health twice (a hidden copy under the name for narrow tables): wait for the shown one.
    await go(p, plainBase, '/projects', () => p.locator('[data-projects-table] [data-health]:visible').first().waitFor())
    await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const table = await p.locator('[data-projects-table]').boundingBox()
    return { x: main.x, y: main.y, width: main.width, height: Math.min(table.y + table.height - main.y + 56, 640) }
  } },
  // Archived projects are the Projects page's second tab (projects-table D7).
  { name: 'archived-projects', server: P, async run(p) {
    await go(p, plainBase, '/projects', () => p.getByRole('tab', { name: /^Archived/ }).waitFor())
    const tab = p.getByRole('tab', { name: /^Archived/ }); await tab.click(); await p.getByTestId('archived-projects').waitFor()
    await settle(p, 400)
    const main = await p.locator('main').boundingBox()
    const list = await p.getByTestId('archived-projects').boundingBox()
    return { x: main.x, y: main.y, width: main.width, height: list.y + list.height - main.y + 32 }
  } },
  { name: 'members', server: P, async run(p) {
    await go(p, plainBase, '/settings/people/users', () => p.getByRole('heading', { name: 'Users and invitations', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'Users' }); await h.waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 380 }
  } },
  { name: 'rules', server: P, async run(p) { await go(p, plainBase, '/rules', () => p.locator('[data-rule-row]').nth(2).waitFor()); await settle(p, 600) } },
  { name: 'import', card: true, server: P, async run(p) { await go(p, plainBase, '/settings/import', () => p.getByRole('heading', { level: 1 }).first().waitFor()) } },
  // The switch guides (named-importers 7.4): the import preview of each app's real
  // export, from the sanitised fixtures in internal/importer/testdata (and the
  // synthesised ones of more-importers).
  ...[['todoist', 'todoist-backup/backup.zip'], ['things', 'things-db/main.sqlite'], ['ticktick', 'ticktick-csv/backup.csv'], ['linear', 'linear-csv/export.csv'],
    ['google-tasks', 'google-tasks-json/Tasks.json'], ['trello', 'trello-json/board.json'], ['asana', 'asana-csv/export.csv'],
    ['microsoft-todo', 'microsoft-todo-json/todo.json'], ['apple-reminders', 'apple-reminders-json/reminders.json'], ['anydo', 'anydo-json/data.json']].map(([app, fixture]) => (
    { name: `import-${app}`, server: P, async run(p) {
      await go(p, plainBase, '/settings/import', () => p.getByRole('heading', { level: 1 }).first().waitFor())
      // Choosing a file starts the preview by itself and the button turns into "Refresh preview";
      // clicking "Preview" raced that and timed out when the preview won (#924). Wait for the result.
      await p.waitForFunction(() => document.querySelector('#import-file') && !document.querySelector('#import-file').disabled, null, { timeout: 20000 })
      await p.locator('#import-file').setInputFiles(`internal/importer/testdata/${fixture}`)
      const h = p.getByRole('heading', { level: 2, name: /^Preview · / }); await h.waitFor({ timeout: 20000 })
      await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
      const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
      return { x: main.x, y: Math.max(0, top.y - 16), width: main.width, height: 460 }
    } })),
  // In-app assistant (in-app-assistant), against the scripted fake provider.
  { name: 'assistant-chat', card: true, server: 'assistant', async run(p) {
    await ask(p, 'What is due today?', () => p.locator('[data-assistant-panel] li').filter({ hasText: 'Want me to move' }).waitFor({ timeout: 20000 }))
  } },
  { name: 'assistant-review', server: 'assistant', async run(p) {
    await ask(p, 'Move everything overdue to Friday', () => p.locator('[data-assistant-review]').waitFor({ timeout: 20000 }))
  }, async after(p) { await p.locator('[data-assistant-review]').getByRole('button', { name: 'Discard' }).click().catch(() => {}) } },
  // Blocks in an answer (assistant-generative-ui): the day's tasks and the day as planned.
  { name: 'assistant-answers', server: 'assistant', async run(p) {
    await ask(p, 'Plan my day', () => p.locator('[data-assistant-panel] [data-assistant-block="calendar"] [data-agenda-item]').first().waitFor({ timeout: 20000 }))
  } },
  { name: 'assistant-phone', server: 'assistant', phone: true, async run(p) {
    await ask(p, 'Move everything overdue to Friday', () => p.locator('[data-assistant-review]').waitFor({ timeout: 20000 }))
  }, async after(p) { await p.locator('[data-assistant-review]').getByRole('button', { name: 'Discard' }).click().catch(() => {}) } },
  // Workspaces (workspaces): last, because the scene adds a second workspace to the instance.
  { name: 'workspace-switcher', server: P, async run(p) {
    const api = async (method, path, body) => {
      const r = await p.request.fetch(plainBase + path, { method, headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
      if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${await r.text()}`)
      const t = await r.text(); return t ? JSON.parse(t) : null
    }
    // Once for both themes: the second run finds Family there.
    const { workspaces } = await api('GET', '/api/v1/workspaces')
    if (!workspaces.some((w) => w.name === 'Family')) {
      const family = await api('POST', '/api/v1/workspaces', { name: 'Family', color: '#22c55e' })
      await api('POST', `/api/v1/workspaces/${family.id}/members`, { email: 'bob@example.com', role: 'member' })
      const adults = await api('POST', `/api/v1/workspaces/${family.id}/groups`, { name: 'Adults' })
      await api('PUT', `/api/v1/workspaces/${family.id}/groups/${adults.id}/members/${family.ownerId}`)
      const house = await api('POST', '/api/v1/projects', { name: 'House', color: '#f97316', workspace_id: family.id })
      await api('POST', '/api/v1/tasks', { title: 'Fix the gutter', project_id: house.id })
    }
    await go(p, plainBase, '/today', () => p.locator('[data-workspace-trigger]').waitFor())
    await settle(p, 1500)
    await p.locator('[data-workspace-trigger]').click(); const menu = p.getByRole('menu'); await menu.waitFor(); await settle(p, 400)
    const side = await p.locator('[data-sidebar-header]').boundingBox(); const m = await menu.boundingBox()
    return { x: Math.max(0, side.x - 8), y: Math.max(0, side.y - 8), width: Math.max(side.width, m.x + m.width - side.x) + 24, height: m.y + m.height - side.y + 24 }
  }, async after(p) { await p.keyboard.press('Escape') } },
  { name: 'workspaces', server: P, async run(p) { await go(p, plainBase, '/today', () => p.locator('[data-workspace-trigger]').waitFor()) } },
  { name: 'settings-workspaces', server: P, card: true, async run(p) {
    await go(p, plainBase, '/settings/workspaces', () => p.getByRole('heading', { name: 'Workspaces', level: 1 }).waitFor())
    await p.getByRole('button', { name: /^Family/ }).first().click(); await p.getByRole('tab', { name: /^Members/ }).click()
    await p.locator('#workspace-members').waitFor(); await settle(p, 600)
  } },
  // The Features tab of a shared workspace (workspace-feature-switches D5).
  { name: 'workspace-features', server: P, async run(p) {
    // Family keeps its time to itself: Time tracking off, the rest on.
    const head = { Origin: plainBase, 'Content-Type': 'application/json' }
    const { workspaces } = await (await p.request.fetch(plainBase + '/api/v1/workspaces', { headers: head })).json()
    const family = workspaces.find((w) => w.name === 'Family')
    await p.request.fetch(plainBase + `/api/v1/workspaces/${family.id}`, { method: 'PATCH', headers: head, data: JSON.stringify({ features: { 'time-tracking': false } }) })
    await go(p, plainBase, '/settings/workspaces', () => p.getByRole('heading', { name: 'Workspaces', level: 1 }).waitFor())
    await p.getByRole('button', { name: /^Family/ }).first().click(); await p.getByRole('tab', { name: /^Features/ }).click()
    await p.locator('[data-feature-switch="locations"]').waitFor(); await settle(p, 600)
  } },
  // Your look in a workspace (workspace-look D1): Family's General tab with its own dark theme and tab title.
  { name: 'workspace-look', server: P, async run(p) {
    await go(p, plainBase, '/settings/workspaces', () => p.getByRole('heading', { name: 'Workspaces', level: 1 }).waitFor())
    await p.getByRole('button', { name: /^Family/ }).first().click(); await p.getByRole('tab', { name: /^General/ }).click()
    const look = p.locator('#workspace-look'); await look.waitFor()
    await p.locator('#workspace-look-title').fill('Family'); await p.locator('#workspace-look-title').press('Enter'); await p.locator('#workspace-look-title').blur()
    await p.locator('[data-workspace-look-reset]').waitFor(); await look.scrollIntoViewIfNeeded(); await settle(p, 600)
    const b = await look.boundingBox()
    return { x: Math.max(0, b.x - 24), y: Math.max(0, b.y - 24), width: b.width + 48, height: b.height + 48 }
  } },
  // What else it can do (start-guide-discovery D6): a new account's core, the sidebar's "more features" row and its sheet.
  { name: 'what-else', server: P, async run(p) {
    const head = { Origin: plainBase, 'Content-Type': 'application/json' }
    const { workspaces } = await (await p.request.fetch(plainBase + '/api/v1/workspaces', { headers: head })).json()
    const own = workspaces.find((w) => w.default)
    const core = { notes: false, habits: false, 'time-tracking': false, focus: false, routines: false, reviews: false, locations: false }
    await p.request.fetch(plainBase + `/api/v1/workspaces/${own.id}`, { method: 'PATCH', headers: head, data: JSON.stringify({ features: core }) })
    await go(p, plainBase, '/inbox', () => p.locator('[data-more-features-open]').waitFor())
    await p.locator('[data-more-features-open]').click()
    await p.locator('[data-testid="more-features"] [data-feature-line]').first().waitFor(); await settle(p, 600)
  }, async after(p) {
    const head = { Origin: plainBase, 'Content-Type': 'application/json' }
    const { workspaces } = await (await p.request.fetch(plainBase + '/api/v1/workspaces', { headers: head })).json()
    const own = workspaces.find((w) => w.default)
    const all = { notes: true, habits: true, 'time-tracking': true, focus: true, routines: true, reviews: true, locations: true }
    await p.request.fetch(plainBase + `/api/v1/workspaces/${own.id}`, { method: 'PATCH', headers: head, data: JSON.stringify({ features: all }) })
  } },
  // All workspaces (all-workspaces): Today with Personal's and Family's tasks, each chip with its workspace.
  { name: 'all-workspaces', server: P, async run(p) {
    const head = { Origin: plainBase, 'Content-Type': 'application/json' }
    const api = async (method, path, body) => (await p.request.fetch(plainBase + path, { method, headers: head, data: body === undefined ? undefined : JSON.stringify(body) })).json()
    const today = new Date().toISOString().slice(0, 10)
    const { workspaces } = await api('GET', '/api/v1/workspaces')
    const family = workspaces.find((w) => w.name === 'Family')
    // Once for both themes.
    const tasks = await api('GET', '/api/v1/tasks')
    if (!(tasks.tasks ?? tasks).some((t) => t.title === 'Book the dentist')) {
      const projects = await api('GET', '/api/v1/projects')
      const house = (projects.projects ?? projects).find((x) => x.name === 'House')
      await api('POST', '/api/v1/tasks', { title: 'Book the dentist', due: { date: today, time: '09:00' } })
      await api('POST', '/api/v1/tasks', { title: 'Send the slides', due: { date: today } })
      if (house) await api('POST', '/api/v1/tasks', { title: 'Fix the boiler', project_id: house.id, due: { date: today, time: '11:00' } })
      await api('POST', '/api/v1/tasks', { title: 'Take out the bins', workspace_id: family.id, due: { date: today } })
    }
    await go(p, plainBase, '/today', () => p.locator('[data-workspace-trigger]').waitFor())
    await p.locator('[data-workspace-trigger]').click(); await p.locator('[data-workspace-item="*"]').click()
    await p.locator('[data-task-id] [data-workspace="' + family.id + '"]').first().waitFor(); await settle(p, 800)
  }, async after(p) {
    await p.locator('[data-workspace-trigger]').click(); await p.locator('[data-workspace-item]').nth(1).click(); await settle(p, 400)
  } },
  // A reusable list sorting into aisles (reusable-lists): made for these two scenes and
  // deleted after the last one, so no other screenshot shows it.
  { name: 'reusable-list', server: P, async run(p, { ctx }) {
    const id = await groceries(ctx)
    await go(p, plainBase, `/project/${id}`, () => p.getByRole('heading', { level: 1, name: 'Groceries' }).waitFor())
    await unfold(p, p.locator('[data-completed-group] button[aria-expanded]').first()); await p.locator('[data-completed-group] [data-task-id]').first().waitFor()
    await p.mouse.move(700, 120); await settle(p, 500)
  } },
  { name: 'reusable-list-menu', server: P, async run(p, { ctx }) {
    const id = await groceries(ctx)
    await go(p, plainBase, `/project/${id}`, () => p.getByRole('heading', { level: 1, name: 'Groceries' }).waitFor())
    await p.getByRole('button', { name: 'Project menu' }).click(); await p.locator('[data-menu-label="Reusable list…"]').click()
    await p.locator('[data-list-mode]').waitFor(); await p.locator('[data-list-mode]').hover(); await settle(p, 500)
  }, async after(p) {
    await p.keyboard.press('Escape')
  } },
  // Show in Anytime (keep-project-out-of-anytime): the list's menu, the item unchecked.
  { name: 'show-in-anytime', server: P, async run(p, { ctx }) {
    const id = await groceries(ctx)
    await ctx.request.fetch(plainBase + `/api/v1/projects/${id}`, { method: 'PATCH', headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: JSON.stringify({ out_of_anytime: true }) })
    await go(p, plainBase, `/project/${id}`, () => p.getByRole('heading', { level: 1, name: 'Groceries' }).waitFor())
    await p.getByRole('button', { name: 'Project menu' }).click()
    const item = p.locator('[data-menu-label="Show in Anytime"][aria-checked="false"]'); await item.waitFor(); await item.hover(); await settle(p, 500)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // Quantities (reusable-lists "Quantities on list items"): "milk 2 l" brings the
  // ticked "Milk 1 l" back as "Milk 2 l"; ticked again after each theme.
  { name: 'reusable-list-quantities', server: P, async run(p, { ctx }) {
    const id = await groceries(ctx)
    await go(p, plainBase, `/project/${id}`, () => p.getByRole('heading', { level: 1, name: 'Groceries' }).waitFor())
    const qa = p.getByRole('combobox', { name: 'Add a task' }); await qa.click(); await qa.fill('milk 2 l'); await qa.press('Enter')
    await p.getByText('Milk 2 l is back on the list').waitFor(); await p.mouse.move(700, 120); await settle(p, 500)
  }, async after(p, { ctx }) {
    await ctx.request.fetch(plainBase + `/api/v1/tasks/${groceryMilk}`, { method: 'PATCH', headers: { Origin: plainBase, 'Content-Type': 'application/json' }, data: JSON.stringify({ title: 'Milk 1 l', completed_at: Date.now() - 3_600_000 }) })
    if (++groceryShots === 2) await groceries(ctx, true)
  } },
  { name: 'assistant-settings', server: 'assistant', async run(p) {
    await go(p, assistantBase, '/settings/ai/assistant', () => p.getByRole('heading', { name: 'Assistant', level: 1 }).waitFor())
    const h = p.getByRole('heading', { level: 2, name: 'For everyone on this server' }); await h.waitFor(); await p.locator('[data-assistant-owner]').waitFor()
    await h.evaluate((el) => el.scrollIntoView({ block: 'start' })); await settle(p, 400)
    const main = await p.locator('main').boundingBox(); const top = await h.boundingBox()
    return { x: main.x, y: Math.max(0, top.y - 20), width: main.width, height: 560 }
  } },
  // Brief me under Assistant in Today's menu (assistant-in-context), the menu open.
  { name: 'assistant-in-context', server: 'assistant', async run(p) {
    await go(p, assistantBase, '/today', () => p.getByRole('heading', { name: 'Today', level: 1 }).waitFor())
    await p.locator('[data-page-header] button[aria-label="More actions"]').first().click()
    const menu = p.getByRole('menu'); await p.locator('[data-assistant-brief]').waitFor(); await p.mouse.move(2, 2); await settle(p, 500)
    return clipOf(p, menu, 16)
  }, async after(p) { await p.keyboard.press('Escape') } },
  // The owner's switch for the on-device assistant of encrypted accounts (assistant-on-device), not saved.
  { name: 'assistant-device-owner', server: 'assistant', async run(p) {
    await go(p, assistantBase, '/settings/ai/assistant', () => p.getByRole('heading', { name: 'Assistant', level: 1 }).waitFor())
    await p.locator('[data-assistant-owner]').getByRole('button', { name: 'Configure' }).click()
    const group = p.locator('[data-assistant-group="device"]'); await group.waitFor()
    await group.getByLabel('Let encrypted accounts use the assistant from their own device').check()
    await group.getByLabel('Anthropic (Claude)').check()
    await group.getByLabel(/^A model server/).check()
    await group.locator('textarea').fill('http://localhost:11434')
    await group.evaluate((el) => el.scrollIntoView({ block: 'center' })); await settle(p, 400)
    const box = await group.boundingBox()
    return { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: box.width + 48, height: box.height + 48 }
  } },
  // The assistant card's Memory (assistant-memory): three facts added there, cleared after each shot.
  { name: 'assistant-memory', server: 'assistant', async run(p) {
    await go(p, assistantBase, '/settings/ai/routines', () => p.getByRole('heading', { name: 'Routines and memory', level: 1 }).waitFor())
    const group = p.locator('[data-testid="assistant-memory-section"]'); await group.waitFor(); await settle(p, 1500)
    if (await group.locator('[data-memory-text]').count()) await clearMemory(p)
    for (const text of ['Works Monday to Thursday', 'Mornings are for deep work; meetings after 14:00', 'Anna is my manager']) {
      await group.locator('[data-memory-add]').click()
      await group.locator('[data-memory-input]').fill(text); await group.locator('[data-memory-input]').press('Enter')
      await group.locator('[data-memory-text]', { hasText: text }).waitFor()
    }
    await p.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
    await group.evaluate((el) => el.scrollIntoView({ block: 'center' })); await p.mouse.move(2, 2); await settle(p, 600)
    const box = await group.boundingBox()
    return { x: Math.max(0, box.x - 24), y: box.y + 2, width: box.width + 48, height: box.height + 14 }
  }, async after(p) { await clearMemory(p); await settle(p, 2500) } },
]

// ------------------------------------------------------------------ run
if (!only) {
  const size = Math.ceil(shots.length / PARTS)
  only = new Set(shots.slice(size * Number(process.env.PART), size * (Number(process.env.PART) + 1)).map((s) => s.name))
}
const demo = shots.some((s) => s.server === D && want(s.name)) ? await demoState() : null
const plain = shots.some((s) => s.server === P && want(s.name)) || want('signin') ? await plainSetup() : null
const assistant = shots.some((s) => s.server === 'assistant' && want(s.name)) ? await assistantSetup() : null
let failed = 0
for (const shot of shots) {
  if (!want(shot.name)) continue
  for (const theme of shot.store ? [shot.dark ? 'dark' : 'light'] : ['light', 'dark']) {
    const opts = shot.phone ? { viewport: PHONE, deviceScaleFactor: shot.store ? 2.5 : 1.5, isMobile: true, hasTouch: true } : {}
    let extra = {}
    if (shot.server === 'setup') extra.setupBase = await startServer({})
    const storageState = shot.server === D ? demo : shot.server === P ? plain.state : shot.server === 'assistant' ? assistant : undefined
    const ctx = await context(theme, { ...opts, storageState, ...(shot.permissions ? { permissions: shot.permissions } : {}) })
    const p = await ctx.newPage()
    if (MORNING.has(shot.name)) await p.clock.setFixedTime(morning())
    const pageBase = shot.page ? (shot.server === D ? demoBase : plainBase) : null
    try {
      if (pageBase) await taskOpen(p, pageBase, 'page')
      const clip = await shot.run(p, { ctx, home: plain?.home, ...extra })
      const png = await p.screenshot(clip ? { clip } : {})
      if (shot.store) { const wrote = await writeIfChanged(enc, `${STORE}/${shot.store}.png`, png); console.log(`  ${STORE}/${shot.store}.png${wrote ? '' : ' (unchanged)'}`) } else await save(shot.name, theme, png, shot.card)
      if (shot.after) await shot.after(p, { ctx })
    } catch (err) {
      failed++
      console.error(`  ${shot.name}-${theme}: ${err.message.split('\n')[0]}`)
    }
    if (pageBase) await taskOpen(p, pageBase, '').catch(() => {})
    await ctx.close()
  }
}
await browser.close()
stopServers()
console.log(`${failed ? "SHOTS FAILED" : "SHOTS OK"}: ${(bytes / 1024).toFixed(0)} KB rendered, ${kept} unchanged files kept in ${OUT}/`)
process.exit(failed ? 1 : 0)
