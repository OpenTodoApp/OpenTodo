// The verdict of the package manager install check (OpenSpec change ot-package-managers D7).
// Run: node --test scripts/release/packages-check.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { reported, verdict } from './packages-check.mjs'

const releasedAt = '2026-12-10T12:00:00Z'
const day = (n) => new Date(Date.parse(releasedAt) + n * 86_400_000)
const json = (v) => JSON.stringify({ output_version: 1, version: v })

test('the release version installed is ok, with or without the v', () => {
  assert.equal(verdict({ channel: 'homebrew', expected: 'v1.16.0', got: json('v1.16.0'), releasedAt, now: day(0) }).status, 'ok')
  assert.equal(verdict({ channel: 'apt', expected: '1.16.0', got: json('1.16.0'), releasedAt, now: day(0) }).status, 'ok')
})

test('another version fails, naming the channel', () => {
  const r = verdict({ channel: 'homebrew', expected: '1.16.0', got: json('v1.15.0'), releasedAt, now: day(0) })
  assert.equal(r.status, 'failed')
  assert.equal(r.message, 'homebrew: reports 1.15.0, expected 1.16.0')
})

test('a channel that did not install fails', () => {
  const r = verdict({ channel: 'aur', expected: '1.16.0', got: '', releasedAt, now: day(0) })
  assert.equal(r.status, 'failed')
  assert.match(r.message, /^aur: did not install ot 1\.16\.0$/)
})

test('winget and Chocolatey are pending for three days, then fail', () => {
  for (const channel of ['winget', 'chocolatey']) {
    assert.equal(verdict({ channel, expected: '1.16.0', got: json('v1.15.0'), releasedAt, now: day(1) }).status, 'pending', `${channel} day 1`)
    assert.equal(verdict({ channel, expected: '1.16.0', got: '', releasedAt, now: day(2.9) }).status, 'pending', `${channel} not served yet`)
    assert.equal(verdict({ channel, expected: '1.16.0', got: json('v1.15.0'), releasedAt, now: day(4) }).status, 'failed', `${channel} day 4`)
  }
  // Every other channel publishes at once: no grace.
  assert.equal(verdict({ channel: 'scoop', expected: '1.16.0', got: json('v1.15.0'), releasedAt, now: day(1) }).status, 'failed')
})

test('the server\'s formula is judged like the others, under its own name', () => {
  const server = { channel: 'homebrew-server', expected: '1.32.0', releasedAt, now: day(1) }
  assert.deepEqual(verdict({ ...server, got: '{"version":"v1.32.0"}' }), { status: 'ok', message: 'homebrew-server: opentodo 1.32.0' })
  assert.equal(verdict({ ...server, got: '' }).message, 'homebrew-server: did not install opentodo 1.32.0')
})

test('a channel without its credential is skipped, not failed', () => {
  const r = verdict({ channel: 'chocolatey', expected: '1.16.0', got: '', releasedAt, now: day(10), skipped: true })
  assert.equal(r.status, 'skipped')
})

test('an output that is not ot version --json reports nothing', () => {
  for (const got of ['', 'ot v1.16.0', '{"version": 1}', '{']) assert.equal(reported(got), null, got)
})

test('the command line exits 1 only on a failure and prints a workflow annotation', () => {
  const script = fileURLToPath(new URL('./packages-check.mjs', import.meta.url))
  const run = (...args) => spawnSync('node', [script, ...args], { encoding: 'utf8' })
  const fail = run('--channel', 'dnf', '--expected', '1.16.0', '--released-at', releasedAt, '--got', json('v1.15.0'))
  assert.equal(fail.status, 1)
  assert.match(fail.stdout, /^::error::dnf: reports 1\.15\.0, expected 1\.16\.0$/m)
  const pending = run('--channel', 'winget', '--expected', '1.16.0', '--released-at', new Date().toISOString())
  assert.equal(pending.status, 0)
  assert.match(pending.stdout, /^::warning::winget: pending review/m)
  const skipped = run('--channel', 'aur', '--expected', '1.16.0', '--released-at', releasedAt, '--skipped')
  assert.equal(skipped.status, 0)
  assert.equal(run('--channel', 'aur').status, 2)
})
