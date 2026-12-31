// The package manager manifests of `ot` (OpenSpec change ot-package-managers D2): every
// channel's files match the reviewed golden copies, are valid for their format, name only
// the release's own downloads with their SHA-256, and a candidate or an incomplete
// SHA256SUMS writes nothing.
// Run: node --test scripts/release/packages.test.mjs
// After a deliberate change to a manifest: UPDATE_PACKAGES_GOLDEN=1 node --test scripts/release/packages.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { CHANNELS, manifests, parseSums, releaseVersion } from './packages.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixtures = path.join(here, 'testdata/packages')
const golden = path.join(fixtures, 'golden')
const sumsText = readFileSync(path.join(fixtures, 'SHA256SUMS'), 'utf8')
const sums = parseSums(sumsText)

const filesUnder = (dir) => readdirSync(dir, { recursive: true }).filter((f) => statSync(path.join(dir, f)).isFile()).map((f) => f.split(path.sep).join('/')).sort()
const has = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test('every channel matches its reviewed golden files', () => {
  const files = manifests('v1.16.0', sumsText)
  if (process.env.UPDATE_PACKAGES_GOLDEN) {
    rmSync(golden, { recursive: true, force: true })
    for (const [rel, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(golden, rel)), { recursive: true })
      writeFileSync(path.join(golden, rel), content)
    }
  }
  assert.deepEqual(Object.keys(files).sort(), filesUnder(golden), 'the same files as the golden copies')
  for (const [rel, content] of Object.entries(files)) assert.equal(content, readFileSync(path.join(golden, rel), 'utf8'), rel)
})

