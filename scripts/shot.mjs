// Photograph screens of a running preview (OpenSpec change ui-workbench): `make shots`.
// Needs `make preview` running in another shell (it writes preview/state.json).
//
//   SET=pr               a set of screens instead of SCREENS: pr, the core screens a pull request
//                        attaches before and after
//   SET=docs             the user guide's pictures (docs/images) and F-Droid's (stores), from the
//                        sample account on throwaway servers of its own (scripts/shots/docs.mjs;
//                        OPENTODO_BIN, default bin/opentodo; ONLY=name,name for a subset); no preview needed
//   SET=stores           F-Droid's phone screenshots only (fastlane/…/phoneScreenshots)
//   SET=site             the website's product pictures (docs/screenshots/site), from the sample
//                        account on a throwaway server of its own (scripts/shots/site.mjs; ONLY=…)
//   SCREENS=today,inbox:task-detail,/settings/you
//       a layout-check screen name (scripts/ux-audit/layout-screens.mjs), a screen and one
//       of its overlays as screen:overlay, or any path of the app
//   WIDTHS=1280,390      (default) viewport widths; below 768 px is a touch phone
//   THEMES=light,dark    (default)
//   OUT=shots            (default) where the PNGs go, as <screen>[-<overlay>]-<width>-<theme>.png
//   FULL=1               the whole page instead of the viewport
//   FRAMED=64            in a stand-in for the Android app's native frame (native-chrome-
//                        android): no web tab bar, 64 px kept for the app's own
//   LIST=1               print the screen and overlay names and exit
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadPlaywright } from './lib/harness.mjs'
import { OVERLAYS, chooseLayout, openScreen, screens } from './ux-audit/layout-screens.mjs'

// The docs, stores and site sets start their own servers with the sample account, so they run
// without a preview. The stores set is the docs scenes F-Droid shows.
if (process.env.SET === 'site') {
  const { spawnSync } = await import('node:child_process')
  const run = spawnSync(process.execPath, ['scripts/shots/site.mjs'], { stdio: 'inherit' })
  process.exit(run.status ?? 1)
}
if (process.env.SET === 'docs' || process.env.SET === 'stores') {
  const { spawnSync } = await import('node:child_process')
  const only = process.env.ONLY ?? (process.env.SET === 'stores' ? 'store-today,store-upcoming-dark,store-menu' : '')
  const run = spawnSync(process.execPath, ['scripts/shots/docs.mjs', ...(only ? [only] : [])], { stdio: 'inherit' })
  process.exit(run.status ?? 1)
}

let state
try { state = JSON.parse(readFileSync('preview/state.json', 'utf8')) } catch {
  console.error('No preview/state.json: start `make preview` in another shell first.')
  process.exit(1)
}
const all = screens(state, state.base)
if (process.env.LIST) {
  for (const s of all) console.log(s.name + (s.overlays?.length ? `  (overlays: ${s.overlays.join(', ')})` : ''))
  process.exit(0)
}

const list = (v, d) => (v ?? d).split(',').map((x) => x.trim()).filter(Boolean)
// The sets of pictures (one-sample-account): `pr`, the core screens every change to
// web/src/app attaches before and after.
const SETS = {
  pr: 'inbox,today,upcoming,project,board,day,week,month,plan,quarter,today:task-detail,today:quick-add,settings,settings-appearance,help',
}
if (process.env.SET && !SETS[process.env.SET]) throw new Error(`Unknown set "${process.env.SET}" (sets: ${Object.keys(SETS).join(', ')})`)
const wanted = list(process.env.SCREENS, SETS[process.env.SET] ?? 'today')
const widths = list(process.env.WIDTHS, '1280,390').map(Number)
const themes = list(process.env.THEMES, 'light,dark')
const OUT = process.env.OUT ?? 'shots'
const HEIGHT = (w) => (w < 768 ? 844 : w < 1280 ? 1024 : 800)
// A stand-in shell on bridge version 2 that lists `frame`, and answers `ready` with the frame on.
const framed = (insetBottom) => {
  const port = { onmessage: null, postMessage(json) {
    const m = JSON.parse(json)
    if (m.kind === 'event' && m.name === 'ready') setTimeout(() => port.onmessage?.({ data: JSON.stringify({ v: 2, id: 'frame', kind: 'event', name: 'frame', data: { setting: true, hosted: true, insetBottom } }) }), 0)
  } }
  window.opentodoShell = { bridge: 1, platform: 'android', app: '0.0.0-shots', capabilities: ['surfaces', 'frame'], schema: 1 }
  window.opentodoShellChannel = port
}
mkdirSync(OUT, { recursive: true })
// BG_PICTURE=veil:<file.jpg> (or header:) keeps that JPEG as the device's background picture (background-picture).
const bgPicture = process.env.BG_PICTURE && (() => {
  const [mode, file] = process.env.BG_PICTURE.split(/:(.*)/s)
  return { mode, url: `data:image/jpeg;base64,${readFileSync(file).toString('base64')}` }
})()

