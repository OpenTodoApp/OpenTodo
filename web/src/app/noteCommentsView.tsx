// Comments on a note's passages, in the editor (OpenSpec change
// note-passage-comments, D2 to D4): the commented passages marked in the text,
// a Comment button beside a selection, and the threads under the note with
// Reply and Resolve. Part of the notes editor's lazy chunk.
import type { Node as PMNode } from 'prosemirror-model'
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { t } from '../lib/i18n'
import { anchorIn, anchorOf, commentOnNote, findAnchor, noteThreads, resolveThread, useNoteComments, type Anchor } from '../lib/noteComments'
import type { Thread } from '../lib/comments'
import { onViewUpdate } from '../lib/richtextEditor'
import { composing } from '../lib/composeKey'
import { memberName, useMe } from '../lib/sharing'
import { useMembershipMap } from '../lib/localData'
import { Avatar, Button, ErrorText, IconButton, Textarea } from '../ui'
import { RelativeTime } from './task-detail/RelativeTime'
import { Markdown } from './Markdown'
import { flatten, useNotePresence, useSharedProject } from './notePresenceView'
import type { PresentClient } from '../lib/notePresence'

interface Marked { id: string; anchor: Anchor }
const key = new PluginKey<{ marked: Marked[]; active: string | null; set: DecorationSet }>('noteComments')

function marks(doc: PMNode, marked: Marked[], active: string | null): DecorationSet {
  const flat = flatten(doc)
  const out: Decoration[] = []
  for (const m of marked) {
    const at = findAnchor(flat.text, m.anchor)
    if (!at || at.to <= at.from) continue
    const from = flat.pos[at.from]
    const to = flat.pos[at.to - 1] + 1
    out.push(Decoration.inline(from, to, { class: m.id === active ? 'note-comment-mark is-active' : 'note-comment-mark', 'data-comment-thread': m.id }))
  }
  return DecorationSet.create(doc, out)
}

/** The commented passages of the open threads, marked in the text. */
export const noteCommentsPlugin = new Plugin<{ marked: Marked[]; active: string | null; set: DecorationSet }>({
  key,
  state: {
    init: () => ({ marked: [], active: null, set: DecorationSet.empty }),
    apply(tr, prev, _old, state) {
      const next = tr.getMeta(key) as { marked: Marked[]; active: string | null } | undefined
      if (next) return { ...next, set: marks(state.doc, next.marked, next.active) }
      return tr.docChanged ? { ...prev, set: marks(state.doc, prev.marked, prev.active) } : prev
    },
  },
  props: {
    decorations: (state) => key.getState(state)?.set,
    // Mod-Alt-M comments on the selection (the Comment command).
    handleKeyDown(view, event) {
      if (!(event.metaKey || event.ctrlKey) || !event.altKey || event.code !== 'KeyM' || view.state.selection.empty) return false
      view.dom.dispatchEvent(new CustomEvent('note-comment-start', { bubbles: true }))
      return true
    },
    // A click on a marked passage shows its thread.
    handleClick(view, _pos, event) {
      const id = (event.target as HTMLElement | null)?.closest?.('[data-comment-thread]')?.getAttribute('data-comment-thread')
      if (id) view.dom.dispatchEvent(new CustomEvent('note-comment-thread', { detail: id, bubbles: true }))
      return false
    },
  },
})

/** The selection's passage, in the note's plain text; null for an empty selection. */
export function selectedAnchor(view: EditorView): Anchor | null {
  const { from, to, empty } = view.state.selection
  if (empty) return null
  const flat = flatten(view.state.doc)
  const index = (p: number) => { let i = 0; while (i < flat.pos.length && flat.pos[i] < p) i++; return i }
  const a = index(from)
  const b = index(to)
  const anchor = anchorIn(flat.text, a, b)
  return anchor.quote.trim() ? anchor : null
}

/** Select a thread's passage in the editor. */
function selectPassage(view: EditorView, a: Anchor): boolean {
  const flat = flatten(view.state.doc)
  const at = findAnchor(flat.text, a)
  if (!at) return false
  const from = flat.pos[at.from]
  const to = flat.pos[at.to - 1] + 1
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)).scrollIntoView())
  return true
}

