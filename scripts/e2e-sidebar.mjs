// End-to-end check of the sidebar on short screens (OpenSpec change sidebar-small-screens,
// GitHub issue 2193) against a running server with a FRESH data directory: with every
// destination promoted, favourites pinned, labels, saved views and many projects, the
// last project and the last favourite can be scrolled to and clicked, the footer stays
// on screen and the page itself never scrolls, as a desktop column (1024×600, 800×500,
// 1280×720) and as the phone drawer (512×1036, 390×640).
// Resolve Playwright locally (npm i / npx -p) or from a global install (npm i -g playwright).
const { chromium } = await import('playwright').catch(async () => {
  const { createRequire } = await import('node:module')
  const { execSync } = await import('node:child_process')
  return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')
})

const base = process.env.OPENTODO_URL ?? 'http://127.0.0.1:8080'
const shots = process.argv[2] ?? null
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const failures = []
const step = (s) => console.log('·', s)

const ctx = await browser.newContext()
const call = async (method, path, body) => {
  const r = await ctx.request.fetch(base + path, { method, headers: { Origin: base, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()} ${text}`)
  return text ? JSON.parse(text) : null
}

step('seed: 14 projects, 5 labels, 5 saved views, every destination promoted, favourites pinned')
await call('POST', '/api/v1/auth/register', { email: 'ada@example.com', name: 'Ada', password: 'correct horse battery staple' })
const projects = []
for (let i = 1; i <= 14; i++) projects.push((await call('POST', '/api/v1/projects', { name: `Project ${i}` })).id)
const labels = []
for (let i = 1; i <= 5; i++) labels.push((await call('POST', '/api/v1/labels', { name: `label${i}` })).id)
for (let i = 1; i <= 5; i++) await call('POST', '/api/v1/views', { name: `View ${i}`, query: 'p1', pinned: true, position: i })
const ts = Date.now()
const pref = (field, value, n) => ({ id: `e2e-sidebar-${field}-${ts}`, entity: 'user_prefs', entityId: 'me', field, value, ts: ts + n, device: 'e2e-sidebar' })
await call('POST', '/api/v1/sync', { device: 'e2e-sidebar', cursor: 0, ops: [
  pref('sidebar_destinations', 'loop,next,waiting,anytime,someday,assigned,completed,feed,trash,filter,focus,habits', 1),
  pref('favourites', [...projects.slice(0, 4).map((id) => `project:${id}`), `label:${labels[0]}`].join(','), 2),
  // The welcome note and the first-run card are already behind this account, so nothing covers the sidebar.
  pref('welcome', 'seen', 3),
  pref('first_run', 'done', 4),
] })

for (const [width, height] of [[1024, 600], [800, 500], [1280, 720], [512, 1036], [390, 640]]) {
  const at = `${width}×${height}`
  step(`sidebar at ${at}`)
  const page = await ctx.newPage()
  await page.setViewportSize({ width, height })
  await page.goto(`${base}/today`)
  await page.locator('[data-sidebar-scroll] [data-sidebar-group="Projects"] [data-sidebar-item]').first().waitFor({ state: 'attached', timeout: 15000 })
  if (width < 768) {
    await page.locator('[data-phone-header] button[aria-label="Open menu"]').first().click()
    // The drawer has slid in and nothing in it still moves.
    await page.waitForFunction(() => {
      const aside = document.querySelector('aside[data-sidebar]')
      return !!aside && Math.abs(aside.getBoundingClientRect().left) < 1 && aside.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')
    })
  }
  for (const [what, item] of [
    ['the last project', page.locator('aside[data-sidebar] [data-sidebar-group="Projects"]').getByRole('button', { name: 'Project 14', exact: true })],
    ['the last favourite', page.locator('aside[data-sidebar] [data-sidebar-group="Favourites"] [data-sidebar-item]').last()],
  ]) {
    // Into the middle of the scroller, as a person scrolls to it: not under a sticky group header.
    await item.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = await item.boundingBox()
    const scroller = await page.locator('[data-sidebar-scroll]').boundingBox()
    if (!box || !scroller) { failures.push(`${at}: ${what} has no box`); continue }
    if (scroller.height < 120) failures.push(`${at}: the sidebar's scroller is ${Math.round(scroller.height)} px tall`)
    // Clickable where it is: the row itself, not a header or the footer, under its centre.
    const hit = await item.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + Math.min(24, r.width / 2), r.top + r.height / 2)
      return !!top && el.contains(top) ? true : (top ? top.outerHTML.slice(0, 160) : 'nothing')
    })
    if (hit !== true) failures.push(`${at}: ${what} cannot be scrolled to and clicked (row at ${Math.round(box.y)}–${Math.round(box.y + box.height)}, scroller ${Math.round(scroller.y)}–${Math.round(scroller.y + scroller.height)}): ${hit}`)
  }
  const frame = await page.evaluate(() => {
    const footer = document.querySelector('[data-sidebar-footer]')?.getBoundingClientRect()
    return { footerIn: !!footer && footer.top >= 0 && footer.bottom <= window.innerHeight + 1, pageScroll: document.scrollingElement.scrollTop }
  })
  if (!frame.footerIn) failures.push(`${at}: the sidebar's footer is off screen`)
  if (frame.pageScroll !== 0) failures.push(`${at}: the page scrolled by ${frame.pageScroll} px`)
  if (shots) await page.screenshot({ path: `${shots}/sidebar-${width}x${height}.png` })
  await page.close()
}

await browser.close()
if (failures.length) {
  console.error('FAIL\n' + failures.map((f) => `  - ${f}`).join('\n'))
  process.exit(1)
}
console.log('OK: sidebar short screens')
