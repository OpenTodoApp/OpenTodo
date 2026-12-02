// Serves the static workbench build (web/storybook-static) on a free local port for
// the UI checks. No dependencies: node:http with a small content-type table.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.map': 'application/json',
}

export async function serveStatic(root) {
  // The file is read before any header is written, and a malformed URL answers 400,
  // so no request can throw past the handler and end the process (see serve-cli.mjs).
  const server = createServer(async (req, res) => {
    let path
    try {
      path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
    } catch {
      res.writeHead(400).end('bad request')
      return
    }
    try {
      const body = await readFile(join(root, path.endsWith('/') ? `${path}index.html` : path))
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body)
    } catch {
      if (!res.headersSent) res.writeHead(404)
      res.end('not found')
    }
  })
  server.on('clientError', (_err, socket) => { if (!socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n') })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

/**
 * A story's page in the static build, for the UI checks. `a11y.manual` keeps the a11y
 * addon's own axe pass (it runs after every render) off these pages: the a11y gate runs
 * axe once itself, and the other checks do not read it. The addon panel still scans on
 * its own when someone browses the workbench.
 */
export const storyPath = (id, globals) => `/iframe.html?id=${id}&viewMode=story&globals=${globals};a11y.manual:!true`

/**
 * Stories that need a fresh load for each theme: an in-place theme change (`restyle`)
 * renders them differently. One line each, with the reason. Add a story here when it
 * reads theme values once at mount, or changes itself by script when it mounts.
 */
export const RELOAD = new Set([
  'screens-task-list--inbox-split-selected', // the selected task in the split differs after an in-place theme change
  'screens-task-list--project-side-panel-selected', // the selected task in the side panel differs after an in-place theme change
  'screens-right-to-left--project-side-panel', // the same story right to left
  'foundations-colours--default', // reads the token values it lists when it mounts
  'screens-expanded-row--today-expanded', // expands its row once, by script, when it mounts
])

/**
 * Changes the theme global of a loaded story in place, half the loads of a load per theme.
 * The decorator sets data-theme on the document and on the story's frame: wait for Storybook
 * to render the new global, then for both to show it. A load starts at the top; so does this.
 */
export async function restyle(page, theme) {
  await page.evaluate((theme) => new Promise((resolve, reject) => {
    const channel = window.__STORYBOOK_ADDONS_CHANNEL__
    const off = () => { channel.off('storyRendered', done); channel.off('storyErrored', failed); channel.off('storyThrewException', failed) }
    const done = () => { off(); resolve() }
    const failed = () => { off(); reject(new Error('the story failed to render')) }
    channel.on('storyRendered', done)
    channel.on('storyErrored', failed)
    channel.on('storyThrewException', failed)
    channel.emit('updateGlobals', { globals: { theme } })
  }), theme)
  await page.waitForFunction((theme) => {
    const frame = document.querySelector('#storybook-root > [data-theme]')
    return document.documentElement.dataset.theme === theme && frame?.dataset.theme === theme
  }, theme)
  await page.evaluate(() => window.scrollTo(0, 0))
}

// The requests in flight of each watched page (a lazy chunk, a font, a stylesheet).
const inflight = new WeakMap()

// A timer at most this long is part of loading: React reveals a Suspense boundary's content
// up to 300 ms late, useSettledValue follows its source after SETTLE_MS (1 s,
// web/src/lib/useSettledValue.ts; scripts/ui-check.test.mjs keeps SETTLE_MS at most this).
// A longer one, such as a running timer's 60 s tick, is not waited for.
export const SHORT_TIMER_MS = 1000

/**
 * Lets waitForStory see a page's loading: call it once on a new page, before its first
 * story. Counts the page's requests in flight (a lazy chunk), and in the page its open
 * IndexedDB transactions and open or delete requests (each answer of a live query over
 * the seeded database) and its pending short timers and idle callbacks, each with a label
 * that names it when a story does not settle.
 */
export async function watchStory(page) {
  const requests = { open: new Set(), started: 0 }
  inflight.set(page, requests)
  page.on('request', (r) => { requests.open.add(r); requests.started++ })
  page.on('requestfinished', (r) => requests.open.delete(r))
  page.on('requestfailed', (r) => requests.open.delete(r))
  await page.addInitScript((short) => {
    const io = { pending: new Map(), started: 0 }
    window.__storyIO = io
    const track = (item, label, events) => {
      io.pending.set(item, label)
      io.started++
      for (const e of events) item.addEventListener(e, () => io.pending.delete(item), { once: true })
      return item
    }
    // The first frame outside this script: where a timer was scheduled.
    const caller = () => (new Error().stack ?? '').split('\n').slice(3).find((l) => l.trim())?.trim().replace(/^at /, '') ?? 'an unknown caller'
    const transaction = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (stores, ...rest) {
      return track(transaction.call(this, stores, ...rest), `an IndexedDB transaction on ${[].concat(stores).join(', ')}`, ['complete', 'abort'])
    }
    for (const name of ['open', 'deleteDatabase']) {
      const call = IDBFactory.prototype[name]
      IDBFactory.prototype[name] = function (db, ...rest) {
        const request = track(call.call(this, db, ...rest), `an indexedDB.${name}("${db}") request`, ['success', 'error'])
        request.addEventListener('blocked', () => { if (io.pending.has(request)) io.pending.set(request, `an indexedDB.${name}("${db}") request, blocked by another connection`) })
        return request
      }
    }
    // Timers: the handle a page gets back is the real one, so clearing it works as before.
    const wrap = (set, clear, label) => {
      const keys = new Map()
      window[set] = new Proxy(window[set], { apply(fn, self, [callback, ...rest]) {
        const name = label(rest[0])
        if (typeof callback !== 'function' || !name) return Reflect.apply(fn, self, [callback, ...rest])
        const key = {}
        const handle = Reflect.apply(fn, self, [function (...a) { io.pending.delete(key); keys.delete(handle); return callback.apply(this, a) }, ...rest])
        keys.set(handle, key)
        io.pending.set(key, `${name} from ${caller()}`)
        io.started++
        return handle
      } })
      window[clear] = new Proxy(window[clear], { apply(fn, self, args) {
        io.pending.delete(keys.get(args[0]))
        keys.delete(args[0])
        return Reflect.apply(fn, self, args)
      } })
    }
    wrap('setTimeout', 'clearTimeout', (ms) => (Number(ms) > short ? '' : `a ${Number(ms) || 0} ms setTimeout`))
    if (window.requestIdleCallback) wrap('requestIdleCallback', 'cancelIdleCallback', () => 'a requestIdleCallback')
  }, SHORT_TIMER_MS)
}

/**
 * Waits until a story has finished rendering, as the UI checks measure and capture it: its
 * fonts loaded, nothing loading (no request, IndexedDB transaction, short timer or idle
 * callback pending, see watchStory), no `data-story-pending` (a story that scripts its state
 * after mounting), and then two animation frames in which none of that starts again and
 * nothing in the document changes. A screen story's root has its first child before its live
 * queries answer, so without this a check could miss its labels or a header button. Throws,
 * naming what was still pending, after `timeout` ms. The page must be watched (watchStory).
 */
export async function waitForStory(page, timeout = 10000) {
  const requests = inflight.get(page)
  if (!requests) throw new Error('waitForStory: call watchStory(page) before the first load')
  const deadline = Date.now() + timeout
  const fail = (why) => new Error(`the story did not settle in ${timeout / 1000} s: ${why}`)
  for (;;) {
    const started = requests.started
    const pending = requests.open.size
    // Raced against the time left, so a page that never answers (document.fonts.ready or an
    // animation frame that never comes) cannot hold the check past the deadline.
    const quiet = await within(page.evaluate(settled), deadline - Date.now())
    if (quiet === true && pending === 0 && requests.open.size === 0 && requests.started === started) return
    if (Date.now() >= deadline) {
      // What is pending now, asked without waiting on fonts or frames.
      const now = await within(page.evaluate(pendingNow), 1000)
      const what = [...[...requests.open].map((r) => `a request for ${r.url()}`), ...(now ?? ['the page did not answer'])]
      if (!what.length) what.push(quiet === undefined ? 'the check in the page did not finish' : 'loading kept starting again')
      const counted = [...Map.groupBy(what, (w) => w)].map(([w, all]) => (all.length > 1 ? `${all.length}× ${w}` : w))
      throw fail(counted.length > 3 ? `${counted.slice(0, 3).join('; ')}; and ${counted.length - 3} more` : counted.join('; '))
    }
  }
}

// The promise's answer, or undefined once `ms` pass first.
async function within(promise, ms) {
  promise.catch(() => {})
  let timer
  const late = new Promise((resolve) => { timer = setTimeout(resolve, Math.max(0, ms)) })
  return Promise.race([promise, late]).finally(() => clearTimeout(timer))
}

// In the page: what is pending right now, without waiting.
function pendingNow() {
  const io = window.__storyIO
  return [
    ...(document.fonts.status === 'loading' ? ['fonts still loading (document.fonts.ready)'] : []),
    ...io.pending.values(),
    ...(document.querySelector('[data-story-pending]') ? ['the story is data-story-pending'] : []),
  ]
}

// In the page: true once two frames pass with nothing loading and no change, else a list of
// what was busy.
async function settled() {
  await document.fonts.ready
  const io = window.__storyIO
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
  const busy = () => [...io.pending.values(), ...(document.querySelector('[data-story-pending]') ? ['the story is data-story-pending'] : [])]
  if (busy().length) { await frame(); return busy().length ? busy() : ['loading ended a frame ago'] }
  const started = io.started
  let changed = false
  const observer = new MutationObserver(() => { changed = true })
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
  await frame()
  await frame()
  observer.disconnect()
  const left = busy()
  return left.length ? left : io.started !== started ? ['loading started again within two frames'] : changed ? ['the document kept changing'] : true
}

/**
 * The stories with visual checks: every story but those tagged `no-visual` (for example
 * every accent theme, OpenSpec theming), which the a11y gate checks alone. visual.spec.ts
 * captures these and baselines.mjs prunes the baselines of any other.
 */
export const visualStoryIds = (entries) => Object.values(entries).filter((e) => e.type === 'story' && !e.tags?.includes('no-visual')).map((e) => e.id)

/**
 * The widths a visual story is captured at: 375 and 1280 px, or 1280 alone for a story
 * tagged `desktop-only`, whose subject exists only from 1024 px (the sidebar's edge toggle,
 * sidebar-edge-toggle), so a 375 px capture would show nothing.
 */
export const visualWidths = (entry) => (entry?.tags?.includes('desktop-only') ? [1280] : [375, 1280])

/** Story entries from the workbench index (docs pages are skipped). */
export async function storyIds(root) {
  const index = JSON.parse(await readFile(join(root, 'index.json'), 'utf8'))
  return Object.values(index.entries).filter((e) => e.type === 'story').map((e) => e.id)
}

/** Playwright from the repo, or a global install (as scripts/e2e-layout.mjs does). */
export async function loadPlaywright(name = 'playwright') {
  return import(name).catch(async () => {
    const { createRequire } = await import('node:module')
    const { execSync } = await import('node:child_process')
    return createRequire(execSync('npm root -g').toString().trim() + '/')(name)
  })
}
