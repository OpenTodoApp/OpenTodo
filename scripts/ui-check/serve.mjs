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
