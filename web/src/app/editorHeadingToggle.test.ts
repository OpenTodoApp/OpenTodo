// @vitest-environment happy-dom
// Out of a heading without a keyboard (Discord feedback, 2026-12-23): a second tap on
// Heading 1 takes the heading off, and Normal text is offered on a heading or a code block.
import { TextSelection } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { afterEach, describe, expect, it } from 'vitest'
import { renderMarkdown, type RNode } from '../lib/richtext'
import { createState, pmToModel, type EditorHooks } from '../lib/richtextEditor'
import { editorCommands, type CommandEnv } from './editorCommands'

const hooks = (): EditorHooks => ({ askLink: () => null, onEscape: () => {}, size: () => 0 })
const env = {} as CommandEnv
const views: EditorView[] = []
afterEach(() => { for (const v of views.splice(0)) v.destroy() })

function viewOf(doc: RNode[], caretIn: string): EditorView {
  const v = new EditorView(document.createElement('div'), { state: createState(doc, hooks()) })
  views.push(v)
  let at = -1
  v.state.doc.descendants((n, pos) => { if (at < 0 && n.isText && n.text === caretIn) at = pos + 1 })
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at)))
  return v
}
const para = (text: string) => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] }) as unknown as RNode
const cmd = (id: string) => editorCommands().find((c) => c.id === id)!
const md = (v: EditorView) => renderMarkdown(pmToModel(v.state.doc))

describe('Leaving a heading', () => {
  it('a second Heading 1 takes the heading off', () => {
    const v = viewOf([para('Groceries')], 'Groceries')
    cmd('h1').run(v, env)
    expect(md(v)).toBe('# Groceries')
    cmd('h1').run(v, env)
    expect(md(v)).toBe('Groceries')
  })

  it('another level changes the heading instead of removing it', () => {
    const v = viewOf([para('Groceries')], 'Groceries')
    cmd('h1').run(v, env)
    cmd('h2').run(v, env)
    expect(md(v)).toBe('## Groceries')
  })

  it('Normal text is offered on a heading and brings the line back', () => {
    const v = viewOf([para('Groceries')], 'Groceries')
    expect(cmd('paragraph').available!(v, env)).toBe(false)
    cmd('h3').run(v, env)
    expect(cmd('paragraph').available!(v, env)).toBe(true)
    cmd('paragraph').run(v, env)
    expect(md(v)).toBe('Groceries')
  })
})
