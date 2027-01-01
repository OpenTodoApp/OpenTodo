// scripts/release/check-newest-tag.sh: a re-run publishes only for the newest final release tag
// (OpenSpec change one-tap-release).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const script = path.resolve(import.meta.dirname, 'check-newest-tag.sh')
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }

test('only the newest final tag passes; candidates pass; anything else fails', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'newest-tag-'))
  try {
    const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
    const remote = path.join(dir, 'remote')
    git(dir, 'init', '-q', '-b', 'main', remote)
    git(remote, 'commit', '-q', '--allow-empty', '-m', 'one')
    for (const t of ['v1.9.0', 'v1.10.0', 'v1.10.1', 'v1.11.0-rc.1']) git(remote, 'tag', '-a', t, '-m', t)
    const clone = path.join(dir, 'clone')
    git(dir, 'clone', '-q', remote, clone)
    const run = (tag) => spawnSync('sh', [script, tag], { cwd: clone, env, encoding: 'utf8' })
    assert.equal(run('v1.10.1').status, 0, 'newest final, sorted as versions (1.10 after 1.9)')
    assert.equal(run('v1.11.0-rc.1').status, 0)
    for (const t of ['v1.10.0', 'v1.9.0', 'main', '']) {
      const r = run(t)
      assert.equal(r.status, 1, t)
    }
    assert.match(run('v1.9.0').stderr, /not the newest release \(v1\.10\.1\)/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
