// Callouts in the notes editor (OpenSpec change note-callouts): a quote whose first
// line starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` is
// drawn as the same coloured box rendered Markdown shows (app/Callout). The marker
// stays in the text, so the note keeps the Markdown other apps read; it is drawn as
// the kind's name, and as typed while the caret is on it, like the other markers
// (editorMarkers). Decorations only: nothing here is stored or synced.
import type { Node as PMNode } from 'prosemirror-model'
import { type EditorState, Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { calloutAt, calloutName } from './callout'

const key = new PluginKey<DecorationSet>('callouts')

function decorations(state: EditorState): DecorationSet {
  const out: Decoration[] = []
  const head = state.selection.head
  state.doc.descendants((node: PMNode, pos: number) => {
    // Inline content holds no quote: stepping over it keeps this within the keystroke budget.
    if (node.isTextblock) return false
    if (node.type.name !== 'blockquote') return true
    const first = node.firstChild
    if (first?.isTextblock) {
      const found = calloutAt(first.textContent)
      if (found) {
        out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'md-callout', 'data-callout': found.kind }))
        const from = pos + 2
        const to = from + found.length
        const editing = head >= from && head <= to
        if (!editing) out.push(Decoration.inline(from, to, { class: 'md-callout__marker', 'data-label': calloutName(found.kind) }))
      }
    }
    return true
  })
  return DecorationSet.create(state.doc, out)
}

/** Draws callout quotes as boxes and their markers as the kind's name. */
export function calloutsPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => decorations(state),
      apply: (tr, old, _before, state) => (tr.docChanged || tr.selectionSet ? decorations(state) : old),
    },
    props: { decorations: (state) => key.getState(state) },
  })
}
