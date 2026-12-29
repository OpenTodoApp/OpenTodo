// The release job's asset collection (scripts/release/collect-assets.sh): only the
// files a release ships reach the GitHub release, never the web app's build chunks
// that happen to start with "opentodo-" (v0.20.0 shipped two of them).
// Run: node --test scripts/release/collect-assets.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const script = path.join(here, 'collect-assets.sh')
const root = path.resolve(here, '../..')

const platforms = ['linux-amd64', 'linux-arm64', 'darwin-amd64', 'darwin-arm64', 'windows-amd64', 'windows-arm64', 'freebsd-amd64']
const binaries = platforms.flatMap((p) => {
  const ext = p.startsWith('windows') ? '.exe' : ''
  return [`bin-${p}/opentodo-${p}${ext}`, `bin-${p}/ot-${p}${ext}`]
})

const shipped = [
  ...binaries,
  'opentodo-browser-extension/opentodo-browser-extension-chrome.zip',
  'opentodo-browser-extension/opentodo-browser-extension-firefox.zip',
  'opentodo-agent-skill/opentodo-agent-skill.zip',
  'opentodo-agent-skill/opentodo-mcp-skill.zip',
  'opentodo-android/opentodo-android-0.20.0.apk',
  'opentodo-android/opentodo-android-0.20.0.aab',
  'opentodo-site-bundle-v0.20.0/opentodo-site-bundle-v0.20.0.tar.gz',
  'web-manifest/opentodo-web-manifest-v0.20.0.json',
  // The Linux packages of ot (ot-package-managers D3), as nfpm names them.
  'opentodo-cli-linux-packages/opentodo-cli_0.20.0-1_amd64.deb',
  'opentodo-cli-linux-packages/opentodo-cli_0.20.0-1_arm64.deb',
  'opentodo-cli-linux-packages/opentodo-cli-0.20.0-1.x86_64.rpm',
  'opentodo-cli-linux-packages/opentodo-cli-0.20.0-1.aarch64.rpm',
  'opentodo-cli-linux-packages/opentodo-cli_0.20.0-r1_x86_64.apk',
  'opentodo-cli-linux-packages/opentodo-cli_0.20.0-r1_aarch64.apk',
  // The Linux packages of the server (server-packages D2).
  'opentodo-linux-packages/opentodo_0.20.0-1_amd64.deb',
  'opentodo-linux-packages/opentodo_0.20.0-1_arm64.deb',
  'opentodo-linux-packages/opentodo-0.20.0-1.x86_64.rpm',
  'opentodo-linux-packages/opentodo-0.20.0-1.aarch64.rpm',
]
// What else the run's artifacts hold, some of it named like a release file.
const stray = [
  'web-dist/assets/opentodo-dark-tMkRgx0r.js',
  'web-dist/assets/opentodo-light-BU5bAA6P.js',
  'web-dist/opentodo-dark-tMkRgx0r.js',
  'web-dist/app-manifest.json',
  'web-dist-signed/app-manifest.json',
  'opentodo-obsidian/main.js',
  'opentodo-android-debug/app-debug.apk',
  'opentodo-android-test-report/index.html',
  'ui-check-report-1/opentodo-shot.png',
  'opentodo-android/opentodo-android-0.20.0.apk.idsig',
  'opentodo-cli-linux-packages/opentodo-cli_0.20.0-1_amd64.deb.sig',
  'opentodo-cli-linux-packages/other-tool_1.0.0_amd64.deb',
]

function tree(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'release-assets-'))
  for (const f of files) {
    mkdirSync(path.join(dir, 'artifacts', path.dirname(f)), { recursive: true })
    writeFileSync(path.join(dir, 'artifacts', f), f)
  }
  return dir
}

test('only the files a release ships are collected, with their checksums', () => {
  const dir = tree([...shipped, ...stray])
  try {
    execFileSync('sh', [script, path.join(dir, 'artifacts'), path.join(dir, 'release')], { stdio: 'pipe', cwd: root, env: { ...process.env, GITHUB_REF_NAME: 'v0.20.0' } })
    const got = readdirSync(path.join(dir, 'release')).sort()
    assert.deepEqual(got, [...shipped.map((f) => path.basename(f)), 'SHA256SUMS', 'openapi.json'].sort())
    const sums = readFileSync(path.join(dir, 'release/SHA256SUMS'), 'utf8').trim().split('\n')
    assert.equal(sums.length, shipped.length + 1)
    // The API description of the release, with its version (openapi-description).
    const api = JSON.parse(readFileSync(path.join(dir, 'release/openapi.json'), 'utf8'))
    assert.equal(api.info.version, '0.20.0')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a release without every binary fails', () => {
  const dir = tree(shipped.filter((f) => !f.endsWith('/ot-darwin-arm64')))
  try {
    const r = spawnSync('sh', [script, path.join(dir, 'artifacts'), path.join(dir, 'release')], { encoding: 'utf8' })
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /missing release binary ot-darwin-arm64/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a release without every Linux package fails', () => {
  // One at a time: the client's package never stands in for the server's, nor the other way.
  for (const [gone, message] of [
    ['opentodo-cli-0.20.0-1.aarch64.rpm', 'missing Linux package opentodo-cli-*.aarch64.rpm\n'],
    ['opentodo-0.20.0-1.aarch64.rpm', 'missing Linux package opentodo-[0-9]*.aarch64.rpm\n'],
    ['opentodo_0.20.0-1_amd64.deb', 'missing Linux package opentodo_*_amd64.deb\n'],
  ]) {
    const dir = tree(shipped.filter((f) => !f.endsWith(`/${gone}`)))
    try {
      const r = spawnSync('sh', [script, path.join(dir, 'artifacts'), path.join(dir, 'release')], { encoding: 'utf8' })
      assert.notEqual(r.status, 0)
      assert.equal(r.stderr, message)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
})

test('a candidate\'s packages, spelled the way each format writes a pre-release, are collected', () => {
  const rc = shipped.map((f) => f.replace(/0\.20\.0(-1|-r1)/, '0.20.0~rc.1$1'))
  const dir = tree(rc)
  try {
    execFileSync('sh', [script, path.join(dir, 'artifacts'), path.join(dir, 'release')], { stdio: 'pipe', cwd: root, env: { ...process.env, GITHUB_REF_NAME: 'v0.20.0-rc.1' } })
    const got = readdirSync(path.join(dir, 'release'))
    assert.ok(got.includes('opentodo-cli_0.20.0~rc.1-1_amd64.deb'))
    assert.ok(got.includes('opentodo-cli-0.20.0~rc.1-1.aarch64.rpm'))
    assert.ok(got.includes('opentodo_0.20.0~rc.1-1_amd64.deb'))
    assert.ok(got.includes('opentodo-0.20.0~rc.1-1.aarch64.rpm'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the release job collects its assets with this script', () => {
  const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8')
  const release = ci.slice(ci.indexOf('\n  release:\n'))
  assert.match(release, /scripts\/release\/collect-assets\.sh artifacts release/)
  assert.doesNotMatch(release, /-name 'opentodo-\*'/, 'no catch-all name pattern')
})