const targets = wanted.map((w) => {
  if (w.startsWith('/')) return { file: w.slice(1).replace(/[^\w-]+/g, '_') || 'root', screen: { path: w } }
  const [name, overlay] = w.split(':')
  const screen = all.find((s) => s.name === name)
  if (!screen) throw new Error(`Unknown screen "${name}" (make shots LIST=1 lists them)`)
  if (screen.path.includes('undefined')) throw new Error(`The preview's sample account has nothing for "${name}": the screen check shows it (make layout-check)`)
  if (overlay && !OVERLAYS[overlay]) throw new Error(`Unknown overlay "${overlay}"`)
  return { file: overlay ? `${name}-${overlay}` : name, screen, overlay }
})

const pw = await loadPlaywright()
const browser = await pw.chromium.launch()
const failed = []
for (const width of widths) for (const theme of themes) {
  const phone = width < 768
  const opts = { viewport: { width, height: HEIGHT(width) }, colorScheme: theme, reducedMotion: 'reduce', hasTouch: phone, isMobile: phone, deviceScaleFactor: 1, locale: 'en-GB', timezoneId: 'UTC' }
  const signedIn = await browser.newContext({ ...opts, storageState: state.storageState })
  const anon = await browser.newContext(opts)
  for (const t of targets) {
    // A screen declared for some widths only (Columns: 768 and up) is skipped at the others.
    if (t.screen.widths && !t.screen.widths.some((w) => (w < 768) === (width < 768))) { console.log(`skip ${t.file} at ${width}: not a screen at this width`); continue }
    const p = await (t.screen.anon ? anon : signedIn).newPage()
    if (process.env.FRAMED) await p.addInitScript(framed, Number(process.env.FRAMED))
    if (bgPicture) await p.addInitScript(({ mode, url }) => { localStorage.setItem('opentodo.backgroundPicture', mode); localStorage.setItem('opentodo.backgroundPictureData', url) }, bgPicture)
    const file = join(OUT, `${t.file}${process.env.FRAMED ? '-framed' : ''}${bgPicture ? `-bg-${bgPicture.mode}` : ''}-${width}-${theme}.png`)
    try {
      await openScreen(p, state.base + t.screen.path)
      // The ready conditions are the screen check's, written for its own account (ux-audit/seed.mjs):
      // on the sample account a row they wait for may not exist, so they get a few seconds and no more.
      await Promise.race([t.screen.ready ? t.screen.ready(p).catch(() => {}) : p.waitForLoadState('networkidle'), p.waitForTimeout(5000)])
      // A project layout (Board, Timeline, Calendar, Columns) is chosen on the page, as the layout check does.
      if (t.screen.layout) { await chooseLayout(p, t.screen.layout); await p.waitForTimeout(300) }
      if (t.overlay) {
        const res = await OVERLAYS[t.overlay](p, { width })
        await res?.overlay.waitFor({ state: 'visible', timeout: 5000 })
      }
      // Let data that loads after the ready condition (calendar blocks, counts) arrive.
      await p.waitForLoadState('networkidle').catch(() => {})
      await p.waitForTimeout(300)
      await p.screenshot({ path: file, fullPage: !!process.env.FULL })
      console.log(file)
    } catch (e) {
      failed.push(`${file}: ${String(e.message).split('\n')[0]}`)
    } finally {
      // The layout is remembered for the project: put it back so the next screen opens as a list.
      if (t.screen.layout) await chooseLayout(p, 'List').catch(() => {})
      await p.close()
    }
  }
  await signedIn.close()
  await anon.close()
}
await browser.close()
if (failed.length) { console.error(failed.join('\n')); process.exit(1) }
