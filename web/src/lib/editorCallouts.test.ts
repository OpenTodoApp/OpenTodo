// @vitest-environment happy-dom
// Callouts in the editor (OpenSpec change note-callouts): the quote is drawn as a box of
// its kind, its marker as the kind's name, and as typed while the caret is on it.
import { TextSelection } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { afterEach, describe, expect, it } from 'vitest'
import { parseMarkdown } from './richtextMarkdown'
import { createState, type EditorHooks } from './richtextEditor'

const hooks = (): EditorHooks => ({ askLink: () => null, onEscape: () => {}, size: () => 0 })
const views: EditorView[] = []
afterEach(() => { for (const v of views.splice(0)) v.destroy() })

function editor(src: string) {
  const v = new EditorView(document.createElement('div'), { state: createState(parseMarkdown(src), hooks()) })
  views.push(v)
  return v
}

describe('a callout in the editor', () => {
  it('is a box of its kind with the marker drawn as the name', () => {
    const v = editor('> [!TIP] Measure twice\n\nAfter')
    v.dispatch(v.state.tr.setSelection(TextSelection.atEnd(v.state.doc)))
    const box = v.dom.querySelector('blockquote.md-callout') as HTMLElement
    expect(box.dataset.callout).toBe('tip')
    const marker = box.querySelector('.md-callout__marker') as HTMLElement
    expect(marker.textContent).toBe('[!TIP]')
    expect(marker.dataset.label).toBe('Tip')
  })

  it('shows the marker as typed while the caret is on it', () => {
    const v = editor('> [!NOTE] Hello')
    v.dom.dispatchEvent(new FocusEvent('focus'))
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4)))
    expect(v.dom.querySelector('.md-callout__marker')).toBeNull()
    expect(v.dom.querySelector('blockquote.md-callout')).not.toBeNull()
  })

  it('shows the name when the note opens with the caret at its start, until the editor has focus', () => {
    const v = editor('> [!NOTE] Hello')
    expect(v.state.selection.head).toBeLessThanOrEqual(4)
    expect(v.dom.querySelector('.md-callout__marker')).not.toBeNull()
  })

  it('leaves an ordinary quote alone', () => {
    const v = editor('> Just a quote')
    expect(v.dom.querySelector('.md-callout')).toBeNull()
  })
})
