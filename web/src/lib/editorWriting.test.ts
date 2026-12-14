// @vitest-environment happy-dom
// notes-writing: markers around the caret, Backspace undoing an input rule, smart
// typography, plain paste and highlighted code blocks.
import { describe, expect, it } from 'vitest'
import { TextSelection, type EditorState, type Transaction } from 'prosemirror-state'
import { renderMarkdown, type RNode } from './richtext'
import { createState, pastedText, pmToModel, schema, type EditorHooks } from './richtextEditor'
import { caretAfterMark, markerDecorations, stepOutOfMarks } from './editorMarkers'
import { quotesFor, typographyRules } from './editorTypography'
import { grammarOf, highlightDecorations, highlightRuns, loadGrammar } from './editorHighlight'

const p = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })
const hooks = (): EditorHooks => ({ askLink: () => null, onEscape: () => {}, size: () => 0 })

function fakeView(state: EditorState) {
  const v = {
    state, composing: false,
    dispatch: (tr: Transaction) => (v.state = v.state.apply(tr)),
    someProp: () => undefined,
  }
  return v
}
type View = ReturnType<typeof fakeView>
const press = (v: View, key: string) => {
  const ev = { key, keyCode: 0, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false } as unknown as KeyboardEvent
  return v.state.plugins.some((pl) => pl.props.handleKeyDown?.call(pl, v as never, ev))
}
const typeText = (v: View, text: string) => {
  for (const ch of text) {
    const { from, to } = v.state.selection
    const handled = v.state.plugins.some((pl) => (pl.props.handleTextInput as ((...a: unknown[]) => boolean) | undefined)?.call(pl, v, from, to, ch, () => v.state.tr.insertText(ch, from, to)))
    if (!handled) v.dispatch(v.state.tr.insertText(ch, from, to))
  }
}
const md = (v: View) => renderMarkdown(pmToModel(v.state.doc))
const empty = () => fakeView(createState([p('')], hooks()))

describe('smart typography', () => {
  it('curly quotes, an apostrophe, an ellipsis and a spaced dash in English', () => {
    const v = empty()
    typeText(v, `"Hello," she said. It's 'fine' -- wait...`)
    expect(v.state.doc.textContent).toBe('“Hello,” she said. It’s ‘fine’ — wait…')
  })

  it('the quotes follow the language', () => {
    expect(quotesFor('de')).toEqual(['„', '“', '‚', '‘'])
    expect(quotesFor('fr-CA')[0]).toBe('«')
    expect(quotesFor('it')[0]).toBe('“')
    const state = createState([p('')], hooks())
    const rules = typographyRules(() => 'de')
    expect(rules.length).toBeGreaterThan(0)
    expect(state.doc.textContent).toBe('')
  })

  it('flags and rules stay as typed', () => {
    const v = empty()
    typeText(v, 'run --force')
    expect(v.state.doc.textContent).toBe('run --force')
  })

  it('nothing changes inside inline code or a code block', () => {
    const v = empty()
    typeText(v, '`')
    v.dispatch(v.state.tr.addStoredMark(schema.marks.code.create()))
    typeText(v, '"x" ...')
    expect(v.state.doc.textContent).toContain('"x" ...')
    const c = fakeView(createState([{ type: 'code_block', attrs: { lang: '' }, runs: [{ text: '', marks: {} }] }], hooks()))
    c.dispatch(c.state.tr.setSelection(TextSelection.create(c.state.doc, 1)))
    typeText(c, `echo "it's" -- ...`)
    expect(c.state.doc.textContent).toBe(`echo "it's" -- ...`)
  })
})

describe('Backspace undoes an input rule', () => {
  it('"- " then Backspace gives the dash back as text', () => {
    const v = empty()
    typeText(v, '- ')
    expect(v.state.doc.firstChild?.type.name).toBe('bullet_list')
    expect(press(v, 'Backspace')).toBe(true)
    expect(v.state.doc.firstChild?.type.name).toBe('paragraph')
    expect(v.state.doc.textContent).toBe('- ')
  })

  it('**note** then Backspace leaves the typed stars', () => {
    const v = empty()
    typeText(v, '**note**')
    expect(md(v)).toBe('**note**')
    expect(v.state.doc.firstChild?.firstChild?.marks.map((m) => m.type.name)).toEqual(['strong'])
    press(v, 'Backspace')
    expect(v.state.doc.textContent).toBe('**note**')
    expect(v.state.doc.firstChild?.firstChild?.marks).toEqual([])
  })

  it('a curly quote then Backspace is the straight quote again', () => {
    const v = empty()
    typeText(v, '"')
    expect(v.state.doc.textContent).toBe('“')
    press(v, 'Backspace')
    expect(v.state.doc.textContent).toBe('"')
  })
})

