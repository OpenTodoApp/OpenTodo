// The image node in the editor (OpenSpec change editor-everywhere, design D5):
// a ProseMirror node view that renders the app's EmbeddedImage (the task's
// attachment, or a placeholder naming its state) and, while selected, a field
// for the alternative text. Lazy chunk only.
import { parentNote } from '../lib/attachments'
import { tidyVoiceNote } from './notes/noteAssistant'
import { Suspense } from 'react'
import { lazy } from '../lib/lazy'
import { createRoot, type Root } from 'react-dom/client'
import type { Node as PMNode } from 'prosemirror-model'
import { NodeSelection } from 'prosemirror-state'
import type { EditorView, NodeView } from 'prosemirror-view'
import { t } from '../lib/i18n'
import { EmbeddedImage } from './Markdown'
import { composing } from '../lib/composeKey'
import { SegmentedControl } from '../ui'

// Writing down a recording (voice-notes-transcribe D4): its sheet is a chunk of its own.
const TranscribeDialog = lazy(() => import('./notes/TranscribeDialog'))

class ImageView implements NodeView {
  dom: HTMLElement
  private root: Root
  private selected = false
  /** The recording being written down, while its sheet is open. */
  private transcribing: string | null = null

  constructor(private node: PMNode, private view: EditorView, private getPos: () => number | undefined, private taskId: string | null) {
    this.dom = document.createElement('figure')
    this.dom.className = 'note-image'
    this.dom.contentEditable = 'false'
    this.dom.dataset.attachment = node.attrs.id as string
    this.setWidthMark(node)
    this.root = createRoot(this.dom)
    this.render()
  }

  /** The figure's width for the note's styles (GitHub issue #4114): small, medium or none (full). */
  private setWidthMark(node: PMNode) {
    const width = node.attrs.width as string
    if (width) this.dom.dataset.width = width
    else delete this.dom.dataset.width
  }

  private setAlt(alt: string) {
    this.setAttrs({ alt })
  }

  private setAttrs(attrs: Record<string, unknown>) {
    const pos = this.getPos()
    if (pos === undefined) return
    const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, ...attrs })
    tr.setSelection(NodeSelection.create(tr.doc, pos))
    this.view.dispatch(tr)
  }

  /** Adds the words below the recording, one paragraph each. */
  private addBelow(paragraphs: string[]) {
    const pos = this.getPos()
    const { paragraph } = this.view.state.schema.nodes
    if (pos === undefined || !paragraph) return
    const nodes = paragraphs.map((p) => paragraph.create(null, this.view.state.schema.text(p)))
    this.view.dispatch(this.view.state.tr.insert(pos + this.node.nodeSize, nodes).scrollIntoView())
  }

  private setTranscribing(src: string | null) {
    this.transcribing = src
    this.render()
  }

  private render() {
    const { id, alt, width } = this.node.attrs as { id: string; alt: string; width: string }
    const editable = this.view.editable
    const noteId = this.taskId ? parentNote(this.taskId) : null
    this.root.render(
      <>
        {this.transcribing && (
          <Suspense fallback={null}>
            <TranscribeDialog src={this.transcribing} parent={this.taskId} onAdd={(p) => this.addBelow(p)} onClose={() => { this.setTranscribing(null); this.view.focus() }} />
          </Suspense>
        )}
        <EmbeddedImage id={id} alt={alt} taskId={this.taskId} onTranscribe={editable ? (src) => this.setTranscribing(src) : undefined} onTidy={editable && noteId ? () => tidyVoiceNote(noteId) : undefined} altEditor={this.selected && editable && (
          <>
          <SegmentedControl<string> className="mt-1" label={t('Image size')} value={width || 'full'} data-image-width=""
            options={[{ id: 'small', label: t('Small') }, { id: 'medium', label: t('Medium') }, { id: 'full', label: t('Full width') }]}
            onChange={(w) => this.setAttrs({ width: w === 'full' ? '' : w })} />
          <input className="ui-input mt-1 text-meta" aria-label={t('Alternative text')} placeholder={t('Describe the image')} defaultValue={alt}
            onKeyDown={(e) => {
              if (composing(e)) return
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault()
                this.view.focus()
              }
            }}
            onBlur={(e) => { if (e.target.value !== alt) this.setAlt(e.target.value) }} />
          </>
        )} />
      </>,
    )
  }

  update(node: PMNode): boolean {
    if (node.type !== this.node.type) return false
    this.node = node
    this.dom.dataset.attachment = node.attrs.id as string
    this.setWidthMark(node)
    this.render()
    return true
  }

  selectNode() {
    this.selected = true
    this.dom.classList.add('ProseMirror-selectednode')
    this.render()
  }

  deselectNode() {
    this.selected = false
    this.dom.classList.remove('ProseMirror-selectednode')
    this.render()
  }

  /** Typing in the alternative text field, and a recording's player (voice-notes D3), are theirs, not the editor's. */
  stopEvent(e: Event): boolean {
    return !!(e.target as HTMLElement | null)?.closest?.('input, [data-voice-player], [data-image-width]')
  }

  ignoreMutation(): boolean {
    return true
  }

  destroy() {
    const root = this.root
    // React may be rendering; unmount after the current task.
    setTimeout(() => root.unmount(), 0)
  }
}

/** Node views for the editor of a task's notes or comments. */
export function imageViews(taskId: string | null) {
  return { image: (node: PMNode, view: EditorView, getPos: () => number | undefined) => new ImageView(node, view, getPos, taskId) }
}
