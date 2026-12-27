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

interface CalloutState { set: DecorationSet; focused: boolean }
const key = new PluginKey<CalloutState>('callouts')

/** `focused`: the marker reads as typed only while the editor has focus and the caret is on it, so a note opened with the caret at its start still shows the kind's name. */
function decorations(state: EditorState, focused: boolean): DecorationSet {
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
        const editing = focused && head >= from && head <= to
        if (!editing) out.push(Decoration.inline(from, to, { class: 'md-callout__marker', 'data-label': calloutName(found.kind) }))
      }
    }
    return true
  })
  return DecorationSet.create(state.doc, out)
}

/** Draws callout quotes as boxes and their markers as the kind's name. */
export function calloutsPlugin(): Plugin<CalloutState> {
  return new Plugin<CalloutState>({
    key,
    state: {
      init: (_, state) => ({ set: decorations(state, false), focused: false }),
      apply: (tr, old, _before, state) => {
        const meta = tr.getMeta(key) as boolean | undefined
        const focused = meta ?? old.focused
        return tr.docChanged || tr.selectionSet || focused !== old.focused ? { set: decorations(state, focused), focused } : old
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.set,
      handleDOMEvents: {
        focus: (view) => { view.dispatch(view.state.tr.setMeta(key, true)); return false },
        blur: (view) => { view.dispatch(view.state.tr.setMeta(key, false)); return false },
      },
    },
  })
}
