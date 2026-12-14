// The others in the editor (OpenSpec change notes-presence, D3): a caret goes
// to the same words on every device, whatever else changed in the note.
import { describe, expect, it } from 'vitest'
import { EditorState } from 'prosemirror-state'
import { schema } from '../lib/richtextEditor'
import { caretOf, flatten, placeCaret, presencePlugin } from './notePresenceView'

const p = (text: string) => schema.nodes.paragraph.create(null, text ? schema.text(text) : null)
const doc = (...lines: string[]) => schema.nodes.doc.create(null, lines.map(p))

describe('notes presence in the editor', () => {
  it('reads the note as lines of text with a position per character', () => {
    const flat = flatten(doc('Hi', 'there'))
    expect(flat.text).toBe('Hi\nthere')
    expect(flat.pos).toHaveLength(flat.text.length)
    expect(flat.pos[0]).toBe(1)
    expect(flat.pos[3]).toBe(5)
  })

  it('puts a caret back at the same words in the same note', () => {
    const d = doc('Buy milk', 'Call Ada about the trip')
    for (const at of [1, 5, 9, 11, 20, d.content.size - 1]) expect(placeCaret(d, caretOf(d, at))).toBe(at)
  })

  it('follows the words when someone else added a line above', () => {
    const before = doc('Buy milk', 'Call Ada about the trip')
    const at = 11 + 'Call Ada '.length
    const after = doc('New first line', 'Buy milk', 'Call Ada about the trip')
    const placed = placeCaret(after, caretOf(before, at))
    expect(after.textBetween(placed, placed + 5)).toBe('about')
  })

  it('draws one caret per other device, with their name', () => {
    let state = EditorState.create({ doc: doc('Buy milk'), plugins: [presencePlugin] })
    const d = state.doc
    state = state.apply(state.tr.setMeta(presencePlugin, [
      { client: 'c1', user_id: 'u2', name: 'Bea', state: caretOf(d, 5) },
      { client: 'c2', user_id: 'u3', name: 'Cy' },
    ]))
    const found = presencePlugin.getState(state)!.set.find()
    expect(found).toHaveLength(1)
    expect(found[0].from).toBe(5)
  })
})
