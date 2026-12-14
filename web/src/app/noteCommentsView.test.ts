// Commented passages in the editor (OpenSpec change note-passage-comments, D3).
import { describe, expect, it } from 'vitest'
import { EditorState, TextSelection } from 'prosemirror-state'
import { schema } from '../lib/richtextEditor'
import { noteCommentsPlugin, selectedAnchor } from './noteCommentsView'
import type { EditorView } from 'prosemirror-view'

const p = (text: string) => schema.nodes.paragraph.create(null, schema.text(text))
const doc = (...lines: string[]) => schema.nodes.doc.create(null, lines.map(p))

describe('comments in the editor', () => {
  it('takes the selection as the passage', () => {
    const d = doc('Buy milk', 'Call Ada about the trip')
    const at = 11 + 'Call Ada '.length
    const state = EditorState.create({ doc: d, selection: TextSelection.create(d, at, at + 5) })
    expect(selectedAnchor({ state } as EditorView)).toEqual({ quote: 'about', before: 'Buy milk\nCall Ada ', after: ' the trip' })
    expect(selectedAnchor({ state: EditorState.create({ doc: d }) } as EditorView)).toBeNull()
  })
  it('marks the passage of each open thread, and follows it when lines are added above', () => {
    let state = EditorState.create({ doc: doc('Buy milk', 'Call Ada about the trip'), plugins: [noteCommentsPlugin] })
    state = state.apply(state.tr.setMeta(noteCommentsPlugin, { marked: [{ id: 'c1', anchor: { quote: 'about', before: 'Call Ada ', after: ' the' } }, { id: 'gone', anchor: { quote: 'ferry', before: '', after: '' } }], active: null }))
    const marks = () => noteCommentsPlugin.getState(state)!.set.find()
    expect(marks()).toHaveLength(1)
    expect(state.doc.textBetween(marks()[0].from, marks()[0].to)).toBe('about')
    state = state.apply(state.tr.insert(0, p('New line')))
    expect(state.doc.textBetween(marks()[0].from, marks()[0].to)).toBe('about')
  })
})
