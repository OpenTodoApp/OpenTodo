import test from 'node:test'
import assert from 'node:assert/strict'
import { findRun, pullRequestPassed, sameFiles, TESTS, testedEverything } from './ci-tested.mjs'

const now = Date.parse('2027-01-01T12:00:00Z')
const want = { repo: 'o/r', tree: 't', now, hours: 24 }
const run = (over = {}) => ({
  status: 'completed', conclusion: 'success', path: '.github/workflows/ci.yml', created_at: '2027-01-01T02:00:00Z',
  head_repository: { full_name: 'o/r' }, head_commit: { tree_id: 't' }, ...over,
})
const full = () => [...Object.values(TESTS).map((p) => `${p}1/2)`), 'Linux packages (ot, server)', 'CI result'].map((name) => ({ name, conclusion: 'success' }))

test('only a finished, recent run of this workflow and repository on the same tree counts', () => {
  assert.ok(sameFiles(run(), want))
  assert.ok(sameFiles(run({ path: '.github/workflows/ci.yml@refs/heads/main' }), want))
  for (const over of [
    { status: 'in_progress', conclusion: null },
    { path: '.github/workflows/other.yml' }, { path: undefined }, { head_repository: { full_name: 'fork/r' } }, { head_repository: null },
    { head_commit: { tree_id: 'other' } }, { head_commit: null }, { created_at: '2026-12-31T11:00:00Z' }, { created_at: '2027-01-02T00:00:00Z' }, { created_at: undefined },
  ]) assert.ok(!sameFiles(run(over), want), JSON.stringify(over))
})

test('every test must have run in full and passed', () => {
  assert.ok(testedEverything(full()))
  for (const i of full().keys()) {
    assert.ok(!testedEverything(full().filter((_, j) => j !== i)), `without ${full()[i].name}`)
    for (const bad of ['skipped', 'failure', 'cancelled', null]) assert.ok(!testedEverything(full().map((j, k) => (k === i ? { ...j, conclusion: bad } : j))), `${full()[i].name} ${bad}`)
  }
  assert.ok(!testedEverything([...full(), { name: `${TESTS.web}2/2)`, conclusion: 'failure' }]), 'every shard counts')
  assert.ok(!testedEverything(full().map((j) => (j.name === 'CI result' ? { ...j, name: 'Heavy jobs result' } : j))), 'a run by hand for the heavy jobs is not a full one')
})

test('a pull request counts when it passed every test main would run', () => {
  const ok = (name) => ({ name, conclusion: 'success' })
  const jobs = [ok('CI result'), ok('Web (test 1/3)'), ok('Web (test 2/3)'), ok('Web scale tests (10,000 tasks)'), ok('Server (test, build)'), { name: 'Docs website (browser check)', conclusion: 'skipped' }]
  assert.ok(pullRequestPassed(jobs, ['web', 'web-scale', 'server']))
  assert.ok(!pullRequestPassed(jobs, ['web', 'docs-site']), 'skipped there, wanted on main')
  assert.ok(!pullRequestPassed(jobs.slice(1), ['web']), 'no CI result')
  assert.ok(!pullRequestPassed([...jobs, { name: 'Web (test 3/3)', conclusion: 'abandoned' }], ['web']))
})

// A repository of answers: runs by event, the jobs of each run, whether the branch held main.
const world = ({ schedule = [], dispatch = [], pull = [], jobs = {}, heldMain = true }) => ({
  git: (...args) => {
    if (args[0] === 'rev-parse') return args[1] === 'HEAD^{tree}' ? 't' : 'merged'
    if (args[0] === 'merge-base' && !heldMain) throw new Error('not an ancestor')
    return ''
  },
  api: (path) => {
    const id = /runs\/(\d+)\/jobs/.exec(path)?.[1]
    if (id) return { total_count: jobs[id].length, jobs: jobs[id] }
    if (path.endsWith('/pulls')) return [{ number: 7, merged_at: 'x', base: { ref: 'main' }, head: { sha: 'h', repo: { full_name: 'o/r' } } }]
    return { workflow_runs: path.includes('event=schedule') ? schedule : path.includes('event=workflow_dispatch') ? dispatch : pull }
  },
})
const tag = { repo: 'o/r', event: 'push', ref: 'refs/tags/v1.0.0', now }
const main = { repo: 'o/r', event: 'push', ref: 'refs/heads/main', before: 'b', code: true, docs: false, now }

test('a tag takes a full green run, and never an older one than a red run on the same files', () => {
  const green = run({ id: 1 })
  const red = run({ id: 2, conclusion: 'failure', created_at: '2027-01-01T08:00:00Z' })
  assert.equal(findRun(tag, world({ dispatch: [green], jobs: { 1: full() } })), green)
  assert.equal(findRun(tag, world({ dispatch: [green], schedule: [red], jobs: { 1: full() } })), null)
  assert.equal(findRun(tag, world({ dispatch: [green, { ...red, conclusion: 'cancelled' }], jobs: { 1: full() } })), green)
  const later = run({ id: 3, created_at: '2027-01-01T09:00:00Z' })
  assert.equal(findRun(tag, world({ dispatch: [later], schedule: [red], jobs: { 3: full() } })), later, 'green again after the red one')
  assert.equal(findRun(tag, world({ dispatch: [green], jobs: { 1: full().slice(1) } })), null)
  assert.equal(findRun(tag, world({ pull: [green], jobs: { 1: full() } })), null, 'a pull request is no evidence for a tag')
})

test('a push to main takes its pull request only when that tested the merged files and these tests', () => {
  const green = run({ id: 1 })
  assert.equal(findRun(main, world({ pull: [green], jobs: { 1: full() } })), green)
  assert.throws(() => findRun(main, world({ pull: [green], jobs: { 1: full() }, heldMain: false })))
  const docsOnly = full().map((j) => (j.name.startsWith('Web (') ? { ...j, conclusion: 'skipped' } : j))
  assert.equal(findRun(main, world({ pull: [green], jobs: { 1: docsOnly } })), null, 'it skipped the web tests main wants')
  assert.equal(findRun(main, world({ pull: [run({ id: 2, conclusion: 'failure', created_at: '2027-01-01T09:00:00Z' }), green], jobs: { 1: full() } })), null)
})

test('no other event asks', () => {
  for (const over of [{ event: 'pull_request' }, { event: 'workflow_dispatch' }, { ref: 'refs/heads/other' }]) assert.equal(findRun({ ...main, ...over }, {}), null)
})