describe('markers around the caret', () => {
  const bold: RNode = { type: 'paragraph', attrs: {}, runs: [{ text: 'take the ', marks: {} }, { text: 'morning ferry', marks: { strong: {} } }, { text: ' at 7', marks: {} }] }
  const widgets = (state: EditorState) => markerDecorations(state).map((d) => ({ at: d.from, text: (d as unknown as { type: { toDOM: () => HTMLElement } }).type.toDOM().textContent }))

  it('shows ** around the bold span holding the caret, and nothing outside it', () => {
    let state = createState([bold], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1 + 'take the mor'.length)))
    expect(widgets(state)).toEqual([{ at: 10, text: '**' }, { at: 23, text: '**' }])
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)))
    expect(widgets(state)).toEqual([])
  })

  it('a link shows its address, nested marks nest', () => {
    const doc: RNode = { type: 'paragraph', attrs: {}, runs: [{ text: 'a ', marks: {} }, { text: 'big', marks: { em: {}, strong: {} } }, { text: ' office', marks: { em: {} } }, { text: ' map', marks: { link: { href: 'https://x.y/z' } } }] }
    let state = createState([doc], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 4)))
    expect(widgets(state).map((w) => w.text).sort()).toEqual(['**', '**', '_', '_'])
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, state.doc.firstChild!.content.size)))
    expect(widgets(state).map((w) => w.text)).toEqual(['[', '](https://x.y/z)'])
  })

  // The caret's side of each marker: widgets before it have a negative side.
  const sides = (state: EditorState) => markerDecorations(state).map((d) => ({ at: d.from, text: (d as unknown as { type: { toDOM: () => HTMLElement } }).type.toDOM().textContent, before: ((d as unknown as { type: { side: number } }).type.side) < 0 }))
  const lastWordBold: RNode = { type: 'paragraph', attrs: {}, runs: [{ text: 'call ', marks: {} }, { text: 'vet', marks: { strong: {} } }] }

  it('at the end of a bold last word the caret is inside, and steps out without moving (#2914)', () => {
    const v = fakeView(createState([lastWordBold], hooks()))
    const end = 1 + 'call vet'.length
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, end)))
    // **vet|**: typing here is bold.
    expect(sides(v.state)).toEqual([{ at: 6, text: '**', before: true }, { at: end, text: '**', before: false }])
    expect(press(v, 'ArrowRight')).toBe(true)
    expect(v.state.selection.head).toBe(end)
    // **vet**|: the closing marker is before the caret and typing is plain.
    expect(sides(v.state)).toEqual([{ at: 6, text: '**', before: true }, { at: end, text: '**', before: true }])
    typeText(v, ' now')
    expect(md(v)).toBe('call **vet** now')
    // Outside already: the key moves the caret as usual.
    expect(stepOutOfMarks(v.state)).toBe(false)
  })

  it('Bold turned off at the caret, or a link\'s end, puts the marker before the caret', () => {
    let state = createState([lastWordBold], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 9)).removeStoredMark(schema.marks.strong))
    expect(sides(state)[1]).toEqual({ at: 9, text: '**', before: true })
    const link: RNode = { type: 'paragraph', attrs: {}, runs: [{ text: 'see ', marks: {} }, { text: 'map', marks: { link: { href: 'https://x.y' } } }] }
    state = createState([link], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 8)))
    expect(sides(state)[1]).toEqual({ at: 8, text: '](https://x.y)', before: true })
    // At a span's start, typing is plain: the opening marker is after the caret.
    state = createState([bold], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 10)))
    expect(sides(state)[0]).toEqual({ at: 10, text: '**', before: false })
  })

  it('bold on the line\'s last word from the row leaves the caret after it, typing plain (#2914)', () => {
    const v = fakeView(createState([p('call vet')], hooks()))
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 6, 9)).addMark(6, 9, schema.marks.strong.create()))
    v.dispatch(caretAfterMark(v.state, schema.marks.strong)!)
    expect(v.state.selection.empty && v.state.selection.head).toBe(9)
    typeText(v, ' now')
    expect(md(v)).toBe('call **vet** now')
    // A word with text after it keeps its selection.
    const w = fakeView(createState([p('call vet now')], hooks()))
    w.dispatch(w.state.tr.setSelection(TextSelection.create(w.state.doc, 6, 9)).addMark(6, 9, schema.marks.strong.create()))
    expect(caretAfterMark(w.state, schema.marks.strong)).toBeNull()
  })

  it('a heading shows its level; markers are never text', () => {
    let state = createState([{ type: 'heading', attrs: { level: 2 }, runs: [{ text: 'Plan', marks: {} }] }, bold], hooks())
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 2)))
    expect(widgets(state).map((w) => w.text)).toEqual(['##'])
    expect(renderMarkdown(pmToModel(state.doc))).toBe('## Plan\n\ntake the **morning ferry** at 7')
  })
})

describe('plain paste', () => {
  it('Shift reads the text as typed, a line a paragraph', () => {
    const slice = pastedText('# Title\n- item', true)
    expect(slice.content.childCount).toBe(2)
    expect(slice.content.child(0).type.name).toBe('paragraph')
    expect(slice.content.child(0).textContent).toBe('# Title')
    expect(slice.content.child(1).textContent).toBe('- item')
    expect(pastedText('# Title', false).content.child(0).type.name).toBe('heading')
  })
})

describe('highlighted code blocks', () => {
  it('names a grammar from a language or an alias, and none for an unknown one', () => {
    expect(grammarOf('sh')).toBe('bash')
    expect(grammarOf('TS')).toBe('typescript')
    expect(grammarOf('klingon')).toBeNull()
  })

  it('colours a bash block once its grammar is loaded; the text is unchanged', async () => {
    const state = createState([{ type: 'code_block', attrs: { lang: 'bash' }, runs: [{ text: 'echo "hi" # greet', marks: {} }] }], hooks())
    const missing = new Set<string>()
    expect(highlightDecorations(state.doc, missing)).toEqual([])
    expect([...missing]).toEqual(['bash'])
    await loadGrammar('bash')
    const kinds = highlightRuns('bash', 'echo "hi" # greet').map((r) => r.className)
    expect(kinds).toEqual(expect.arrayContaining(['hljs-built_in', 'hljs-string', 'hljs-comment']))
    expect(highlightDecorations(state.doc).length).toBeGreaterThanOrEqual(3)
    expect(state.doc.textContent).toBe('echo "hi" # greet')
  })

  it('an unknown language stays one colour', () => {
    const state = createState([{ type: 'code_block', attrs: { lang: 'klingon' }, runs: [{ text: 'qapla', marks: {} }] }], hooks())
    expect(highlightDecorations(state.doc)).toEqual([])
  })
})
