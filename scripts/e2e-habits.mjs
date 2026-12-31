// End-to-end check of Habits (OpenSpec change habits-home) against a running server
// with a FRESH data directory: a new account sees nothing about habits; turning on
// Track as a habit on "Run" turns Habits on with one message, and Today then shows
// Run in its Habits strip, not as a row; the Habits screen checks it in, and the
// "How did it go?" line (habit-notes, on a habit that asks for it) opens without
// taking focus and saves a note.
// See scripts/README.md.
import { launch, loadPlaywright, serverFromEnv } from './lib/harness.mjs'
import { allFeaturesOn, caller } from './lib/features.mjs'
const pw = await loadPlaywright()

// A fresh server of its own, or OPENTODO_URL (scripts/lib/harness.mjs).
const { base } = await serverFromEnv({ output: 'on-failure' })
const browser = await launch(pw)
const errors = []
const step = (s) => console.log('·', s)
const assert = (c, msg) => { if (!c) throw new Error('ASSERT: ' + msg) }
const now = new Date()
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } })
const page = await ctx.newPage()
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errors.push(`console: ${m.text()}`) })
const api = ctx.request
let r = await api.post(`${base}/api/v1/auth/register`, { data: { email: 'ada@example.com', name: 'Ada', password: 'correct horse battery staple' } })
assert(r.status() === 201, 'register ' + r.status())
await allFeaturesOn(caller(api, base))
r = await api.post(`${base}/api/v1/tasks`, { data: { title: 'Run', recurrence: 'every day', due: { date: TODAY } } })
assert(r.ok(), 'task ' + r.status())
const run = (await r.json()).id

try {
  step('a new account sees nothing about habits')
  await page.goto(`${base}/today`)
  await page.getByText('Run').first().waitFor()
  assert(await page.locator('[data-today-habits]').count() === 0, 'no strip before Habits is on')
  await page.goto(`${base}/habits`)
  await page.locator('[data-habits-off]').waitFor()

  step('Turned on by using it: Track as a habit on Run')
  await page.goto(`${base}/task/${run}`)
  await page.getByRole('button', { name: /every day/ }).first().click()
  const editor = page.getByRole('dialog', { name: 'When' })
  await editor.waitFor()
  await editor.getByRole('switch', { name: /Track as a habit/ }).click()
  await editor.locator('[data-habits-turned-on]').waitFor()
  await page.keyboard.press('Escape')

  step('Today shows Run in the strip, not as a row')
  await page.goto(`${base}/today`)
  await page.locator(`[data-strip-chip="${run}"]`).waitFor()
  assert(await page.locator(`[data-task-id="${run}"]`).count() === 0, 'Run is not a Today row')

  step('the Habits screen checks Run in with Space')
  // Since habit-note-ask a habit asks "How did it go?" only when it chooses to.
  r = await api.patch(`${base}/api/v1/tasks/${run}`, { data: { habit_ask_note: true } })
  assert(r.ok(), 'ask note ' + r.status())
  await page.goto(`${base}/habits`)
  const row = page.locator(`[data-habit-row="${run}"]`)
  await row.waitFor()
  await row.focus()
  await page.keyboard.press('Space')
  await page.locator(`[data-check-in="${run}"][data-kept]`).waitFor()

  step('"How did it go?" opens without taking focus; Tab reaches it, Enter saves the note (habit-notes)')
  const noteLine = row.locator('[data-note-line]')
  await noteLine.waitFor()
  assert(await row.evaluate((el) => document.activeElement === el), 'focus stays on the row')
  for (let i = 0; i < 8 && !(await noteLine.evaluate((el) => document.activeElement === el)); i++) await page.keyboard.press('Tab')
  assert(await noteLine.evaluate((el) => document.activeElement === el), 'Tab reaches the line')
  await page.keyboard.type('5k, knee a bit sore')
  await page.keyboard.press('Enter')
  await row.locator(`[data-note-mark="${TODAY}"]`).first().waitFor()
  assert(await row.evaluate((el) => document.activeElement === el || el.contains(document.activeElement) || document.activeElement === document.body), 'focus stays in the list')
  assert(errors.length === 0, errors.join('\n'))
  console.log('e2e-habits: ok')
} finally {
  await browser.close()
}
