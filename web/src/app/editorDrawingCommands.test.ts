// @vitest-environment happy-dom
// Formula and Diagram in the `/` menu (OpenSpec change note-math-diagrams): each inserts
// a fenced block with a short example, in place of an empty line or after the caret's line.
import { EditorView } from 'prosemirror-view'
import { TextSelection } from 'prosemirror-state'
import { afterEach, describe, expect, it } from 'vitest'
import { renderMarkdown, type RNode } from '../lib/richtext'
import { createState, pmToModel, type EditorHooks } from '../lib/richtextEditor'
import { DIAGRAM_EXAMPLE, FORMULA_EXAMPLE, editorCommands, type CommandEnv } from './editorCommands'

const hooks = (): EditorHooks => ({ askLink: () => null, onEscape: () => {}, size: () => 0 })
const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: text ? [{ text, marks: {} }] : [] }) as unknown as RNode
const env = {} as CommandEnv
const views: EditorView[] = []
afterEach(() => { for (const v of views.splice(0)) v.destroy() })

function viewWith(doc: RNode[], caretAt: (size: number) => number): EditorView {
  const v = new EditorView(document.createElement('div'), { state: createState(doc, hooks()) })
  views.push(v)
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, caretAt(v.state.doc.content.size))))
  return v
}
const cmd = (id: string) => editorCommands().find((c) => c.id === id)!
const md = (v: EditorView) => renderMarkdown(pmToModel(v.state.doc))

describe('Formula and Diagram', () => {
  it('Formula takes the place of an empty line', () => {
    const v = viewWith([para('Pythagoras'), para('')], (size) => size - 1)
    cmd('formula').run(v, env)
    expect(md(v)).toBe('Pythagoras\n\n```math\n' + FORMULA_EXAMPLE + '\n```')
    expect(v.state.selection.$from.parent.type.name).toBe('code_block')
  })

  it('Diagram goes after a line with text', () => {
    const v = viewWith([para('Order of work')], () => 3)
    cmd('diagram').run(v, env)
    expect(md(v)).toBe('Order of work\n\n```mermaid\n' + DIAGRAM_EXAMPLE + '\n```')
  })
})

describe('Callout, Tip and Warning (note-callouts)', () => {
  it('makes the line a callout quote led by its marker', () => {
    const v = viewWith([para('Fitters on Tuesday')], () => 3)
    cmd('callout-warning').run(v, env)
    expect(md(v)).toBe('> [!WARNING]\n> Fitters on Tuesday')
    expect(v.state.selection.$from.parent.textContent).toBe('[!WARNING]\nFitters on Tuesday')
  })

  it('on an empty line leaves the caret after the marker', () => {
    const v = viewWith([para('')], (size) => size - 1)
    cmd('callout').run(v, env)
    expect(md(v)).toBe('> [!NOTE]\n>')
    expect(v.state.selection.from).toBe(v.state.doc.content.size - 2)
  })
})
