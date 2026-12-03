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
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { loadPlaywright, startServer } from './lib/harness.mjs'
import { PASSWORD, seed } from './ux-audit/seed.mjs'

const port = Number(process.env.PREVIEW_PORT ?? 8090)
const keep = process.env.PREVIEW_DATA
if (keep) {
  mkdirSync(keep, { recursive: true })
  if (readdirSync(keep).length) throw new Error(`PREVIEW_DATA=${keep} is not empty: the seed needs a fresh data directory`)
}
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
const server = await startServer({ port, dataDir: keep, output: 'stderr' })
const { base, dataDir } = server
server.proc.on('exit', (code) => { if (code) { console.error(`the server exited with ${code}`); process.exit(1) } })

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
// The server does not hold the process open (scripts/lib/harness.mjs): this does, until Ctrl+C.
setInterval(() => {}, 1 << 30)
