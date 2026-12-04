// The browser scripts' shared harness (OpenSpec change ui-workbench, D3): Playwright,
// a free port, a throwaway server, browser contexts and the screen sizes, in one place
// instead of a copy in every script.
//
//   import { loadPlaywright, serverFromEnv, newContext, VIEWPORTS } from './lib/harness.mjs'
//   const pw = await loadPlaywright()
//   const server = await serverFromEnv()          // OPENTODO_URL, or bin/opentodo on a fresh data dir
//   const browser = await launch(pw)              // CHROMIUM_PATH / WEBKIT_PATH respected
//   const ctx = await newContext(browser, { width: 390, theme: 'dark' })
//   ...
//   await server.stop()                           // also done on exit
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'

/**
 * Playwright from this checkout's node_modules, else from the global npm root (CI
 * installs it globally at the version in .playwright-version; cloud sessions have it
 * preinstalled).
 */
export async function loadPlaywright() {
  return import('playwright').catch(async () => {
    const { createRequire } = await import('node:module')
    const { execSync } = await import('node:child_process')
    return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')
  })
}

/** A browser of `engine` (chromium, webkit, firefox); CHROMIUM_PATH or WEBKIT_PATH picks its executable. */
export function launch(pw, engine = 'chromium', opts = {}) {
  const path = process.env[`${engine.toUpperCase()}_PATH`]
  return pw[engine].launch({ ...(path ? { executablePath: path } : {}), ...opts })
}

/** A TCP port on 127.0.0.1 that was free a moment ago. */
export function freePort() {
  return new Promise((ok, fail) => {
    const s = createServer()
    s.on('error', fail)
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) })
  })
}

const PIPES = ['ignore', 'pipe', 'pipe']
const running = new Set()
let exitHook = false
function stopAllNow(code) {
  for (const s of running) {
    // A check that failed shows what its server said (output: 'on-failure').
    if (code && s.showOnFailure && s.output()) process.stderr.write(`--- server output (${s.base})\n${s.output()}`)
    s.stopNow()
  }
}

/**
 * Starts bin/opentodo (OPENTODO_BIN, or `bin`) on a free port and a fresh data directory,
 * and resolves once /healthz answers. Options:
 *   env       extra environment for the server
 *   demo      true: a public demo instance (OPENTODO_DEMO=true)
 *   dataDir   use this directory (created if missing, kept on stop) instead of a temporary one
 *   db        copy this opentodo.db into the data directory first (a fixture)
 *   port      a fixed port instead of a free one
 *   host      the host name of `base` (default 127.0.0.1; the server listens on 127.0.0.1)
 *   baseUrl   true: tell the server its address (OPENTODO_BASE_URL = base)
 *   output    'ignore' (default), 'inherit', 'stderr' (only the server's errors shown),
 *             'capture' (kept for server.output()), or 'on-failure' (kept, and printed
 *             when the script exits with an error)
 *   args      arguments for the binary
 *   timeout   ms to wait for /healthz (default 30000)
 * Returns { base, port, dataDir, proc, stop(), output() }; stop() ends the server and
 * removes a temporary data directory, and runs on exit for every server not stopped.
 * The server does not keep the script alive: it stops when the script ends.
 */
export async function startServer({ bin, env = {}, demo = false, dataDir, db, port, host = '127.0.0.1', baseUrl = false, output = 'ignore', args = [], timeout = 30_000 } = {}) {
  bin ??= process.env.OPENTODO_BIN ?? 'bin/opentodo'
  port ??= await freePort()
  const temp = !dataDir
  const dir = dataDir ?? mkdtempSync(join(tmpdir(), 'opentodo-'))
  mkdirSync(dir, { recursive: true })
  if (db) copyFileSync(db, join(dir, basename(db)))
  const base = `http://${host}:${port}`
  const proc = spawn(bin, args, {
    env: {
      ...process.env,
      ...(demo ? { OPENTODO_DEMO: 'true' } : {}),
      ...(baseUrl ? { OPENTODO_BASE_URL: base } : {}),
      ...env,
      OPENTODO_ADDR: `127.0.0.1:${port}`,
      OPENTODO_DATA_DIR: dir,
    },
    stdio: { capture: PIPES, 'on-failure': PIPES, stderr: ['ignore', 'ignore', 'inherit'] }[output] ?? ['ignore', output, output],
  })
  proc.unref()
  let log = ''
  if (proc.stdout) for (const s of [proc.stdout, proc.stderr]) { s.on('data', (d) => { log += d }); s.unref?.() }
  let spawnError = null
  proc.on('error', (e) => { spawnError = e })

  const server = {
    base, port, dataDir: dir, proc,
    showOnFailure: output === 'on-failure',
    output: () => log,
    stopNow() {
      running.delete(server)
      if (proc.exitCode === null && proc.signalCode === null) proc.kill()
      if (temp) rmSync(dir, { recursive: true, force: true })
    },
    async stop() {
      running.delete(server)
      if (proc.exitCode === null && proc.signalCode === null) {
        const exited = new Promise((r) => proc.once('exit', r))
        proc.ref() // wait for it, though it never holds the script open
        proc.kill()
        await exited
      }
      if (temp) rmSync(dir, { recursive: true, force: true })
    },
  }
  running.add(server)
  if (!exitHook) { exitHook = true; process.on('exit', stopAllNow) }

  const until = Date.now() + timeout
  for (;;) {
    if (spawnError || proc.exitCode !== null) {
      server.stopNow()
      throw new Error(`${bin} ${spawnError ? `did not start: ${spawnError.message}` : `exited with ${proc.exitCode}`} (did \`make build\` run?)${log ? '\n' + log : ''}`)
    }
    try { if ((await fetch(`${base}/healthz`)).ok) return server } catch { /* starting */ }
    if (Date.now() > until) {
      server.stopNow()
      throw new Error(`${bin} did not answer on ${base} within ${timeout} ms${log ? '\n' + log : ''}`)
    }
    await new Promise((r) => setTimeout(r, 100))
  }
}

