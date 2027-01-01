import test from 'node:test'
import assert from 'node:assert/strict'
import { pullRequestPassed, sameFiles, TESTS, testedEverything } from './ci-tested.mjs'

const now = Date.parse('2027-01-01T12:00:00Z')
const want = { repo: 'o/r', tree: 't', now, hours: 24 }
const run = (over = {}) => ({
  status: 'completed', conclusion: 'success', path: '.github/workflows/ci.yml', created_at: '2027-01-01T02:00:00Z',
  head_repository: { full_name: 'o/r' }, head_commit: { tree_id: 't' }, ...over,
})
const full = () => [...Object.values(TESTS).map((p) => `${p}1/2)`), 'Linux packages (ot, server)', 'CI result'].map((name) => ({ name, conclusion: 'success' }))

test('only a green, recent run of this workflow and repository on the same tree counts', () => {
  assert.ok(sameFiles(run(), want))
  assert.ok(sameFiles(run({ path: '.github/workflows/ci.yml@refs/heads/main' }), want))
  for (const over of [
    { conclusion: 'failure' }, { conclusion: 'cancelled' }, { status: 'in_progress', conclusion: null },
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

test('a pull request counts when its result passed and no job ended badly', () => {
  const jobs = [{ name: 'CI result', conclusion: 'success' }, { name: 'Web (1/3)', conclusion: 'success' }, { name: 'iOS (build and test)', conclusion: 'skipped' }]
  assert.ok(pullRequestPassed(jobs))
  assert.ok(!pullRequestPassed(jobs.slice(1)))
  assert.ok(!pullRequestPassed([...jobs, { name: 'Server (test, build)', conclusion: 'abandoned' }]))
})
