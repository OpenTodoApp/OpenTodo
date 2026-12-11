// Accessibility gate (OpenSpec design-system "Accessibility gate on stories"): opens
// every workbench story from the static build in Chromium, in light and then dark, runs
// axe-core with the WCAG 2.2 AA rules and fails on any serious or critical violation,
// naming the story, theme and rule. On the core-screen stories (`Screens/*`) it then
// moves keyboard focus through every focusable element, in light, and fails on one that shows no
// focus ring (design-system "Focus visibility in the accessibility gate"; the audit's
// M8, scripts/ux-audit/audit-measures.mjs).
//
//   cd web && npm run build-storybook && node ../scripts/ui-check/a11y.mjs
//
// Env: STORYBOOK_DIR (default web/storybook-static), ONLY (comma-separated story ids),
// CONCURRENCY (stories checked at once, default 4; a story gets one page, a RELOAD story one per theme),
// SHARD ("i/n": only every n-th story starting at the i-th, so n jobs share the work;
// the Screens stories, which also get the focus walk, are spread over all of them).
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { loadPlaywright, indexEntries, reloadIds, restyle, serveStatic, storyIds, storyPath, waitForStory, watchStory } from './serve.mjs'
import { focusExemptProblems } from './exempt.mjs'
import { focusWalk, installHelpers } from '../ux-audit/audit-measures.mjs'

const repo = fileURLToPath(new URL('../../', import.meta.url))
const root = process.env.STORYBOOK_DIR ?? `${repo}web/storybook-static`
const AXE = readFileSync(createRequire(`${repo}web/package.json`).resolve('axe-core/axe.min.js'), 'utf8')
// The rules the workbench's accessibility panel reads too (web/.storybook/a11y-rules.json).
const RULES = JSON.parse(readFileSync(`${repo}web/.storybook/a11y-rules.json`, 'utf8'))
const TAGS = RULES.tags
// Stories tagged `reload-per-theme` (their story files say why) load fresh for each theme.
const RELOAD = reloadIds(await indexEntries(root))

const { chromium } = await loadPlaywright()
const server = await serveStatic(root)
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const [shard, shards] = (process.env.SHARD ?? '1/1').split('/').map(Number)
if (!(shards >= 1 && shard >= 1 && shard <= shards)) throw new Error(`SHARD must be i/n with 1 <= i <= n, got ${process.env.SHARD}`)
const ids = (await storyIds(root)).filter((id) => !only || only.has(id)).filter((_, i) => i % shards === shard - 1)
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const failures = []
// Elements of the first focus run, each fixed by a follow-up that removes it from the list.
const EXEMPT_FILE = JSON.parse(readFileSync(`${repo}scripts/ux-audit/focus-exempt.json`, 'utf8'))
failures.push(...focusExemptProblems(EXEMPT_FILE))
const FOCUS_EXEMPT = EXEMPT_FILE.elements ?? []
let exempted = 0
const queue = [...ids]
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 4))

// One page per story, as visual.spec.ts does: light is loaded, dark is set in place (restyle),
// and the stories in RELOAD get a fresh load for every theme instead.
async function check(id) {
  let page = null
  for (const theme of ['light', 'dark']) {
    if (!(page = await show(page, id, theme))) return
    const violations = await page.evaluate(async ({ tags, impacts }) => {
      // The only axe pass on the page: storyPath keeps the a11y addon's own pass off.
      // eslint-disable-next-line no-undef
      const r = await axe.run('#storybook-root', { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })
      return r.violations.filter((v) => impacts.includes(v.impact))
        .map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')})`)
    }, { tags: TAGS, impacts: RULES.impacts })
    for (const v of violations) failures.push(`${id} [${theme}]: ${v}`)
  }
  // The focus walk runs once, in light: no focus style has a dark-only outline, ring or shadow
  // today, so dark adds nothing to it. The ring's colour against each surface, in every theme,
  // is the token contrast test's (web/src/ui/tokens/pairs.ts, focus); axe does not focus.
  if (id.startsWith('screens-')) {
    if (!(page = await show(page, id, 'light'))) return
    await installHelpers(page)
    for (const f of await focusWalk(page)) {
      if (FOCUS_EXEMPT.some((e) => f.element.startsWith(e))) { exempted++; continue }
      failures.push(`${id} [light]: focus without the ring: ${f.element}`)
    }
  }
  await page.close()
}

// The story in `theme`, settled: in place on `page`, or on a new page. Null (with the failure
// noted) when it does not render.
async function show(page, id, theme) {
  if (page && !RELOAD.has(id)) {
    const done = await restyle(page, theme).then(() => true, () => false)
    if (!done) { failures.push(`${id} [${theme}]: the story did not render the ${theme} theme in place`); await page.close(); return null }
  } else {
    await page?.close()
    page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    await watchStory(page)
    // A story whose root stays empty is loaded once more, on a busy runner the first load can
    // miss its chunk (seen three times in the merge queue on shard 2, never locally); a second
    // empty root is reported with the story's id instead of ending the whole check unnamed.
    let shown = false
    for (let attempt = 1; attempt <= 2 && !shown; attempt++) {
      await page.goto(`${server.url}${storyPath(id, `theme:${theme}`)}`)
      // The second load waits longer: a heavy story (a habit's year, 53 weeks of check-ins seeded first) can take over 15 s on a busy runner.
      shown = await page.waitForFunction(() => document.querySelector('#storybook-root')?.childElementCount > 0, null, { timeout: attempt === 1 ? 15000 : 45000 }).then(() => true, () => false)
    }
    if (!shown) { failures.push(`${id} [${theme}]: the story rendered nothing in 15 s, then in 45 s`); await page.close(); return null }
    // A story that changes a control's colour once its data arrives (the review's "Finish
    // review" turns primary when every step is done), or a theme set in place, is mid-transition
    // for 120 ms; axe would then measure a blended background and report a contrast violation
    // that no person can see. Finish every transition before measuring.
    await page.addStyleTag({ content: '*, *::before, *::after { transition-duration: 0s !important; animation-duration: 0s !important; }' })
    await page.addScriptTag({ content: AXE })
  }
  // Measure the story once it has finished loading (its live queries answered, its scripted
  // state in place), as visual.spec.ts captures it.
  const unsettled = await waitForStory(page).then(() => null, (e) => e.message)
  if (unsettled) { failures.push(`${id} [${theme}]: ${unsettled}`); await page.close(); return null }
  return page
}

// A few pages at once: each check is mostly waiting on the browser, and the stories are independent.
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) await check(next)
}))
failures.sort()

await browser.close()
server.close()
if (failures.length) {
  console.error(`UI a11y check: ${failures.length} problem(s)\n${failures.map((f) => `  - ${f}`).join('\n')}`)
  process.exit(1)
}
console.log(`UI a11y check${shards > 1 ? ` (shard ${shard}/${shards})` : ''}: ${ids.length} stories × 2 themes, no ${RULES.impacts.join(' or ')} violations; focus ring on every element of the Screens stories (${exempted} exempted; ${FOCUS_EXEMPT.length} listed in scripts/ux-audit/focus-exempt.json, max ${EXEMPT_FILE.max ?? 'unset'})`)
