// A line's mark in the notes editor (OpenSpec change note-block-refs, design D5): the
// ` ^k3f9a2` at the end of a paragraph or list item stays in the text, so the note keeps
// the Markdown other apps read, but is drawn at size zero, and in the faint tone while
// the caret is on its line. The line carries `data-line-mark` so a link can open the
// note on it. Decorations only: nothing here is stored or synced.
import type { Node as PMNode } from 'prosemirror-model'
import { type EditorState, Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { LINE_MARK } from './blockRef'

interface MarkState { set: DecorationSet; focused: boolean; lit: string | null }
interface MarkMeta { focused?: boolean; lit?: string | null }

/** The event that lights a line for a moment once a link opened its note (app/RefChip showLine). */
export const LINE_LIT_EVENT = 'opentodo:line-lit'
const key = new PluginKey<MarkState>('lineMarks')

function decorations(state: EditorState, focused: boolean, lit: string | null): DecorationSet {
  const out: Decoration[] = []
  const head = state.selection.head
  state.doc.descendants((node: PMNode, pos: number) => {
    if (!node.isTextblock) return true
    if (node.type.name !== 'paragraph') return false
    const last = node.lastChild
    const found = last?.isText ? LINE_MARK.exec(last.text ?? '') : null
    if (found) {
      const end = pos + node.nodeSize - 1
      const from = end - found[0].length
      out.push(Decoration.node(pos, pos + node.nodeSize, { 'data-line-mark': found[1], ...(found[1] === lit ? { class: 'line-lit' } : {}) }))
      const editing = focused && head >= pos && head <= pos + node.nodeSize
      out.push(Decoration.inline(from, end, { class: editing ? 'line-mark line-mark--shown' : 'line-mark' }))
    }
    return false
  })
  return DecorationSet.create(state.doc, out)
}

/** Hides each line's mark, names the line by it, and lights it when a link opened it (D4). */
export function lineMarksPlugin(): Plugin<MarkState> {
  return new Plugin<MarkState>({
    key,
    state: {
      init: (_, state) => ({ set: decorations(state, false, null), focused: false, lit: null }),
      apply: (tr, old, _before, state) => {
        const meta = tr.getMeta(key) as MarkMeta | undefined
        const focused = meta?.focused ?? old.focused
        const lit = meta?.lit !== undefined ? meta.lit : old.lit
        return tr.docChanged || tr.selectionSet || focused !== old.focused || lit !== old.lit ? { set: decorations(state, focused, lit), focused, lit } : old
      },
    },
    view: (view) => {
      let timer: ReturnType<typeof setTimeout> | undefined
      const onLit = (e: Event) => {
        const mark = (e as CustomEvent<string>).detail
        if (view.isDestroyed || !view.dom.querySelector(`[data-line-mark="${CSS.escape(mark)}"]`)) return
        view.dispatch(view.state.tr.setMeta(key, { lit: mark }))
        clearTimeout(timer)
        timer = setTimeout(() => { if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(key, { lit: null })) }, 2000)
      }
      window.addEventListener(LINE_LIT_EVENT, onLit)
      return { destroy: () => { clearTimeout(timer); window.removeEventListener(LINE_LIT_EVENT, onLit) } }
    },
    props: {
      decorations: (state) => key.getState(state)?.set,
      handleDOMEvents: {
        focus: (view) => { view.dispatch(view.state.tr.setMeta(key, { focused: true })); return false },
        blur: (view) => { view.dispatch(view.state.tr.setMeta(key, { focused: false })); return false },
      },
    },
  })
}