export interface NoteCommentsHandle {
  /** Threads can start here: a note of a shared project, open for editing. */
  enabled: boolean
  /** Start a thread on the selection (the Comment command). */
  start: () => void
  /** The Comment button beside a selection. */
  button: React.ReactNode
  /** The threads under the note. */
  section: React.ReactNode
}

/**
 * Writing together in a standalone note of a shared project (notes-presence,
 * note-passage-comments D2): the others in it, and the comments on its passages.
 */
export function useWritingTogether(view: RefObject<EditorView | null>, frame: RefObject<HTMLDivElement | null>, noteId: string | null, readOnly: boolean | undefined, projectId: string | null | undefined): { others: PresentClient[]; comments: NoteCommentsHandle } {
  const shared = useSharedProject(projectId)
  const others = useNotePresence(view, noteId && !readOnly ? noteId : null, shared)
  const comments = useNotePassageComments(view, frame, shared ? noteId : null, !readOnly)
  return { others, comments }
}

/** Comments on the passages of a note in a shared project; nothing elsewhere (D2). */
export function useNotePassageComments(view: RefObject<EditorView | null>, frame: RefObject<HTMLDivElement | null>, noteId: string | null, canStart: boolean): NoteCommentsHandle {
  const comments = useNoteComments(noteId ?? '')
  const threads = useMemo(() => noteThreads(comments), [comments])
  const [draft, setDraft] = useState<Anchor | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const start = useCallback(() => {
    const v = view.current
    const a = v && selectedAnchor(v)
    if (a) setDraft(a)
  }, [view])
  // The passages of the open threads, marked in the text.
  useEffect(() => {
    const v = view.current
    if (!v || v.isDestroyed || !key.getState(v.state)) return
    const marked = threads.flatMap((th) => {
      const a = !th.root.resolved_at && anchorOf(th.root)
      return a ? [{ id: th.root.id, anchor: a }] : []
    })
    v.dispatch(v.state.tr.setMeta(key, { marked, active }).setMeta('addToHistory', false))
  }, [view, threads, active])
  // The Comment button follows the selection.
  useEffect(() => {
    const v = view.current
    if (!v || !noteId) return
    const show = (e: Event) => setActive((e as CustomEvent<string>).detail)
    v.dom.addEventListener('note-comment-thread', show)
    v.dom.addEventListener('note-comment-start', start)
    const off = onViewUpdate(v, () => setTick((n) => n + 1))
    return () => { off(); v.dom.removeEventListener('note-comment-thread', show); v.dom.removeEventListener('note-comment-start', start) }
  }, [view, noteId, start])
  // A thread chosen in the text is brought into view.
  useEffect(() => {
    if (active) frame.current?.parentElement?.querySelector(`[data-thread="${CSS.escape(active)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, frame])
  if (!noteId) return { enabled: false, start, button: null, section: null }
  const v = view.current
  const sel = canStart && v && !v.isDestroyed && v.hasFocus() && !v.state.selection.empty ? v.state.selection : null
  let button: React.ReactNode = null
  if (sel && v && frame.current) {
    const box = frame.current.getBoundingClientRect()
    const end = v.coordsAtPos(sel.to)
    button = (
      <IconButton icon="message-circle" size="sm" variant="secondary" label={t('Comment')} shortcut="Mod+Alt+M" className="note-comment-button" data-note-comment-button=""
        style={{ top: end.top - box.top - 4 }} onMouseDown={(e) => e.preventDefault()} onClick={start} />
    )
  }
  const section = (threads.length > 0 || draft) ? (
    <NoteThreads noteId={noteId} threads={threads} draft={draft} active={active} onDraftDone={() => { setDraft(null); view.current?.focus() }}
      onShow={(th) => { setActive(th.root.id); const a = anchorOf(th.root); if (a && view.current) selectPassage(view.current, a) }} />
  ) : null
  return { enabled: canStart, start, button, section }
}

function NoteThreads({ noteId, threads, draft, active, onDraftDone, onShow }: {
  noteId: string; threads: Thread[]; draft: Anchor | null; active: string | null; onDraftDone: () => void; onShow: (th: Thread) => void
}) {
  const open = threads.filter((th) => !th.root.resolved_at)
  const resolved = threads.filter((th) => th.root.resolved_at)
  const [showResolved, setShowResolved] = useState(false)
  return (
    <section className="note-comments" aria-label={t('Comments')} data-note-comments="">
      <h2 className="text-meta font-semibold text-muted">{t('Comments')}</h2>
      {draft && <Composer key={draft.quote} quote={draft.quote} label={t('Comment')} autoFocus onCancel={onDraftDone}
        onSend={async (body) => { await commentOnNote({ noteId, body, anchor: draft }); onDraftDone() }} />}
      {open.map((th) => <ThreadView key={th.root.id} noteId={noteId} thread={th} active={th.root.id === active} onShow={() => onShow(th)} />)}
      {resolved.length > 0 && (
        <Button variant="ghost" size="sm" icon={showResolved ? 'chevron-down' : 'chevron-right'} aria-expanded={showResolved} onClick={() => setShowResolved((s) => !s)}>
          {t('Resolved ({count})', { count: resolved.length })}
        </Button>
      )}
      {showResolved && resolved.map((th) => <ThreadView key={th.root.id} noteId={noteId} thread={th} active={false} onShow={() => onShow(th)} />)}
    </section>
  )
}

function ThreadView({ noteId, thread, active, onShow }: { noteId: string; thread: Thread; active: boolean; onShow: () => void }) {
  const me = useMe()
  const memberships = useMembershipMap()
  const fullName = (id: string) => memberName(id, memberships) ?? t('Someone')
  const name = (id: string) => (id === me ? t('You') : fullName(id))
  const anchor = anchorOf(thread.root)
  const [replying, setReplying] = useState(false)
  const done = !!thread.root.resolved_at
  return (
    <article className="note-thread" data-thread={thread.root.id} data-active={active || undefined} data-resolved={done || undefined}>
      {anchor && <button type="button" className="note-thread__quote" onClick={onShow}>{anchor.quote}</button>}
      {[thread.root, ...thread.replies].map((c) => c.deleted_at ? null : (
        <div key={c.id} className="note-thread__comment">
          <Avatar id={c.author_id} name={fullName(c.author_id)} size="xs" />
          <span className="text-meta font-medium">{name(c.author_id)}</span>
          <RelativeTime ts={c.created_at} className="text-meta text-faint" />
          <Markdown source={c.body} className="note-thread__body user-text" />
        </div>
      ))}
      {replying
        ? <Composer label={t('Reply')} autoFocus onCancel={() => setReplying(false)} onSend={async (body) => { await commentOnNote({ noteId, body, parentId: thread.root.id }); setReplying(false) }} />
        : (
          <div className="flex gap-1">
            {!done && <Button variant="ghost" size="sm" onClick={() => setReplying(true)}>{t('Reply')}</Button>}
            <Button variant="ghost" size="sm" onClick={() => void resolveThread(thread.root.id, !done)}>{done ? t('Reopen') : t('Resolve')}</Button>
          </div>
        )}
    </article>
  )
}

function Composer({ quote, label, autoFocus, onSend, onCancel }: { quote?: string; label: string; autoFocus?: boolean; onSend: (body: string) => Promise<void>; onCancel: () => void }) {
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const send = async () => {
    try { await onSend(body) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <div className="note-thread" data-note-comment-composer="">
      {quote && <p className="note-thread__quote">{quote}</p>}
      <Textarea ref={field} value={body} rows={2} autoFocus={autoFocus} aria-label={label} placeholder={label} onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (composing(e)) return
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send() }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel() }
        }} />
      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={onCancel}>{t('Cancel')}</Button>
        <Button variant="primary" size="sm" disabled={!body.trim()} onClick={() => void send()}>{label}</Button>
      </div>
    </div>
  )
}
