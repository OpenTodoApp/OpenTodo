// knip over web/ (config: web/knip.json), run by `npm run knip` and `npm run lint`,
// twice: in production mode (what the app, the shared pages and the scripts load) and
// in default mode (tests and stories too). Any finding fails: an unused file, export,
// type or dependency, an unlisted dependency or binary, an unresolved import, a
// duplicate export. An export only tests or stories read carries `/** @internal */`:
// production mode skips it, default mode still fails it once nothing reads it. An export
// read where knip cannot see (a script's computed import) carries `@public`.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// Every finding of a knip 6 JSON report ({ issues: [{ file, <type>: [...] }] }), as
// `type: file: name` lines; an unused file is `files: file`.
export function findings(report) {
  const out = []
  for (const issue of report.issues ?? []) {
    for (const [type, list] of Object.entries(issue)) {
      if (type === 'owners' || !Array.isArray(list)) continue
      for (const item of list) {
        if (type === 'files') out.push(`files: ${issue.file}`)
        // duplicates and cycles are lists of symbols.
        else if (Array.isArray(item)) out.push(`${type}: ${issue.file}: ${item.map((i) => i.name).join(type === 'cycles' ? ' -> ' : ' = ')}`)
        // enumMembers and namespaceMembers name their parent.
        else out.push(`${type}: ${issue.file}: ${item.namespace ? `${item.namespace}.` : ''}${item.name}`)
      }
    }
  }
  return out
}

function knip(web, ...args) {
  const run = spawnSync('knip', ['--no-progress', '--reporter', 'json', ...args], { cwd: web, encoding: 'utf8', maxBuffer: 64 << 20 })
  if (run.error || !run.stdout.trim()) {
    process.stderr.write(run.stderr || String(run.error))
    process.exit(2)
  }
  try {
    return findings(JSON.parse(run.stdout))
  } catch (err) {
    process.stderr.write(`knip: unreadable JSON report (${err.message})\n${run.stdout}\n${run.stderr}`)
    process.exit(2)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const out = [...new Set([...knip(web, '--production'), ...knip(web)])]
  if (out.length) {
    console.error(out.join('\n'))
    process.exit(1)
  }
  console.log('knip: no unused files, exports, types or dependencies, no duplicate exports')
}
