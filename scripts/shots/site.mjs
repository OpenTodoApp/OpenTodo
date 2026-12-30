// Captures the website's product screenshots (docs/screenshots/site/*.webp, shipped in the
// site bundle as `shots/`) from the sample account (OpenSpec change one-sample-account):
// cmd/sampleseed writes Alex Demo and Sam Rivera into a fresh data directory, a throwaway
// server from bin/opentodo (OPENTODO_BIN) runs on it, and only the server settings the
// sample account has no use for elsewhere (CalDAV, webhooks, tokens, backups) are added here.
//
//   make shots SET=site              (ONLY=name,name: a subset)
//
// Not run on its own: `scripts/shot.mjs` is the one screenshot command. A shot that looks the
// same as the file already there is not rewritten (scripts/same-image.mjs).
// Environment: CHROMIUM_PATH (optional), OPENTODO_BIN (default bin/opentodo).
const { chromium } = await import('playwright').catch(async () => {
  const { createRequire } = await import('node:module')
  const { execSync } = await import('node:child_process')
  return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')
})
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeIfChanged } from '../same-image.mjs'
import { startFakeLLM } from '../fake-llm.mjs'
import { chooseProjectLayout, startServer } from '../lib/harness.mjs'

const webpDir = 'docs/screenshots/site'
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
mkdirSync(webpDir, { recursive: true })

// The sample account, seeded straight into the database before the server starts.
const dataDir = mkdtempSync(join(tmpdir(), 'opentodo-site-'))
// It is dated from 08:40 UTC today, the browser's moment below (or from now, before that hour),
// so nothing seeded happened after the moment the pictures show.
const today = new Date().toISOString().slice(0, 10)
const seedAt = new Date(Math.min(Date.now(), Date.parse(`${today}T08:40:00Z`))).toISOString().replace(/\.\d+Z$/, 'Z')
execFileSync('go', ['run', './cmd/sampleseed', '-data', dataDir, '-now', seedAt], { stdio: ['ignore', 'ignore', 'inherit'] })
const sample = JSON.parse(readFileSync(join(dataDir, 'sample.json'), 'utf8'))
const server = await startServer({ dataDir, output: 'on-failure' })
const base = server.base
const PASSWORD = sample.phrase
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
// Every shot shows the same moment, 08:40 (UTC) today, the moment the sample data is dated from.
const DAY = 864e5
const now = new Date()
const anchor = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
const at = (n, hhmm) => new Date(`${new Date(anchor + n * DAY).toISOString().slice(0, 10)}T${hhmm}:00Z`).getTime()
const NOW = at(0, '08:40')
const mk = async (o = {}, time = NOW) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, colorScheme: 'light', timezoneId: 'UTC', locale: 'en-GB', ...o })
  await c.addInitScript(() => { try { localStorage.setItem('opentodo.swipe-cue', '1') } catch {} })  // no first-run swipe hint on phone shots
  await c.clock.setFixedTime(time)
  // The owner's "Set up the assistant" line on Today (assistant-skills) is off-topic in product shots.
  await c.addInitScript(() => {
    const hide = () => { const st = document.createElement('style'); st.textContent = '[data-ask-hint]{display:none!important}'; document.head.append(st) }
    if (document.head) hide(); else document.addEventListener('DOMContentLoaded', hide)
  })
  return c
}
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const row = (p, title) => p.getByRole('button', { name: new RegExp('^' + esc(title)) }).first()
const detail = (p) => p.locator('[data-detail-for]')
const settle = (p, ms = 500) => p.waitForTimeout(ms)

// ------------------------------------------------------------------ encoder
// Chromium encodes WebP through a canvas, so no image tooling is needed.
const enc = await (await browser.newContext()).newPage()
async function save(name, png) {
  const b64 = await enc.evaluate(async (src) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode()
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
    c.getContext('2d').drawImage(img, 0, 0)
    return c.toDataURL('image/webp', 0.78).split(',')[1]
  }, png.toString('base64'))
  const wrote = await writeIfChanged(enc, `${webpDir}/${name}.webp`, Buffer.from(b64, 'base64'))
  console.log('  shot', name, wrote ? '' : '(unchanged)')
}
const want = (name) => !only || only.has(name)
const shot = async (p, name, opts = {}) => { if (want(name)) await save(name, await p.screenshot(opts)) }

