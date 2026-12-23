// scripts/release/check-tag-origin.sh: a release tag must point at a commit on main
// or on a release/* branch of the remote.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const script = path.resolve(import.meta.dirname, 'check-tag-origin.sh')
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GITHUB_SHA: '' }

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), 'tag-origin-'))
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
  const remote = path.join(dir, 'remote')
  git(dir, 'init', '-q', '-b', 'main', remote)
  git(remote, 'commit', '-q', '--allow-empty', '-m', 'one')
  git(remote, 'checkout', '-q', '-b', 'release/1.0')
  git(remote, 'commit', '-q', '--allow-empty', '-m', 'fix on the release branch')
  git(remote, 'checkout', '-q', '-b', 'feature', 'main')
  git(remote, 'commit', '-q', '--allow-empty', '-m', 'never merged')
  git(remote, 'checkout', '-q', 'main')
  const clone = path.join(dir, 'clone')
  git(dir, 'clone', '-q', remote, clone)
  git(clone, 'fetch', '-q', 'origin', 'feature:feature')
  const run = (ref) => spawnSync('sh', [script, git(clone, 'rev-parse', ref)], { cwd: clone, env, encoding: 'utf8' })
  return { dir, run }
}

test('a commit on main or a release branch passes, any other commit fails', () => {
  const { dir, run } = setup()
  try {
    assert.equal(run('origin/main').status, 0)
    assert.equal(run('origin/release/1.0').status, 0)
    const other = run('feature')
    assert.equal(other.status, 1)
    assert.match(other.stderr, /not on main or a release\/\* branch/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
