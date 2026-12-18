// The link node in the editor (OpenSpec change note-links, design D2, D3, D4, D7):
// a ProseMirror node view that reads as the target's current title, from the
// device's rows (lib/noteLinks), or as its stored text in the muted tone when the
// target is missing, in the Trash or out of reach. Ctrl or Cmd and a click opens
// it in place; in a read-only note a plain click does. Never writes. Lazy chunk only.
import { Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { lazy } from '../lib/lazy'
import type { Node as PMNode } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import type { EditorView, NodeView } from 'prosemirror-view'
import { readableNote, refOf, resolve, watchLinks } from '../lib/noteLinks'
import { labelMark, lineOf, lineWords } from '../lib/blockRef'
import { noteText } from '../lib/noteList'
import { openRef, RefChip } from './RefChip'

// A note shown in place (note-embeds D1): its own chunk, the label until it loads.
const NoteEmbed = lazy(() => import('./NoteEmbed'))

class RefView implements NodeView {
  dom: HTMLElement
  private root: Root
  private unwatch: () => void

  constructor(private node: PMNode, private view: EditorView, private getPos: () => number | undefined) {
    this.dom = document.createElement('span')
    this.dom.className = 'note-ref-host'
    this.dom.contentEditable = 'false'
    this.root = createRoot(this.dom)
    this.unwatch = watchLinks(() => this.render())
    this.render()
  }

  /** An embed alone on its line shows the note; with other text on the line it reads as a link. */
  private embedded(): boolean {
    if (this.node.attrs.embed === null) return false
    const pos = this.getPos()
    return pos !== undefined && this.view.state.doc.resolve(pos).parent.childCount === 1
  }

  private setSection(section: string) {
    const pos = this.getPos()
    if (pos === undefined || !this.view.editable) return
    this.view.dispatch(this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, embed: section }))
  }

  private render() {
    const href = this.node.attrs.href as string
    const label = (this.node.attrs.label as string) || href
    const ref = refOf(href)
    this.dom.dataset.refHref = href
    const embed = ref?.kind === 'note' && this.embedded()
    this.dom.classList.toggle('note-embed-host', embed)
    if (ref && embed) {
      const fallback = <span className="note-embed" data-note-embed={ref.id}>{label}</span>
      this.root.render(<Suspense fallback={fallback}><NoteEmbed id={ref.id} label={label} section={this.node.attrs.embed as string} onSection={this.view.editable ? (s) => this.setSection(s) : undefined} /></Suspense>)
      return
    }
    if (!ref) {
      this.root.render(<span className="note-ref" data-ref-state="muted">{label}</span>)
      return
    }
    const target = resolve(ref.kind, ref.id)
    // A link to one line of a note (note-block-refs D4): its first words while the note has it.
    const mark = ref.kind === 'note' ? labelMark(label) : null
    const note = mark ? readableNote(ref.id) : null
    const found = mark && note ? lineOf(noteText(note), mark) : null
    const line = found ? mark ?? undefined : undefined
    this.root.render(
      <RefChip kind={ref.kind} id={ref.id} title={target?.title ?? null} label={mark ? label.slice(0, -8) : label} done={target?.done} habit={target?.habit} priority={target?.priority} tabIndex={this.view.editable ? -1 : undefined}
        line={line} words={found ? lineWords(found.text) : undefined}
        onOpen={(e) => {
          e.preventDefault()
          // Keep the editor's own Ctrl-click (a web link in a new tab) away from it.
          e.stopPropagation()
          if (!this.view.editable || e.metaKey || e.ctrlKey) return openRef(ref.kind, ref.id, line)
          // A plain click while writing puts the caret after the link.
          this.caretAfter()
        }} />,
    )
  }

  private caretAfter() {
    const pos = this.getPos()
    if (pos === undefined) return
    const v = this.view
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, pos + this.node.nodeSize)))
    v.focus()
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false
    this.node = node
    this.render()
    return true
  }

  ignoreMutation(): boolean {
    return true
  }

  stopEvent(e: Event): boolean {
    // The task line's circle takes its own press (live-task-lines D2); an embed keeps its own clicks, keys and selection.
    if (this.dom.classList.contains('note-embed-host')) return true
    return e.type === 'click' || (e.target instanceof Element && !!e.target.closest('.note-ref-check'))
  }

  destroy(): void {
    this.unwatch()
    const root = this.root
    // Unmounting during a React render warns; the root goes on the next task.
    setTimeout(() => root.unmount(), 0)
  }
}

export const refViews = {
  ref: (node: PMNode, view: EditorView, getPos: () => number | undefined) => new RefView(node, view, getPos),
}
