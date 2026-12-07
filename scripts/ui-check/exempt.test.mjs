// Fixtures for the focus exemption count (design-workbench-hardening, "Accessibility gate on
// stories"): run by `make ui-lint`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { focusExemptProblems } from './exempt.mjs'

test('the current list is within its max', () => {
  assert.deepEqual(focusExemptProblems({ max: 0, elements: [] }), [])
  assert.deepEqual(focusExemptProblems({ max: 2, elements: ['li.a', 'li.b'] }), [])
})

test('an entry added without raising max is reported', () => {
  const problems = focusExemptProblems({ max: 1, elements: ['li.a', 'li.b'] })
  assert.equal(problems.length, 1)
  assert.match(problems[0], /2 entries, above its max of 1/)
})

test('a missing or negative max is reported', () => {
  assert.equal(focusExemptProblems({ elements: [] }).length, 1)
  assert.equal(focusExemptProblems({ max: -1, elements: [] }).length, 1)
})

test('a malformed elements list is reported', () => {
  assert.equal(focusExemptProblems({ max: 0, elements: 'li.a' }).length, 1)
})
