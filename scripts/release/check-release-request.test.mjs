// scripts/release/check-release-request.sh: a release request names a new version, a commit on
// main and a CHANGELOG.md section for that version (OpenSpec change one-tap-release).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const script = path.resolve(import.meta.dirname, 'check-release-request.sh')
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', GITHUB_SHA: '' }

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), 'release-request-'))
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
  const remote = path.join(dir, 'remote')
  git(dir, 'init', '-q', '-b', 'main', remote)
  const changelog = (versions) => {
    writeFileSync(path.join(remote, 'CHANGELOG.md'), `# Changelog\n\n${versions.map((v) => `## [${v}] - 2027-01-01\n\n- Something.\n`).join('\n')}`)
    git(remote, 'add', 'CHANGELOG.md')
  }
  changelog(['1.0.0'])
  git(remote, 'commit', '-q', '-m', 'Release 1.0.0')
  git(remote, 'tag', 'v1.0.0')
  changelog(['1.1.0', '1.0.0'])
  git(remote, 'commit', '-q', '-m', 'Release 1.1.0')
  git(remote, 'checkout', '-q', '-b', 'feature')
  changelog(['1.2.0', '1.1.0', '1.0.0'])
  git(remote, 'commit', '-q', '-m', 'never merged')
  git(remote, 'checkout', '-q', 'main')
  const clone = path.join(dir, 'clone')
  git(dir, 'clone', '-q', remote, clone)
  git(clone, 'fetch', '-q', 'origin', 'feature:feature')
  const sha = (ref) => git(clone, 'rev-parse', ref)
  const run = (version, commit) => spawnSync('sh', [script, version, commit], { cwd: clone, env, encoding: 'utf8' })
  return { dir, sha, run }
}

test('a new version on a commit of main with its changelog section is ready', () => {
  const { dir, sha, run } = setup()
  try {
    const ok = run('1.1.0', sha('origin/main'))
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /ready/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an existing tag, a commit off main, a missing section or a malformed request is refused', () => {
  const { dir, sha, run } = setup()
  try {
    const cases = [
      [['1.0.0', sha('origin/main~1')], /already exists/],
      [['1.2.0', sha('feature')], /not on main/],
      [['1.3.0', sha('origin/main')], /no section for 1\.3\.0/],
      [['1.1', sha('origin/main')], /not a release version/],
      [['v1.1.0', sha('origin/main')], /not a release version/],
      [['1.1.0; rm -rf /', sha('origin/main')], /not a release version/],
      [['1.1.0', 'main'], /not a full commit SHA/],
      [['1.1.0', sha('origin/main').slice(0, 7)], /not a full commit SHA/],
    ]
    for (const [[version, commit], want] of cases) {
      const r = run(version, commit)
      assert.equal(r.status, 1, `${version} ${commit}`)
      assert.match(r.stderr, want, `${version} ${commit}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a release candidate needs a section of its own', () => {
  const { dir, sha, run } = setup()
  try {
    assert.equal(run('1.1.0-rc.1', sha('origin/main')).status, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
