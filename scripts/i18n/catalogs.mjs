#!/usr/bin/env node
// The order of the translation catalogs in web/src/locales/: by message, as messages.json.
// A new message then lands beside its neighbours, not at the end of every file, so two
// pull requests that add messages rarely touch the same lines.
//
//   node scripts/i18n/catalogs.mjs --write   put every catalog in order
//   node scripts/i18n/catalogs.mjs --merge   resolve the catalogs a git merge left in conflict,
//                                            message by message; it stops at one both sides
//                                            translated differently
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { repo } from './source.mjs'

const CATALOG = /^[a-z]{2,3}(?:-[A-Za-z]+)?\.json$/
const DIR = 'web/src/locales'

/** A catalog as its file holds it: ordered by message, two spaces, a newline at the end. */
export function catalogText(catalog) {
  const entries = Object.entries(catalog).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`
}

/** The catalogs out of order. */
export function unorderedCatalogs(root = repo) {
  return readdirSync(join(root, DIR)).filter((f) => CATALOG.test(f)).sort().filter((f) => {
    const text = readFileSync(join(root, DIR, f), 'utf8')
    return text !== catalogText(JSON.parse(text))
  })
}

/** A three-way merge by message: a side that changed a message wins over one that did not. */
export function mergeCatalogs(base, ours, theirs) {
  const merged = {}
  const conflicts = []
  for (const id of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const value = ours[id] === theirs[id] || theirs[id] === base[id] ? ours[id] : theirs[id]
    if (ours[id] !== theirs[id] && ours[id] !== base[id] && theirs[id] !== base[id]) conflicts.push(id)
    if (value !== undefined) merged[id] = value
  }
  return { merged, conflicts }
}

function main(mode) {
  if (mode === '--write') {
    for (const f of unorderedCatalogs()) {
      const path = join(repo, DIR, f)
      writeFileSync(path, catalogText(JSON.parse(readFileSync(path, 'utf8'))))
      console.log(`ordered ${f}`)
    }
    return 0
  }
  if (mode !== '--merge') {
    console.error('usage: node scripts/i18n/catalogs.mjs --write | --merge')
    return 2
  }
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 << 20 })
  const files = git('diff', '--name-only', '--diff-filter=U', '--', DIR).split('\n').filter((p) => CATALOG.test(p.slice(DIR.length + 1)))
  let failed = 0
  for (const path of files) {
    const [base, ours, theirs] = [1, 2, 3].map((stage) => JSON.parse(git('show', `:${stage}:${path}`)))
    const { merged, conflicts } = mergeCatalogs(base, ours, theirs)
    if (conflicts.length) {
      failed = 1
      console.error(`${path}: both sides translated ${conflicts.map((c) => JSON.stringify(c)).join(', ')}`)
      continue
    }
    writeFileSync(join(repo, path), catalogText(merged))
    git('add', '--', path)
    console.log(`merged ${path}`)
  }
  console.log('Now run node scripts/i18n/extract.mjs --write and make i18n-check.')
  return failed
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv[2])
