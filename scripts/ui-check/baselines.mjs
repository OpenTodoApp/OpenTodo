#!/usr/bin/env node
// The visual baselines live on the `ui-baselines` branch, one commit that is replaced on
// every refresh, so main's history no longer grows with each new copy of every PNG
// (OpenSpec ui-baselines-branch). A pull request carries only its new or changed
// baselines under web/src/ui/__screenshots__; after it merges, the UI baselines workflow
// folds them into the branch and removes them from main.
//
//   fetch            assemble web/.ui-baselines: the branch's PNGs (before the branch exists,
//                    main's), then this checkout's web/src/ui/__screenshots__/*.png over them
//   collect [dir]    copy the PNGs of web/.ui-baselines that differ from what fetch assembled
//                    (new or rewritten by Playwright) into dir, default web/src/ui/__screenshots__
//   prune [--dry-run] remove the PNGs of web/.ui-baselines and web/src/ui/__screenshots__
//                    whose story is gone from the workbench build (web/storybook-static,
//                    or STORYBOOK_DIR) or no longer has visual checks; --dry-run only lists them.
//                    Build the workbench on this branch first (cd web && npm run build-storybook)
//   commit           prune web/.ui-baselines when a workbench build is present, then write
//                    it as a parentless commit and print its id (fails rather than print nothing)
//
// UI_BASELINES_REPO overrides the repository fetched from (a URL or a remote name).
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { visualStoryIds, visualWidths } from './serve.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const TREE = join(root, 'web/src/ui/__screenshots__')
export const WORK = join(root, 'web/.ui-baselines')
const MANIFEST = join(WORK, '.manifest.json')
const BRANCH = 'ui-baselines'
const TREE_PATH = 'web/src/ui/__screenshots__'
const repo = process.env.UI_BASELINES_REPO ?? 'https://github.com/OpenTodoApp/OpenTodo.git'

const git = (args, opts = {}) => execFileSync('git', ['-c', 'safe.directory=*', ...args], { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts })
const tryGit = (args) => { try { return git(args) } catch { return null } }
const pngs = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')).sort() : [])
const hash = (file) => createHash('sha1').update(readFileSync(file)).digest('hex')
const INDEX = join(process.env.STORYBOOK_DIR ? resolve(process.env.STORYBOOK_DIR) : join(root, 'web/storybook-static'), 'index.json')

// The story a baseline belongs to: visual.spec.ts names them `<id>--<theme>-<width>.png`.
export const storyOf = (file) => file.match(/^(.+)--(light|dark)-\d+\.png$/)?.[1] ?? null

// Baselines with no story to compare them with: the story was renamed or removed, or
// tagged `no-visual`, or the width is one its story is not captured at (`desktop-only`).
// A name visual.spec.ts would not write is an orphan too.
export function orphans(files, entries) {
  const visual = new Set(visualStoryIds(entries))
  const byId = new Map(Object.values(entries).map((e) => [e.id, e]))
  return files.filter((f) => !visual.has(storyOf(f)) || !visualWidths(byId.get(storyOf(f))).includes(Number(f.match(/-(\d+)\.png$/)?.[1])))
}

// Lists every folder's orphans first, then removes them (unless dryRun), so a refused
// prune removes nothing. A build that lost most of its stories is a broken build, not a
// mass rename: more than half of web/.ui-baselines orphaned is refused. The guard reads
// only that full set; a few PNGs in web/src/ui/__screenshots__ may all be renamed ones.
export function prune(dryRun = false, dirs = [WORK, TREE], index = INDEX, work = WORK) {
  if (!existsSync(index)) throw new Error(`ui-baselines: no workbench build at ${index}; build it on this branch first (cd web && npm run build-storybook)`)
  const built = statSync(index).mtimeMs / 1000
  const head = Number(tryGit(['log', '-1', '--format=%ct', 'HEAD']) ?? 0)
  if (built < head) console.error(`ui-baselines: warning: ${index} is older than this branch's last commit; rebuild the workbench if stories changed since`)
  const entries = JSON.parse(readFileSync(index, 'utf8')).entries
  const plan = dirs.map((dir) => { const files = pngs(dir); return { dir, files, gone: orphans(files, entries) } })
  const full = plan.find((p) => p.dir === work && p.files.length)
  if (full && full.gone.length > full.files.length / 2) throw new Error(`ui-baselines: ${full.gone.length} of ${full.files.length} baselines in ${full.dir} have no story; is ${index} a full build of this branch? Nothing removed`)
  for (const { dir, files, gone } of plan) {
    for (const f of gone) {
      console.error(`${dryRun ? 'orphan' : 'pruned'}: ${f}`)
      if (!dryRun) rmSync(join(dir, f))
    }
    if (files.length) console.error(`ui-baselines: ${gone.length} of ${files.length} baselines in ${dir} have no story${dryRun ? ' (dry run, nothing removed)' : ', removed'}`)
  }
  return plan.map(({ dir, gone }) => ({ dir, gone }))
}

