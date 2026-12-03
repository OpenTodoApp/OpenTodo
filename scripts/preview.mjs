// See the app with realistic data (OpenSpec change ui-workbench): `make preview`.
// Starts the built server (bin/opentodo, or OPENTODO_BIN) on a fresh data directory,
// fills it with the account every screen check uses (scripts/ux-audit/seed.mjs: two
// people, nested projects, tasks in every state, comments, views, a dashboard, the
// scripted assistant), prints where to sign in, and keeps running until Ctrl+C.
// `make shots` (scripts/shot.mjs) photographs any screen of it.
//
//   PREVIEW_PORT (default 8090)  the port on 127.0.0.1
//   PREVIEW_DATA                 keep the data in this directory instead of a throwaway one
//                                (it must be empty: the seed creates the first account)
//
// It writes preview/state.json (the address, Ada's signed-in browser state and the
// seeded ids) for scripts/shot.mjs.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadPlaywright } from './ux-audit/playwright.mjs'
import { PASSWORD, seed } from './ux-audit/seed.mjs'

const BIN = process.env.OPENTODO_BIN ?? 'bin/opentodo'
const port = Number(process.env.PREVIEW_PORT ?? 8090)
const base = `http://127.0.0.1:${port}`
const keep = process.env.PREVIEW_DATA
const dataDir = keep ?? mkdtempSync(join(tmpdir(), 'opentodo-preview-'))
if (keep) {
  mkdirSync(keep, { recursive: true })
  if (readdirSync(keep).length) throw new Error(`PREVIEW_DATA=${keep} is not empty: the seed needs a fresh data directory`)
}

const server = spawn(BIN, [], { env: { ...process.env, OPENTODO_ADDR: `127.0.0.1:${port}`, OPENTODO_DATA_DIR: dataDir }, stdio: ['ignore', 'ignore', 'inherit'] })
const stop = () => { if (server.exitCode === null) server.kill(); if (!keep) rmSync(dataDir, { recursive: true, force: true }) }
process.on('exit', stop)
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
server.on('exit', (code) => { if (code) { console.error(`${BIN} exited with ${code}`); process.exit(1) } })

for (let i = 0; ; i++) {
  try { if ((await fetch(`${base}/healthz`)).ok) break } catch { /* starting */ }
  if (i > 100) throw new Error(`${BIN} did not start on ${base} (is the port free? did \`make build\` run?)`)
  await new Promise((r) => setTimeout(r, 100))
}

const ids = await seed({ base, pw: await loadPlaywright() })
const { llm, ...state } = ids
mkdirSync('preview', { recursive: true })
writeFileSync('preview/state.json', JSON.stringify({ base, ...state }, null, 2))

console.log(`
OpenTodo preview: ${base}
  sign in as ada@example.com (owner) or bob@example.com, password "${PASSWORD}"
  data: ${dataDir}${keep ? '' : ' (deleted on exit)'}
  screenshots: make shots SCREENS=today,inbox   (screen names: make shots LIST=1)
Ctrl+C stops it.`)
await new Promise(() => {})
