// The parity list of the native surfaces (native-kit D7, umbrella native-surfaces D7):
// mobile/contract/parity.json names, for each surface, the phone requirements it mirrors and the
// ones it hosts by opening the web page, as "<spec>#<requirement name>", and the date it was last
// brought up to date:
//
//   { "today-android": { "updated": "2027-01-20", "mirrors": ["phone-ui#A calm Today on a phone"], "hosted": [] } }
//
// A name that is not a requirement of openspec/specs fails. A mirrored requirement that an
// archived change MODIFIED after the surface's date is printed as a warning: the surface no longer
// keeps up, and it is shown as the web page for that route until it does (umbrella D7).
//
//   node scripts/native-parity.mjs   (make repo-check)
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const REQUIREMENT = /^### Requirement: (.+?)\s*$/

/** The requirement names of one spec.md, in order. */
function requirements(text) {
  return text.split('\n').map((l) => REQUIREMENT.exec(l)?.[1]).filter(Boolean)
}

/** The names under a delta's `## MODIFIED Requirements` heading. */
function modified(text) {
  const out = []
  let inModified = false
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) inModified = /^## MODIFIED Requirements\b/.test(line)
    const m = REQUIREMENT.exec(line)
    if (inModified && m) out.push(m[1])
  }
  return out
}

const specFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((s) => existsSync(join(dir, s, 'spec.md'))) : [])

/**
 * The problems of a parity list against an OpenSpec tree rooted at `openspec`: `errors` for names
 * that are no requirement (or a malformed entry), `warnings` for mirrored requirements modified
 * after the surface's date.
 */
export function checkParity(parity, openspec) {
  const errors = []
  const warnings = []
  const known = new Set()
  for (const spec of specFiles(join(openspec, 'specs'))) {
    for (const r of requirements(readFileSync(join(openspec, 'specs', spec, 'spec.md'), 'utf8'))) known.add(`${spec}#${r}`)
  }
  // When each requirement was last MODIFIED by an archived change (the archive folder's date).
  const lastModified = new Map()
  const archive = join(openspec, 'changes', 'archive')
  for (const change of existsSync(archive) ? readdirSync(archive).sort() : []) {
    const date = /^(\d{4}-\d{2}-\d{2})-/.exec(change)?.[1]
    if (!date) continue
    const specs = join(archive, change, 'specs')
    for (const spec of specFiles(specs)) {
      for (const r of modified(readFileSync(join(specs, spec, 'spec.md'), 'utf8'))) {
        const key = `${spec}#${r}`
        if (!lastModified.has(key) || lastModified.get(key).date < date) lastModified.set(key, { date, change })
      }
    }
  }
  if (typeof parity !== 'object' || parity === null || Array.isArray(parity)) return { errors: ['parity.json: not an object of surfaces'], warnings }
  for (const [surface, entry] of Object.entries(parity)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry?.updated ?? '')) errors.push(`${surface}: "updated" is not a date (YYYY-MM-DD)`)
    for (const list of ['mirrors', 'hosted']) {
      if (!Array.isArray(entry?.[list])) {
        errors.push(`${surface}: "${list}" is not a list`)
        continue
      }
      for (const name of entry[list]) if (!known.has(name)) errors.push(`${surface}: ${list} "${name}" is not a requirement in openspec/specs`)
    }
    for (const name of Array.isArray(entry?.mirrors) ? entry.mirrors : []) {
      const m = lastModified.get(name)
      if (m && entry.updated && m.date > entry.updated) {
        warnings.push(`${surface}: "${name}" was modified by ${m.change} after the surface's update (${entry.updated}); show the web page until the surface keeps up`)
      }
    }
  }
  return { errors, warnings }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = join(import.meta.dirname, '..')
  const parity = JSON.parse(readFileSync(join(root, 'mobile/contract/parity.json'), 'utf8'))
  const { errors, warnings } = checkParity(parity, join(root, 'openspec'))
  for (const w of warnings) console.warn(`warning: ${w}`)
  for (const e of errors) console.error(`error: ${e}`)
  if (errors.length) process.exit(1)
  console.log(`native parity: ${Object.keys(parity).length} surface(s), ${warnings.length} warning(s)`)
}
