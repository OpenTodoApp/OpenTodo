// The verdict of one leg of the package manager install check (OpenSpec change
// ot-package-managers D7, .github/workflows/packages.yml): a channel that installed the
// release's version is ok; one that did not install, or reports another version, fails,
// naming the channel. winget and Chocolatey review each new version before serving it, so
// for them a missing new version is pending while the release is less than three days old.
// A channel whose credential is not configured was skipped by its publish job and is
// reported as skipped. The channels ending in -server install the server, not ot
// (server-packages D5, server-linux-repository D4).
// Usage: node scripts/release/packages-check.mjs --channel <name> --expected <v> --released-at <ISO time>
//          [--got <`ot version --json` output>] [--skipped]
// Exits 1 on a failure, 0 otherwise. Tests: node --test scripts/release/packages-check.test.mjs
import { fileURLToPath } from 'node:url'

export const REVIEWED = ['winget', 'chocolatey']
export const GRACE_DAYS = 3

/** The version an `ot version --json` output reports (v1.16.0 → 1.16.0), or null. */
export function reported(got) {
  if (!got) return null
  try {
    const v = JSON.parse(got).version
    return typeof v === 'string' ? v.replace(/^v/, '') : null
  } catch {
    return null
  }
}

/** { status: 'ok' | 'pending' | 'failed' | 'skipped', message } for one channel. */
export function verdict({ channel, expected, got, releasedAt, now = new Date(), skipped = false }) {
  const want = String(expected).replace(/^v/, '')
  const program = channel.endsWith('-server') ? 'opentodo' : 'ot'
  if (skipped) return { status: 'skipped', message: `${channel}: skipped, its credential is not configured or this release does not have it` }
  const have = reported(got)
  if (have === want) return { status: 'ok', message: `${channel}: ${program} ${want}` }
  const what = have ? `reports ${have}, expected ${want}` : `did not install ${program} ${want}`
  const age = (now - new Date(releasedAt)) / 86_400_000
  if (REVIEWED.includes(channel) && age < GRACE_DAYS) {
    return { status: 'pending', message: `${channel}: pending review (${what}; the release is ${age.toFixed(1)} days old, failing after ${GRACE_DAYS})` }
  }
  return { status: 'failed', message: `${channel}: ${what}` }
}

function main(argv) {
  const opt = {}
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '')
    if (k === 'skipped') opt.skipped = true
    else opt[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = argv[++i]
  }
  if (!opt.channel || !opt.expected || !opt.releasedAt) {
    console.error('usage: packages-check.mjs --channel <name> --expected <v> --released-at <ISO time> [--got <json>] [--skipped]')
    process.exit(2)
  }
  const r = verdict(opt)
  const prefix = { ok: '', pending: '::warning::', skipped: '::warning::', failed: '::error::' }[r.status]
  console.log(`${prefix}${r.message}`)
  if (r.status === 'failed') process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
