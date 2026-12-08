// Publishing to a manifest repository (OpenSpec change ot-package-managers D4): the files
// land in one commit, a run again commits nothing, files the command deletes are deleted,
// and nothing is pushed without a token. A local bare repository stands in for GitHub.
// Run: node --test scripts/release/publish-repo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const publish = path.join(here, 'publish-repo.sh')
const copy = path.join(here, 'copy-into.sh')
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()

function remote() {
  const dir = mkdtempSync(path.join(tmpdir(), 'publish-repo-'))
  git(dir, 'init', '--quiet', '--bare', '--initial-branch=main', 'remote.git')
  git(dir, 'clone', '--quiet', path.join(dir, 'remote.git'), 'seed')
  writeFileSync(path.join(dir, 'seed/README.md'), 'manifests only\n')
  git(path.join(dir, 'seed'), 'add', '.')
  git(path.join(dir, 'seed'), '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '--quiet', '-m', 'init')
  git(path.join(dir, 'seed'), 'push', '--quiet', 'origin', 'HEAD:main')
  return dir
}

test('files land in one commit, and a run again commits nothing', () => {
  const dir = remote()
  try {
    mkdirSync(path.join(dir, 'src/Formula'), { recursive: true })
    writeFileSync(path.join(dir, 'src/Formula/opentodo-cli.rb'), 'class OpentodoCli < Formula\nend\n')
    const env = { ...process.env, PUBLISH_TOKEN: 'test', PUBLISH_REMOTE: `file://${dir}/remote.git` }
    const first = execFileSync('sh', [publish, 'OpenTodoApp/homebrew-tap', 'opentodo-cli 1.16.0', copy, path.join(dir, 'src')], { env, encoding: 'utf8' })
    assert.match(first, /pushed "opentodo-cli 1\.16\.0"/)
    const second = execFileSync('sh', [publish, 'OpenTodoApp/homebrew-tap', 'opentodo-cli 1.16.0', copy, path.join(dir, 'src')], { env, encoding: 'utf8' })
    assert.match(second, /nothing to change/)
    const bare = path.join(dir, 'remote.git')
    assert.deepEqual(git(bare, 'log', '--format=%s', 'main').split('\n'), ['opentodo-cli 1.16.0', 'init'])
    assert.deepEqual(git(bare, 'ls-tree', '-r', '--name-only', 'main').split('\n'), ['Formula/opentodo-cli.rb', 'README.md'])
    assert.equal(git(bare, 'log', '-1', '--format=%an', 'main'), 'opentodo-packages[bot]')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a file the command removes is removed from the repository', () => {
  const dir = remote()
  try {
    const env = { ...process.env, PUBLISH_TOKEN: 'test', PUBLISH_REMOTE: `file://${dir}/remote.git` }
    execFileSync('sh', [publish, 'OpenTodoApp/packages', 'prune', 'sh', '-c', 'rm "$REPO_DIR/README.md"'], { env, stdio: 'pipe' })
    assert.equal(git(path.join(dir, 'remote.git'), 'ls-tree', '-r', '--name-only', 'main'), '')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('without a token nothing is cloned or pushed', () => {
  const r = spawnSync('sh', [publish, 'OpenTodoApp/homebrew-tap', 'x', 'true'], { encoding: 'utf8', env: { ...process.env, PUBLISH_TOKEN: '' } })
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /PUBLISH_TOKEN is not set/)
})
