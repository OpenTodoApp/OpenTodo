// A note's versions (note-versions D1): versions that changed the text, newest first, with the text they left.
import { describe, expect, it } from 'vitest'
import { textVersions } from './NoteVersionsDialog'
import type { Version } from '../../lib/historyVersions'

const v = (id: string, ts: number, changes: Version['changes']): Version => ({ id, ts, firstTs: ts, userId: 'u', device: 'd', changes })
const change = (field: string, to: unknown, lost = false) => ({ field, from: null, to, opIds: [field], lost })

describe('note versions', () => {
  it('keeps the versions that changed the text and reads a document through its projection', () => {
    const out = textVersions([
      v('3', 3, [change('notes_doc', 'ydoc:v1:x')]),
      v('2', 2, [change('labels', ['a'])]),
      v('1', 1, [change('description', 'first text')]),
      v('0', 0, [change('description', 'lost text', true)]),
    ], (doc) => `projected ${doc}`)
    expect(out.map((x) => [x.id, x.text])).toEqual([['3', 'projected ydoc:v1:x'], ['1', 'first text']])
  })
})
