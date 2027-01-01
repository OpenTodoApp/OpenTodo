import test from 'node:test'
import assert from 'node:assert/strict'
import { commitToTag, newestVersion, reminder } from './tag-reminder.mjs'

test('the newest version is the first heading, a candidate included, never Unreleased', () => {
  assert.equal(newestVersion('## [Unreleased]\n\n## [1.36.0] - 2027-01-01\n## [1.35.0]'), '1.36.0')
  assert.equal(newestVersion('## [2.0.0-rc.1] - 2027-01-01\n## [1.36.0]'), '2.0.0-rc.1')
  assert.equal(newestVersion('## [Unreleased]'), null)
})

test('the tag goes on the tested head of a merge commit, and on the commit of a squash', () => {
  assert.equal(commitToTag('merge', ['main', 'head'], 'head'), 'head')
  assert.equal(commitToTag('squash', ['main'], 'head'), 'squash')
})

test('the comment mentions the maintainer and gives the whole command', () => {
  const body = reminder({ version: '1.36.0', commit: 'abc', maintainer: 'pixari', repo: 'o/r' })
  assert.match(body, /^@pixari 1\.36\.0 /)
  assert.match(body, /^git tag -a v1\.36\.0 -m "OpenTodo 1\.36\.0" abc$/m)
  assert.match(body, /^git push origin v1\.36\.0$/m)
})
