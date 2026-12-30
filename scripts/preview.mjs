// See the app with realistic data (OpenSpec changes ui-workbench, one-sample-account):
// `make preview`. Creates the sample account in a fresh data directory (cmd/sampleseed:
// Alex Demo and Sam Rivera, the same data as a public demo sandbox, every feature on),
// starts the built server (bin/opentodo, or OPENTODO_BIN) on it, prints where to sign
// in, and keeps running until Ctrl+C. `make shots` (scripts/shot.mjs) photographs any
// screen of it. The screen checks keep their own account with the hard cases
// (scripts/ux-audit/seed.mjs).
//
//   PREVIEW_PORT (default 8090)  the port on 127.0.0.1
//   PREVIEW_DATA                 keep the data in this directory instead of a throwaway one
//                                (it must be empty: the seed creates the first account)
//
// It writes preview/state.json (the address, Alex's signed-in browser state and the
// ids scripts/ux-audit/layout-screens.mjs names) for scripts/shot.mjs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, loadPlaywright, startServer } from './lib/harness.mjs'

const port = Number(process.env.PREVIEW_PORT ?? 8090)
const keep = process.env.PREVIEW_DATA
if (keep) {
  mkdirSync(keep, { recursive: true })
  if (readdirSync(keep).length) throw new Error(`PREVIEW_DATA=${keep} is not empty: the seed needs a fresh data directory`)
}
const dir = keep ?? mkdtempSync(join(tmpdir(), 'opentodo-preview-'))
// Seeded before the server starts, straight into the database, through the op log.
execFileSync('go', ['run', './cmd/sampleseed', '-data', dir], { stdio: ['ignore', 'ignore', 'inherit'] })
const sample = JSON.parse(readFileSync(join(dir, 'sample.json'), 'utf8'))

process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
const server = await startServer({ port, dataDir: dir, output: 'stderr' })
const { base } = server
server.proc.on('exit', (code) => { if (code) { console.error(`the server exited with ${code}`); process.exit(1) } })

// One signed-in session for every screenshot context.
const browser = await launch(await loadPlaywright())
const ctx = await browser.newContext()
const r = await ctx.request.post(`${base}/api/v1/auth/login`, { headers: { Origin: base }, data: { email: sample.email, password: sample.password } })
if (!r.ok()) throw new Error(`signing in as ${sample.email}: ${r.status()} ${await r.text()}`)
const storageState = await ctx.storageState()
await browser.close()

// The screens of scripts/ux-audit/layout-screens.mjs by the ids it names; a screen whose
// id the sample account has no counterpart for is left out by scripts/shot.mjs.
const id = sample.ids
const workspace = await (async () => {
  const c = await (await loadPlaywright()).request.newContext({ storageState })
  const res = await c.get(`${base}/api/v1/workspaces`, { headers: { Origin: base } })
  const ws = res.ok() ? (await res.json()).workspaces.find((w) => w.default)?.id : undefined
  await c.dispose()
  return ws
})()
const state = { base, account: sample.email, storageState, home: id.home, work: id.work, view: id.deep, label: id['label:errand'], quotes: id.quotes, repeating: id.chen, workspace }
mkdirSync('preview', { recursive: true })
writeFileSync('preview/state.json', JSON.stringify(state, null, 2))

console.log(`
OpenTodo preview: ${base}
  sign in as ${sample.email} or ${sample.memberEmail}, password "${sample.password}"
  data: ${dir}${keep ? '' : ' (a temporary directory)'}
  screenshots: make shots SCREENS=today,inbox   (screen names: make shots LIST=1)
Ctrl+C stops it.`)
// The server does not hold the process open (scripts/lib/harness.mjs): this does, until Ctrl+C.
setInterval(() => {}, 1 << 30)
