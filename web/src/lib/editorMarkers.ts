// Markdown markers around the caret (OpenSpec change notes-writing, design D1).
// When the selection's head is inside bold, italic, strike-through, inline code or
// a link, that span's Markdown markers are drawn around it in a muted tone; on a
// heading the caret is on, its `#` markers are drawn in the margin. They are widget
// decorations: never part of the document, the projection, the clipboard or sync,
// and the caret never stops inside them. CSS shows them only while the editor has
// focus and is editable.
import type { Mark, MarkType, Node as PMNode } from 'prosemirror-model'
import { type EditorState, Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'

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
    out.push(Decoration.widget(start + from, widget(open, 'md-marker'), { side: -50 + i, key: `o${mark.type.name}${open}`, ignoreSelection: true, marks: [] }))
    out.push(Decoration.widget(start + to, widget(close, 'md-marker'), { side: 50 - i, key: `c${mark.type.name}${close}`, ignoreSelection: true, marks: [] }))
  })
  return out
}

export const markersKey = new PluginKey<DecorationSet>('md-markers')

/** The plugin: recomputed from the head on every change, a few widgets in one textblock. */
export function markersPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: markersKey,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, markerDecorations(state)),
      apply: (tr, prev, _old, state) => (tr.docChanged || tr.selectionSet ? DecorationSet.create(state.doc, markerDecorations(state)) : prev),
    },
    props: { decorations: (state) => markersKey.getState(state) },
  })
}
