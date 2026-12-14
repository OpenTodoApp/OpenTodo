// Scan text in a standalone note (OpenSpec change scan-to-note): choose or take a
// photo; it goes into the note at the caret, and its text under it, read on this
// device where the browser can (D1), else written down by the assistant in a
// reviewed turn (D2). The reading code loads only when a photo is chosen.
import { Fragment, type Node as PMNode } from 'prosemirror-model'
import { TextSelection, type EditorState, type Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { queueFiles } from '../lib/attachments'
import { t } from '../lib/i18n'
import { schema } from '../lib/richtextEditor'

/** The Scan text command of a standalone note open for editing; undefined elsewhere. */
export function scanInto(view: { readonly current: EditorView | null }, o: { noteId: string; parent: string | null; readOnly?: boolean; notify: (m: string) => void }): (() => void) | undefined {
  if (!o.parent || o.readOnly) return undefined
  const parent = o.parent
  return () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.setAttribute('capture', 'environment')
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) void scan(file)
    }
    input.click()
  }
  async function scan(file: File) {
    const [id] = await queueFiles(parent, [file])
    const v = view.current
    if (!v || v.isDestroyed) return
    const reader = await import('./notes/scanToNote')
    const lines = await reader.readOnDevice(file)
    const nodes = [schema.nodes.image.create({ id, alt: t('Scan') }), ...(lines ?? []).map((l) => schema.nodes.paragraph.create(null, schema.text(l)))]
    v.dispatch(placeAfterCaret(v.state, nodes).scrollIntoView())
    v.focus()
    if (lines?.length) return
    if (lines === null && reader.assistantReads()) return void reader.askAssistant(o.noteId, file)
    o.notify(lines ? t('No text was found in the photo.') : reader.noReader())
  }
}

/** The blocks in order after the caret's top-level block, or in place of it when it is an empty paragraph; the caret after them. @internal */
export function placeAfterCaret(state: EditorState, nodes: PMNode[]): Transaction {
  const { $from } = state.selection
  const tr = state.tr
  if ($from.depth === 0) return tr.insert(state.doc.content.size, Fragment.from(nodes))
  const block = $from.node(1)
  const from = $from.before(1)
  const end = $from.after(1)
  const empty = block.type === schema.nodes.paragraph && block.content.size === 0
  tr.replaceWith(empty ? from : end, end, Fragment.from(nodes))
  const after = (empty ? from : end) + nodes.reduce((n, x) => n + x.nodeSize, 0)
  return tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after, tr.doc.content.size)), -1))
}