// ------------------------------------------------------------------ accounts
async function api(ctx, method, path, body) {
  const r = await ctx.request.fetch(base + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${text}`)
  return text ? JSON.parse(text) : null
}
async function signIn(page, email) {
  await page.goto(base)
  await page.getByLabel('Email').fill(email); await page.getByLabel(/Password/).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  // A phone shows the add button; quick add opens from it.
  await page.getByRole('combobox', { name: 'Add a task' }).or(page.locator('[data-add-button]')).first().waitFor({ timeout: 15000 })
}


const ctx = await mk(); const page = await ctx.newPage()
await signIn(page, sample.email)
const A = (m, p, b) => api(ctx, m, p, b)
const id = sample.ids
const home = { id: id.home }
const launch = { id: id.launch }
const work = { id: id.work }
// The bell shows once a notification has reached the device (bell-when-needed): Sam mentions Alex
// through the API, as a person would, so the notifications shot has one.
{
  const sam = await browser.newContext()
  await api(sam, 'POST', '/api/v1/auth/login', { email: sample.memberEmail, password: PASSWORD })
  await api(sam, 'POST', `/api/v1/tasks/${id.paint}/comments`, { body: '@Alex Demo the samples are on the hall table.', mentions: [sample.owner] })
  await sam.close()
}

// Server settings: CalDAV, MCP, a webhook, an app password, backups
await A('PUT', '/api/v1/settings/caldav', { enabled: true }).catch((e) => console.log('  caldav:', e.message))
await A('PUT', '/api/v1/settings/mcp', { enabled: true }).catch((e) => console.log('  mcp:', e.message))
await A('POST', '/api/v1/app-passwords', { name: 'iPhone Reminders' }).catch((e) => console.log('  app password:', e.message))
await A('POST', '/api/v1/webhooks', { url: 'https://ha.example.com/api/webhook/opentodo', events: ['task.completed', 'task.created'] }).catch((e) => console.log('  webhook:', e.message))
await A('POST', '/api/v1/webhooks', { url: 'https://n8n.example.com/webhook/tasks', events: ['task.created'], projectId: work.id }).catch((e) => console.log('  webhook:', e.message))
await A('POST', '/api/v1/tokens', { name: 'Claude Desktop (MCP)', scope: 'read' }).catch((e) => console.log('  token:', e.message))
await A('POST', '/api/v1/tokens', { name: 'laptop CLI' }).catch((e) => console.log('  token:', e.message))
await A('PUT', '/api/v1/backups/settings', { settings: { destination: 'local', local: { dir: '' }, schedule: { frequency: 'daily', time: '03:00', weekday: 0 }, retention: { keepLast: 7, maxAgeDays: 0 }, compress: true } }).catch((e) => console.log('  backups:', e.message))
await A('POST', '/api/v1/backups/run').catch((e) => console.log('  backup run:', e.message))
await A('GET', '/api/v1/email-inbox').catch(() => {})


console.log('· server settings added')

// Reload so the device pulls everything.
await page.reload(); await row(page, 'Renew passport').waitFor({ timeout: 20000 }).catch(() => {})
await settle(page, 1500)

// ------------------------------------------------------------------ helpers
// The pointer rests on the content, so no tooltip (the bell's sync status) stays open from an earlier click.
const go = async (p, path, ready) => { await p.goto(base + path); if (ready) await ready(); await p.mouse.move(900, 450).catch(() => {}); await settle(p, 700) }
// Scroll the settings page so the section headed `name` sits at the top of the viewport.
async function toSection(p, name) {
  const h = p.getByRole('heading', { level: 2, name, exact: true }).first()
  await h.waitFor()
  await h.evaluate((el) => {
    let sc = el.parentElement
    while (sc && !(sc.scrollHeight > sc.clientHeight && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
    const target = sc ?? document.scrollingElement
    target.scrollTop += el.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0) - 24
  })
  await settle(p, 300)
}
const openTask = async (p, title) => { await row(p, title).press('Enter'); await detail(p).waitFor(); await settle(p, 400) }

// ------------------------------------------------------------------ shots
console.log('· capturing')
await go(page, '/today', () => page.getByRole('heading', { name: 'Earlier' }).waitFor())
await shot(page, 'today')

// Natural-language quick add: chips under the input as you type
const qa = page.getByRole('combobox', { name: 'Add a task' })
await qa.click(); await qa.pressSequentially('Call Sarah about the offsite next Wed at 3pm #Work @call p1 30m', { delay: 8 })
await settle(page, 500); await shot(page, 'quick-add')
await qa.fill(''); await page.keyboard.press('Escape')

await go(page, '/upcoming', () => page.getByRole('heading', { name: 'Tomorrow' }).first().waitFor())
await shot(page, 'upcoming')

// Project list with sections and the detail panel (subtasks, labels, reminders)
await go(page, `/project/${home.id}`, () => row(page, 'Get three quotes for the kitchen').waitFor())
await openTask(page, 'Get three quotes for the kitchen')
await shot(page, 'project')
// Same panel, scrolled to the conversation (comments, replies, @mentions)
await detail(page).getByLabel('Comments and activity').first().scrollIntoViewIfNeeded().catch(() => {})
await settle(page, 400); await shot(page, 'comments')
// History of a task: changes from the op log with restore
await page.keyboard.press('Escape')
await go(page, `/project/${launch.id}`, () => row(page, 'Launch email sequence').waitFor())
await openTask(page, 'Launch email sequence')
// Version history is a dialog from the task's actions menu (task-panel-timeline D4).
await detail(page).getByRole('button', { name: 'Task actions' }).first().click()
await page.locator('[data-open-history]').click()
await page.locator('[data-task-dialog="history"]').waitFor(); await settle(page, 800)
await shot(page, 'history')
await page.keyboard.press('Escape')

// Share dialog with roles
await go(page, `/project/${home.id}`, () => row(page, 'Order new taps').waitFor())
await page.getByRole('button', { name: /^Share/ }).first().click()
await page.getByRole('dialog', { name: /Share/ }).waitFor(); await settle(page, 600)
await shot(page, 'share')
await page.keyboard.press('Escape')

// Board view (sections as columns) with a card mid-drag
await go(page, `/project/${launch.id}`, () => row(page, 'Pricing page copy').waitFor())
await chooseProjectLayout(page, 'Board')
await settle(page, 600); await shot(page, 'board')  // drag-and-drop reorders cards and moves them between columns
await chooseProjectLayout(page, 'List').catch(() => {})

// Time blocking
await go(page, '/week', () => page.getByRole('button', { name: 'Week' }).first().waitFor())
await page.getByRole('button', { name: 'Hide task list' }).click().catch(() => {})
await settle(page, 400); await shot(page, 'week')
await page.getByRole('button', { name: /Show task list/ }).click().catch(() => {})

// Filters and saved views
await go(page, '/views/new', () => page.getByLabel('Filter query').waitFor())
await page.getByLabel('Filter query').fill('(@call | @errand) & due <= 7 days')
await page.getByLabel('Filter query').press('Enter'); await settle(page, 600)
await shot(page, 'filter')
const dash = (await A('GET', '/api/v1/views')).views.find((v) => v.kind === 'dashboard')
await go(page, `/view/${dash.id}`); await settle(page, 600)
await shot(page, 'dashboard')

// Activity feed, notifications, trash
await go(page, '/updates', () => page.getByRole('heading', { name: 'Updates' }).waitFor())
await shot(page, 'feed')
await go(page, '/today', () => page.getByRole('heading', { name: 'Earlier' }).waitFor())
await page.getByRole('button', { name: /^Notifications/ }).click()
await page.getByRole('dialog', { name: 'Notifications' }).waitFor(); await settle(page, 500)
await shot(page, 'notifications')
await page.keyboard.press('Escape')
await go(page, '/trash', () => page.getByRole('heading', { name: 'Trash', exact: true }).waitFor())
await shot(page, 'trash')

// The assistant page (assistant-surface) with a scripted answer: the "compatible endpoint"
// is the fake in scripts/fake-llm.mjs on this machine, so no provider is called.
if (want('assistant')) {
  const llm = await startFakeLLM(18099)
  try {
    await A('PUT', '/api/v1/settings/assistant', { enabled: true, default_provider: 'compatible', allow_private_endpoint: true,
      providers: { compatible: { enabled: true, model: 'llama3.1', base_url: 'http://127.0.0.1:18099/v1' } } })
    await A('PUT', '/api/v1/me/assistant', { consent: true, provider: 'compatible' })
    // The model's tools read the server's own today, which is before the shots' fixed moment; two
    // tasks due on the server's today give it something to answer with, and are deleted after the shot.
    const real = new Date().toISOString().slice(0, 10)
    const asked = [await A('POST', '/api/v1/tasks', { title: 'Renew passport', due: { date: real }, priority: 2 }),
      await A('POST', '/api/v1/tasks', { title: 'Call the plumber about the leak', due: { date: real } })]
    await go(page, '/ask', () => page.locator('[data-assistant-composer]').waitFor())
    await page.locator('[data-assistant-composer]').fill('What is due today?'); await page.keyboard.press('Enter')
    await page.getByText(/Want me to move|Nothing is due today/).first().waitFor({ timeout: 20000 })
    await page.mouse.move(1000, 400); await settle(page, 800)
    await shot(page, 'assistant')
    for (const t of asked) await A('DELETE', `/api/v1/tasks/${t.id}`).catch(() => {})
  } catch (e) {
    console.log('  assistant:', e.message)
  } finally { llm.close() }
}

// Keyboard help
await go(page, '/today', () => page.getByRole('heading', { name: 'Earlier' }).waitFor())
await page.keyboard.press('?'); await page.getByText('Keyboard shortcuts').first().waitFor(); await settle(page, 400)
await shot(page, 'shortcuts')
await page.keyboard.press('Escape')

// In-app Help: the user guide of this version, searchable and offline
await go(page, '/help/tasks-and-projects', () => page.getByRole('heading', { level: 1, name: 'Tasks and projects' }).first().waitFor())
await shot(page, 'help')

// Settings: each section has its own page (settings-navigation)
// Legacy section ids open their section at the moved rows (settings-navigation).
await go(page, '/settings/security', () => page.getByRole('heading', { name: 'Two-factor authentication', level: 2 }).first().waitFor()).catch((e) => console.log('  2fa page:', e.message))
await page.getByRole('button', { name: 'Set up two-factor authentication' }).click().catch((e) => console.log('  2fa:', e.message))
await settle(page, 800)
await go(page, '/settings/general/keyboard', () => page.getByRole('heading', { name: 'Keyboard', level: 2 }).first().waitFor()).catch((e) => console.log('  keyboard page:', e.message))
await page.getByLabel(/Vim keybindings/).check().catch((e) => console.log('  vim:', e.message))
for (const [section, heading, name] of [
  ['account/security', 'Two-factor authentication', 'settings-security'], ['account/encryption', 'End-to-end encryption', 'settings-encryption'],
  ['general/keyboard', 'Keyboard', 'settings-keyboard'], ['people/users', 'Users', 'settings-users'], ['people/sso', 'Single sign-on', 'settings-sso'],
  ['integrations/caldav', 'Calendar apps (CalDAV)', 'settings-caldav'], ['integrations/webhooks', 'Webhooks', 'settings-webhooks'],
  ['capture/email', 'Email to task', 'settings-email'], ['server/backups', 'Backups', 'settings-backups'], ['ai/apps', 'AI apps', 'settings-ai'],
]) {
  if (!want(name)) continue
  try {
    await go(page, `/settings/${section}`, () => page.getByRole('heading', { level: 2, name: heading, exact: true }).first().waitFor())
    await toSection(page, heading)
    await shot(page, name)
  } catch (e) {
    console.log(`  ${name}: ${e.message}`)
  }
}

// Voice capture asks once, with its privacy statement
if (want('settings-voice')) {
  await go(page, '/settings/capture/voice', () => page.getByRole('heading', { level: 2, name: 'Voice capture', exact: true }).first().waitFor())
  await toSection(page, 'Voice capture')
  await page.getByLabel(/Dictate tasks into quick add/).click()
  await page.getByRole('dialog').filter({ hasText: 'Turn on voice capture?' }).waitFor({ timeout: 5000 }).catch((e) => console.log('  voice:', e.message))
  await settle(page, 300); await shot(page, 'settings-voice')
  await page.getByRole('button', { name: 'Turn on', exact: true }).last().click().catch(() => {})
}

// Dark mode, desktop and phone
const dark = await mk({ colorScheme: 'dark' }); const dp = await dark.newPage()
await signIn(dp, sample.email)
await go(dp, '/today', () => dp.getByRole('heading', { name: 'Earlier' }).waitFor())
await shot(dp, 'today-dark')
const phone = await mk({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', isMobile: true, hasTouch: true }); const mp = await phone.newPage()
await signIn(mp, sample.email)
await go(mp, '/today', () => mp.getByRole('heading', { name: 'Earlier' }).waitFor())
await shot(mp, 'mobile-dark')
await openTask(mp, 'Get three quotes for the kitchen')
await shot(mp, 'mobile-detail')

// Reminders: fifty minutes later the 09:30 reminder fires on this device
const later = await mk({}, at(0, '09:31')); const rp = await later.newPage()
await signIn(rp, sample.email)
await go(rp, `/project/${home.id}`, () => row(rp, 'Get three quotes for the kitchen').waitFor())
await openTask(rp, 'Get three quotes for the kitchen')
await detail(rp).getByLabel('Reminders').first().scrollIntoViewIfNeeded().catch(() => {})
await rp.getByRole('button', { name: 'Tomorrow 09:00' }).first().waitFor({ timeout: 10000 }).catch(() => console.log('  no reminder toast'))
await settle(rp, 500); await shot(rp, 'reminders')

await browser.close()
await server.stop()
rmSync(dataDir, { recursive: true, force: true })
console.log('SHOTS OK')

