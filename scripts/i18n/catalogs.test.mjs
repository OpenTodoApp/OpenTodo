import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogText, mergeCatalogs } from './catalogs.mjs'

test('a catalog is written in the order of its messages', () => {
  assert.equal(catalogText({ b: '2', a: '1', B: '3' }), '{\n  "B": "3",\n  "a": "1",\n  "b": "2"\n}\n')
})

test('a merge keeps what each side added, changed and removed', () => {
  const base = { same: 's', edited: 'old', dropped: 'd', theirsDropped: 'd' }
  const ours = { same: 's', edited: 'new', theirsDropped: 'd', mine: 'm' }
  const theirs = { same: 's', edited: 'old', dropped: 'd', yours: 'y' }
  assert.deepEqual(mergeCatalogs(base, ours, theirs), { merged: { same: 's', edited: 'new', mine: 'm', yours: 'y' }, conflicts: [] })
})

test('a message both sides translated differently is a conflict, the same translation is not', () => {
  assert.deepEqual(mergeCatalogs({}, { a: '1', b: '2' }, { a: '1', b: '3' }).conflicts, ['b'])
  assert.deepEqual(mergeCatalogs({ a: '0' }, { a: '1' }, {}).conflicts, ['a'])
})
