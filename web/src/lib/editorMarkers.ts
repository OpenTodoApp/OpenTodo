// Markdown markers around the caret (OpenSpec change notes-writing, design D1).
// When the selection's head is inside bold, italic, strike-through, inline code or
// a link, that span's Markdown markers are drawn around it in a muted tone; on a
// heading the caret is on, its `#` markers are drawn in the margin. They are widget
// decorations: never part of the document, the projection, the clipboard or sync,
// and the caret never stops inside them. CSS shows them only while the editor has
// focus and is editable.
//
// At a span's edge the caret is inside the span when what is typed there takes its
// mark, and outside otherwise; the marker goes on the other side of the caret, so
// `**word|**` types bold and `**word**|` types plain. Towards the end of the line
// (ArrowRight, ArrowLeft right to left) at the end of a span the caret types into
// steps out of it without moving (issue #2914): the end of a line has no other place.
import type { Mark, MarkType, Node as PMNode } from 'prosemirror-model'
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { isRtl } from './direction'

const LINK_SHOWN = 40

/** The opening and closing markers of a mark, or null for a mark with none (a mention). */
function markersOf(mark: Mark): [string, string] | null {
  switch (mark.type.name) {
    case 'strong': return ['**', '**']
    case 'em': return ['_', '_']
    case 'strike': return ['~~', '~~']
    case 'code': return ['`', '`']
    case 'link': {
      const href = String(mark.attrs.href ?? '')
      return ['[', `](${href.length > LINK_SHOWN ? `${href.slice(0, LINK_SHOWN - 1)}…` : href})`]
    }
    default: return null
  }
}

/** The span [from, to) of `mark` around offset `at` in a textblock, as offsets in it, or null. */
function spanAround(parent: PMNode, mark: Mark, at: number): [number, number] | null {
  let from = -1
  let pos = 0
  let found: [number, number] | null = null
  parent.forEach((child, offset) => {
    if (found) return
    const has = mark.isInSet(child.marks)
    if (has && from < 0) from = offset
    pos = offset + child.nodeSize
    if (!has && from >= 0) {
      if (from <= at && at <= offset) found = [from, offset]
      from = -1
    }
  })
  if (!found && from >= 0 && from <= at && at <= pos) found = [from, pos]
  return found
}

function widget(text: string, className: string): () => HTMLElement {
  return () => {
    const el = document.createElement('span')
    el.className = className
    el.textContent = text
    el.contentEditable = 'false'
    el.setAttribute('aria-hidden', 'true')
    return el
  }
}

/** The marker decorations for a state: empty when the head is in no marked span and on no heading. */
export function markerDecorations(state: EditorState): Decoration[] {
  const { $head } = state.selection
  const parent = $head.parent
  if (!parent.isTextblock || parent.type.spec.code) return []
  const start = $head.start()
  const at = $head.parentOffset
  // What typing at the caret takes; null for a selection.
  const typing = state.selection.empty ? (state.storedMarks ?? $head.marks()) : null
  const out: Decoration[] = []
  if (parent.type.name === 'heading') {
    const level = Number(parent.attrs.level) || 1
    out.push(Decoration.widget(start, widget('#'.repeat(level), 'md-marker md-marker--heading'), { side: -100, key: `h${level}`, ignoreSelection: true }))
  }
  // A caret touching a span from either side is in it: the marks before and after it.
  const seen = new Map<MarkType, Mark>()
  for (const m of [...($head.nodeBefore?.marks ?? []), ...($head.nodeAfter?.marks ?? [])]) {
    if (markersOf(m) && !seen.has(m.type)) seen.set(m.type, m)
  }
  const spans: { mark: Mark; from: number; to: number }[] = []
  for (const mark of seen.values()) {
    const span = spanAround(parent, mark, at)
    if (span) spans.push({ mark, from: span[0], to: span[1] })
  }
  // The outer span's markers sit outside the inner one's.
  spans.sort((a, b) => (b.to - b.from) - (a.to - a.from))
  spans.forEach(({ mark, from, to }, i) => {
    const [open, close] = markersOf(mark) as [string, string]
    // A caret at an edge that types without the mark is outside: the marker goes on its inner side.
    const outside = typing !== null && !mark.isInSet(typing)
    const openSide = outside && at === from ? 1 + i : -50 + i
    const closeSide = outside && at === to ? -1 - i : 50 - i
    out.push(Decoration.widget(start + from, widget(open, 'md-marker'), { side: openSide, key: `o${openSide}${mark.type.name}${open}`, ignoreSelection: true, marks: [] }))
    out.push(Decoration.widget(start + to, widget(close, 'md-marker'), { side: closeSide, key: `c${closeSide}${mark.type.name}${close}`, ignoreSelection: true, marks: [] }))
  })
  return out
}

/**
 * Step out of the marked spans that end at the caret and that typing there would
 * continue: what is typed next is plain and the closing markers move before the
 * caret, which stays where it is. False when no such span ends there, so the key
 * moves the caret as usual.
 */
export const stepOutOfMarks: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null
  if (!$cursor || !$cursor.parent.isTextblock || $cursor.parent.type.spec.code) return false
  const typing = state.storedMarks ?? $cursor.marks()
  const before = $cursor.nodeBefore?.marks ?? []
  const after = $cursor.nodeAfter?.marks ?? []
  const ending = typing.filter((m) => markersOf(m) && m.isInSet(before) && !m.isInSet(after))
  if (!ending.length) return false
  dispatch?.(state.tr.setStoredMarks(typing.filter((m) => !ending.includes(m))))
  return true
}

/**
 * After the formatting row put `type` on a selection that ends at the end of its
 * line, the caret after it and outside the mark, so typing goes on plain (issue
 * #2914); null when the selection ends elsewhere or does not carry the mark.
 */
export function caretAfterMark(state: EditorState, type: MarkType): Transaction | null {
  const sel = state.selection
  if (sel.empty || !(sel instanceof TextSelection)) return null
  const { $to } = sel
  if (!$to.parent.isTextblock || $to.parentOffset !== $to.parent.content.size || !type.isInSet($to.nodeBefore?.marks ?? [])) return null
  return state.tr.setSelection(TextSelection.create(state.doc, $to.pos)).setStoredMarks($to.marks().filter((m) => m.type !== type))
}

/** The key towards the end of the line: ArrowRight, or ArrowLeft right to left. */
export const stepOutKeys: Record<string, Command> = {
  ArrowRight: (state, dispatch, view) => !isRtl(view?.dom) && stepOutOfMarks(state, dispatch),
  ArrowLeft: (state, dispatch, view) => isRtl(view?.dom) && stepOutOfMarks(state, dispatch),
}

export const markersKey = new PluginKey<DecorationSet>('md-markers')

/** The plugin: recomputed from the head on every change, a few widgets in one textblock. */
export function markersPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: markersKey,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, markerDecorations(state)),
      // Stored marks too: Bold turned off at the caret, or a step out, moves a marker.
      apply: (tr, prev, _old, state) => (tr.docChanged || tr.selectionSet || tr.storedMarksSet ? DecorationSet.create(state.doc, markerDecorations(state)) : prev),
    },
    props: { decorations: (state) => markersKey.getState(state) },
  })
}