test('a manifest names only the release downloads, each with its SHA-256 from SHA256SUMS', () => {
  const files = manifests('1.16.0', sumsText)
  for (const [rel, content] of Object.entries(files)) {
    for (const [, url] of content.matchAll(/(https:\/\/github\.com\/\S+?\/releases\/download\/[^\s"'#<)]+)/g)) {
      assert.match(url, /^https:\/\/github\.com\/OpenTodoApp\/OpenTodo\/releases\/download\/v1\.16\.0\/(ot|opentodo)-(darwin|linux|windows)-(amd64|arm64)(\.exe)?$/, `${rel}: ${url}`)
      const asset = url.split('/').pop()
      assert.ok(content.toLowerCase().includes(sums[asset]), `${rel} carries the SHA-256 of ${asset}`)
    }
  }
  // Each platform a channel serves, once.
  const count = (rel, asset) => (files[rel].match(new RegExp(`/${escapeRegExp(asset)}\\b`, 'g')) ?? []).length
  for (const a of ['ot-darwin-amd64', 'ot-darwin-arm64', 'ot-linux-amd64', 'ot-linux-arm64']) assert.equal(count('homebrew/Formula/opentodo-cli.rb', a), 1, a)
  for (const a of ['opentodo-darwin-amd64', 'opentodo-darwin-arm64', 'opentodo-linux-amd64', 'opentodo-linux-arm64']) assert.equal(count('homebrew/Formula/opentodo.rb', a), 1, a)
  for (const a of ['ot-windows-amd64.exe', 'ot-windows-arm64.exe']) assert.equal(count('scoop/bucket/opentodo-cli.json', a), 1, a)
})

test('each format parses', (t) => {
  const files = manifests('1.16.0', sumsText)
  const scoop = JSON.parse(files['scoop/bucket/opentodo-cli.json'])
  assert.equal(scoop.version, '1.16.0')
  assert.equal(scoop.bin, 'ot.exe')
  const dir = mkdtempSync(path.join(tmpdir(), 'packages-'))
  try {
    for (const [rel, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
      writeFileSync(path.join(dir, rel), content)
    }
    execFileSync('bash', ['-n', path.join(dir, 'aur/PKGBUILD')])
    if (!has('ruby')) {
      t.diagnostic('ruby is not installed: the formula, YAML and XML checks were skipped')
      return
    }
    execFileSync('ruby', ['-c', path.join(dir, 'homebrew/Formula/opentodo-cli.rb')], { stdio: 'pipe' })
    execFileSync('ruby', ['-c', path.join(dir, 'homebrew/Formula/opentodo.rb')], { stdio: 'pipe' })
    execFileSync('ruby', ['-ryaml', '-e', 'ARGV.each { |f| YAML.load_file(f) }', ...Object.keys(files).filter((f) => f.endsWith('.yaml')).map((f) => path.join(dir, f))])
    execFileSync('ruby', ['-rrexml/document', '-e', 'REXML::Document.new(File.read(ARGV[0]))', path.join(dir, 'chocolatey/opentodo-cli.nuspec')])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Skipped on macOS: `source PKGBUILD` finds /usr/bin/PKGBUILD on the PATH there, before the
// recipe in the temporary directory. Linux CI runs it.
test('the AUR package installs ot and its completion from the release binary', { skip: process.platform === 'darwin' && 'source PKGBUILD resolves /usr/bin/PKGBUILD on macOS' }, () => {
  const pkgbuild = manifests('1.16.0', sumsText, ['aur'])['aur/PKGBUILD']
  const dir = mkdtempSync(path.join(tmpdir(), 'aur-'))
  try {
    // A stand-in binary that answers `completion <shell>` like ot.
    mkdirSync(path.join(dir, 'src'))
    const bin = path.join(dir, 'src/ot-linux-arm64-1.16.0')
    writeFileSync(bin, '#!/bin/sh\necho "# completion for $2"\n', { mode: 0o755 })
    writeFileSync(path.join(dir, 'PKGBUILD'), pkgbuild)
    execFileSync('bash', ['-c', 'set -e; source PKGBUILD; srcdir=$PWD/src; pkgdir=$PWD/pkg; CARCH=aarch64; package'], { cwd: dir })
    assert.deepEqual(filesUnder(path.join(dir, 'pkg')), [
      'usr/bin/ot',
      'usr/share/bash-completion/completions/ot',
      'usr/share/fish/vendor_completions.d/ot.fish',
      'usr/share/zsh/site-functions/_ot',
    ])
    assert.equal(readFileSync(path.join(dir, 'pkg/usr/share/zsh/site-functions/_ot'), 'utf8'), '# completion for zsh\n')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('.SRCINFO agrees with the PKGBUILD', () => {
  const f = manifests('1.16.0', sumsText, ['aur'])
  const info = f['aur/.SRCINFO']
  for (const [k, v] of [['pkgver', '1.16.0'], ['sha256sums_x86_64', sums['ot-linux-amd64']], ['sha256sums_aarch64', sums['ot-linux-arm64']]]) {
    assert.match(info, new RegExp(`^\\t${k} = ${v}$`, 'm'), k)
    assert.ok(f['aur/PKGBUILD'].includes(v), `PKGBUILD has ${k} ${v}`)
  }
})

test('a release candidate or another version publishes to no package manager', () => {
  for (const v of ['1.16.0-rc.1', 'v1.16.0-rc.1', '1.16', 'main', '']) assert.throws(() => manifests(v, sumsText), /not a final release version/, v)
  assert.equal(releaseVersion('v1.16.0'), '1.16.0')
})

test('an incomplete or malformed SHA256SUMS writes nothing', () => {
  const without = sumsText.split('\n').filter((l) => !l.endsWith('ot-windows-arm64.exe')).join('\n')
  assert.throws(() => manifests('1.16.0', without), /SHA256SUMS has no ot-windows-arm64\.exe/)
  assert.throws(() => manifests('1.16.0', sumsText + 'abc  ot-linux-amd64\n'), /malformed SHA256SUMS line/)
  assert.throws(() => manifests('1.16.0', sumsText, ['snap']), /unknown channel snap/)
})

test('the command line writes the files of the channels it names', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'packages-cli-'))
  try {
    execFileSync('node', [path.join(here, 'packages.mjs'), 'v1.16.0', path.join(fixtures, 'SHA256SUMS'), dir, '--channel', 'scoop', '--channel', 'aur'], { stdio: 'pipe' })
    assert.deepEqual(filesUnder(dir), ['aur/.SRCINFO', 'aur/PKGBUILD', 'scoop/bucket/opentodo-cli.json'])
    const r = spawnSync('node', [path.join(here, 'packages.mjs'), 'v1.16.0-rc.1', path.join(fixtures, 'SHA256SUMS'), path.join(dir, 'rc')], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /not a final release version/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
  assert.deepEqual(CHANNELS, ['homebrew', 'scoop', 'winget', 'chocolatey', 'aur'])
})