// Extract `ref:path` (path '' = the whole tree) into dir; true when it held any PNG.
function extract(ref, path, dir) {
  const spec = path ? `${ref}:${path}` : ref
  if (tryGit(['cat-file', '-e', spec]) === null) return false
  const tar = spawnSync('git', ['-c', 'safe.directory=*', 'archive', '--format=tar', spec], { cwd: root, maxBuffer: 1 << 30 })
  if (tar.status !== 0) return false
  const x = spawnSync('tar', ['-x', '-C', dir], { input: tar.stdout, maxBuffer: 1 << 30 })
  return x.status === 0 && pngs(dir).length > 0
}

// The base set: the branch, else main's tree, else (just after main dropped its PNGs and
// before the branch was first written) main's parent. null when nothing is reachable.
function base(dir) {
  if (tryGit(['fetch', '--quiet', '--depth=1', '--no-tags', repo, `refs/heads/${BRANCH}`]) !== null && extract('FETCH_HEAD', '', dir)) return `${BRANCH} branch`
  if (tryGit(['fetch', '--quiet', '--depth=2', '--no-tags', repo, 'refs/heads/main']) !== null) {
    if (extract('FETCH_HEAD', TREE_PATH, dir)) return 'main (no ui-baselines branch yet)'
    if (extract('FETCH_HEAD^', TREE_PATH, dir)) return "main's parent (no ui-baselines branch yet)"
  }
  return null
}

function fetch() {
  const tmp = mkdtempSync(join(tmpdir(), 'ui-baselines-'))
  try {
    const from = base(tmp)
    if (from === null) {
      if (existsSync(MANIFEST)) {
        console.log(`ui-baselines: offline; keeping ${pngs(WORK).length} baselines already in web/.ui-baselines`)
        return
      }
      console.log('ui-baselines: no branch reachable; using only web/src/ui/__screenshots__')
    }
    rmSync(WORK, { recursive: true, force: true })
    mkdirSync(WORK, { recursive: true })
    for (const f of pngs(tmp)) copyFileSync(join(tmp, f), join(WORK, f))
    const own = pngs(TREE)
    for (const f of own) copyFileSync(join(TREE, f), join(WORK, f))
    const manifest = Object.fromEntries(pngs(WORK).map((f) => [f, hash(join(WORK, f))]))
    writeFileSync(MANIFEST, JSON.stringify(manifest))
    console.log(`ui-baselines: ${pngs(tmp).length} from ${from ?? 'nowhere'}, ${own.length} from this checkout`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function collect(out = TREE) {
  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {}
  mkdirSync(out, { recursive: true })
  const changed = pngs(WORK).filter((f) => manifest[f] !== hash(join(WORK, f)))
  for (const f of changed) copyFileSync(join(WORK, f), join(out, f))
  console.log(`ui-baselines: ${changed.length} new or changed baselines copied to ${out}`)
}

function commit() {
  // The full regeneration builds the workbench first, so it prunes; the fold, which builds
  // none, keeps orphans until then. Messages go to stderr: stdout is the commit id.
  if (existsSync(INDEX)) prune(false, [WORK])
  const files = pngs(WORK)
  if (files.length === 0) throw new Error('ui-baselines: web/.ui-baselines is empty; run fetch first')
  const ids = git(['hash-object', '-w', '--stdin-paths'], { input: files.map((f) => join(WORK, f)).join('\n') }).trim().split('\n')
  const tree = git(['mktree'], { input: files.map((f, i) => `100644 blob ${ids[i]}\t${f}\n`).join('') }).trim()
  const id = git(['commit-tree', tree, '-m', `UI baselines (${files.length} images)`]).trim()
  // The workflows push `$(… commit):refs/heads/ui-baselines`; an empty id would delete the branch.
  if (!/^[0-9a-f]{40,64}$/.test(id)) throw new Error(`ui-baselines: git commit-tree gave no commit id (${JSON.stringify(id)})`)
  console.log(id)
}

const USAGE = 'usage: node scripts/ui-check/baselines.mjs fetch | collect [dir] | prune [--dry-run] | commit\n' +
  '(prune, and the pruning in commit, read web/storybook-static: build the workbench on this branch first)'
// Run as a command, also through a symlink; imported (by scripts/ui-check.test.mjs), nothing runs.
const real = (p) => { try { return realpathSync(p) } catch { return null } }
const direct = process.argv[1] !== undefined && real(process.argv[1]) === real(fileURLToPath(import.meta.url))
if (direct) {
  const [cmd, ...args] = process.argv.slice(2)
  const ok = (cmd === 'fetch' || cmd === 'commit') ? args.length === 0
    : cmd === 'collect' ? args.length <= 1 && !args[0]?.startsWith('-')
    : cmd === 'prune' ? args.length === 0 || (args.length === 1 && args[0] === '--dry-run')
    : false
  if (!ok) {
    console.error(USAGE)
    process.exit(2)
  }
  try {
    if (cmd === 'fetch') fetch()
    else if (cmd === 'collect') collect(args[0] ? resolve(args[0]) : undefined)
    else if (cmd === 'prune') prune(args[0] === '--dry-run')
    else commit()
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}
