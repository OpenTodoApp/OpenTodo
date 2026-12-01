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

/**
 * The stories with visual checks: every story but those tagged `no-visual` (for example
 * every accent theme, OpenSpec theming), which the a11y gate checks alone. visual.spec.ts
 * captures these and baselines.mjs prunes the baselines of any other.
 */
export const visualStoryIds = (entries) => Object.values(entries).filter((e) => e.type === 'story' && !e.tags?.includes('no-visual')).map((e) => e.id)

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