/**
 * The server a check runs against: OPENTODO_URL when it is set (a server someone
 * started, which the check must not stop), else a fresh one from startServer(opts).
 */
export async function serverFromEnv(opts = {}) {
  const url = process.env.OPENTODO_URL
  if (url) return { base: url.replace(/\/$/, ''), external: true, output: () => '', stopNow() {}, async stop() {} }
  return startServer(opts)
}

/** The screen sizes every script picks from. */
export const VIEWPORTS = {
  smallPhone: { width: 360, height: 740 },
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 800 },
  wide: { width: 1440, height: 900 },
}

/** The height a width gets: the VIEWPORTS entry of that width, else phone, tablet or desktop by size. */
export function heightFor(width) {
  const known = Object.values(VIEWPORTS).find((v) => v.width === width)
  if (known) return known.height
  return width < 768 ? 844 : width < 1280 ? 1024 : 800
}

/**
 * Hides what would differ between two shots of the same screen: the demo banner, the
 * text caret, transitions and animations.
 */
export const HIDE_CSS = '[data-testid="demo-banner"]{display:none!important} *,*::before,*::after{caret-color:transparent!important;transition:none!important;animation:none!important}'

/** Context options for a width, theme, language and input: below 768 px a touch phone unless `touch` says otherwise. */
export function contextOptions({ width = VIEWPORTS.desktop.width, height, theme = 'light', lang = 'en-GB', touch, ...rest } = {}) {
  const phone = touch ?? width < 768
  return {
    viewport: { width, height: height ?? heightFor(width) },
    colorScheme: theme,
    locale: lang,
    timezoneId: 'UTC',
    hasTouch: phone,
    isMobile: phone,
    ...rest,
  }
}

/**
 * A browser context from contextOptions(); `hide: true` (or a CSS string) adds
 * HIDE_CSS to every page once its DOM is there.
 */
export async function newContext(browser, { hide, ...opts } = {}) {
  const ctx = await browser.newContext(contextOptions(opts))
  if (hide) {
    await ctx.addInitScript((css) => { addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }) }, hide === true ? HIDE_CSS : hide)
  }
  return ctx
}

/** Lets a page finish what a step started (data, layout) before the next one looks at it. */
export const settle = (page, ms = 500) => page.waitForTimeout(ms)

/** Comma-separated environment variable as a list (the scripts' ONLY, WIDTHS, THEMES), or `fallback`. */
export const listEnv = (name, fallback = '') => (process.env[name] ?? fallback).split(',').map((s) => s.trim()).filter(Boolean)

/**
 * A project's layout (List, Board, Timeline, Calendar) from its display options (header-diet);
 * on a phone, from the project menu's Layout item, which opens the four (menus-one-order).
 */
export async function chooseProjectLayout(page, name) {
  const display = page.locator('[data-page-header] [data-display-trigger]').first()
  if (await display.isVisible().catch(() => false)) {
    await display.click()
    await page.getByRole('radiogroup', { name: 'Project layout' }).getByRole('radio', { name }).click()
    await page.keyboard.press('Escape')
    await page.evaluate(() => document.activeElement?.blur())
    return
  }
  await page.getByRole('button', { name: 'Project menu' }).first().click()
  const layout = page.locator('[data-action="group-Layout"], [data-action="group-layout"]').first()
  if (await layout.isVisible().catch(() => false)) await layout.click()
  await page.getByRole('menuitemcheckbox', { name }).or(page.getByRole('menuitem', { name })).first().click()
}

/** A project list's columns layout (custom-fields), on or off, from its display options (header-diet). */
export async function setListColumns(page, on) {
  const display = page.locator('[data-page-header] [data-display-trigger]').first()
  if (await display.isVisible().catch(() => false)) await display.click()
  else {
    // Below the desktop header the display options are an item of the project menu.
    await page.getByRole('button', { name: 'Project menu' }).first().click()
    await page.getByRole('menuitem', { name: 'Display options' }).first().click()
  }
  const toggle = page.locator('[data-columns-toggle] [role="switch"]')
  if ((await toggle.getAttribute('aria-checked')) !== String(on)) await toggle.click()
  await page.keyboard.press('Escape')
  await page.evaluate(() => document.activeElement?.blur())
}
