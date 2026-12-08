// The signed APT repository of `ot` (OpenSpec change ot-package-managers D5): the indexes list
// every package with its size and SHA-256, Release lists the indexes, InRelease and
// Release.gpg verify with the published opentodo.asc, only the five newest versions stay, and
// opentodo.repo points DNF at the same key. The RPM half runs in Fedora on CI (Docker), so
// these tests leave it out (LINUX_REPO_RPM=skip). They need dpkg-deb and gpg, and skip without.
// Run: node --test scripts/release/linux-repo.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const script = fileURLToPath(new URL('./linux-repo.sh', import.meta.url))
const has = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function deb(dir, version, arch) {
  const root = path.join(dir, `build-${version}-${arch}`)
  mkdirSync(path.join(root, 'DEBIAN'), { recursive: true })
  mkdirSync(path.join(root, 'usr/bin'), { recursive: true })
  writeFileSync(path.join(root, 'usr/bin/ot'), `#!/bin/sh\necho ot v${version}\n`, { mode: 0o755 })
  writeFileSync(path.join(root, 'DEBIAN/control'), `Package: opentodo-cli\nVersion: ${version}-1\nArchitecture: ${arch}\nMaintainer: OpenTodo <info@open-todo.app>\nDescription: test package\n`)
  execFileSync('dpkg-deb', ['--build', '--root-owner-group', root, path.join(dir, 'incoming', `opentodo-cli_${version}-1_${arch}.deb`)], { stdio: 'ignore' })
}

test('the APT repository is signed, complete and keeps the five newest versions', (t) => {
  if (!has('dpkg-deb') || !has('gpg')) return t.skip('dpkg-deb or gpg is not installed')
  const dir = mkdtempSync(path.join(tmpdir(), 'linux-repo-'))
  try {
    const gnupg = path.join(dir, 'gnupg')
    mkdirSync(gnupg)
    chmodSync(gnupg, 0o700)
    const env = { ...process.env, GNUPGHOME: gnupg }
    execFileSync('gpg', ['--batch', '--passphrase', 'pw', '--pinentry-mode', 'loopback', '--quick-gen-key', 'OpenTodo test <test@example.invalid>', 'ed25519', 'sign', 'never'], { env, stdio: 'ignore' })
    const key = execFileSync('gpg', ['--batch', '--passphrase', 'pw', '--pinentry-mode', 'loopback', '--armor', '--export-secret-keys'], { env, encoding: 'utf8' })
    mkdirSync(path.join(dir, 'incoming'))
    const site = path.join(dir, 'site')
    mkdirSync(site)
    const run = () => execFileSync('sh', [script, site, path.join(dir, 'incoming')], { env: { ...process.env, SIGNING_KEY: key, SIGNING_PASSPHRASE: 'pw', LINUX_REPO_RPM: 'skip' }, stdio: 'pipe' })
    // Six releases, one per run, as the publish job adds them; 1.10.0 sorts after 1.9.0.
    for (const v of ['1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0', '1.11.0']) {
      rmSync(path.join(dir, 'incoming'), { recursive: true, force: true })
      mkdirSync(path.join(dir, 'incoming'))
      for (const arch of ['amd64', 'arm64']) deb(dir, v, arch)
      run()
    }
    const pool = path.join(site, 'deb/pool/main/o/opentodo-cli')
    const kept = readdirSync(pool).filter((f) => f.endsWith('_amd64.deb')).sort()
    assert.deepEqual(kept, ['1.10.0', '1.11.0', '1.7.0', '1.8.0', '1.9.0'].map((v) => `opentodo-cli_${v}-1_amd64.deb`), 'the oldest version, 1.6.0, is gone')

    const dists = path.join(site, 'deb/dists/stable')
    const packages = readFileSync(path.join(dists, 'main/binary-arm64/Packages'), 'utf8')
    const entries = packages.trim().split('\n\n')
    assert.equal(entries.length, 5)
    for (const e of entries) {
      const file = path.join(site, 'deb', e.match(/^Filename: (.+)$/m)[1])
      assert.ok(existsSync(file), file)
      assert.equal(e.match(/^SHA256: (.+)$/m)[1], sha256(file))
      assert.equal(Number(e.match(/^Size: (\d+)$/m)[1]), readFileSync(file).length)
      assert.match(e, /^Architecture: arm64$/m)
    }
    const release = readFileSync(path.join(dists, 'Release'), 'utf8')
    for (const f of ['main/binary-amd64/Packages', 'main/binary-amd64/Packages.gz', 'main/binary-arm64/Packages', 'main/binary-arm64/Packages.gz']) {
      const m = release.match(new RegExp(`^ ([0-9a-f]{64}) (\\d+) ${escapeRegExp(f)}$`, 'm'))
      assert.ok(m, `Release lists ${f}`)
      assert.equal(m[1], sha256(path.join(dists, f)))
    }

    // A machine that only has the published public key verifies both signatures.
    const verify = path.join(dir, 'verify')
    mkdirSync(verify)
    chmodSync(verify, 0o700)
    const venv = { ...process.env, GNUPGHOME: verify }
    execFileSync('gpg', ['--batch', '--import', path.join(site, 'opentodo.asc')], { env: venv, stdio: 'ignore' })
    execFileSync('gpg', ['--batch', '--verify', path.join(dists, 'InRelease')], { env: venv, stdio: 'ignore' })
    execFileSync('gpg', ['--batch', '--verify', path.join(dists, 'Release.gpg'), path.join(dists, 'Release')], { env: venv, stdio: 'ignore' })
    assert.doesNotMatch(readFileSync(path.join(site, 'opentodo.asc'), 'utf8'), /PRIVATE KEY/, 'only the public key is published')

    const repo = readFileSync(path.join(site, 'opentodo.repo'), 'utf8')
    assert.match(repo, /^baseurl=https:\/\/opentodoapp\.github\.io\/packages\/rpm\/\$basearch$/m)
    assert.match(repo, /^gpgcheck=1$/m)
    assert.match(repo, /^repo_gpgcheck=1$/m)
    assert.match(repo, /^gpgkey=https:\/\/opentodoapp\.github\.io\/packages\/opentodo\.asc$/m)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('without a signing key nothing is written', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'linux-repo-'))
  try {
    const r = spawnSync('sh', [script, dir, dir], { encoding: 'utf8', env: { ...process.env, SIGNING_KEY: '' } })
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /SIGNING_KEY is not set/)
    assert.deepEqual(readdirSync(dir), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
