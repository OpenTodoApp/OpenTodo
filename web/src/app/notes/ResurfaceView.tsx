// Resurface (OpenSpec change notes-resurface, D4): a few older notes, one at a time,
// each with Keep, Make task, Shelve or Delete. The queue is read once when the screen opens and
// walked in order, so a decision never reshuffles what is left. The weekly review's
// Notes step embeds the same queue without the day's cap (D7).
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { lazy } from '../../lib/lazy'
import { noteParent } from '../../lib/attachments'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useAllLabels, useProjects, useResurfaceRows, useUserPrefsRow } from '../../lib/localData'
import { noteText } from '../../lib/noteList'
import { useNoteRowsLoaded } from '../../lib/noteRows'
import { foldNote } from '../../lib/ops'
import { dueNotes, notesPerDay, resurfaceable, todaysNotes, writtenAgo } from '../../lib/resurface'
import { keysOf } from '../../lib/shortcuts'
import type { Note } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Icon, IconButton, LabelChip, overlayDepth, PageBody, PageHeader, Tooltip, useMediaQuery } from '../../ui'
import { reportActionError } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { Markdown } from '../Markdown'
import { beginSwipe, SWIPE } from '../rowSwipe'
import { navigate } from '../router'
import { useShortcutScope, isActivationTarget } from '../shortcuts'
import { useToastAbove } from '../TriageBar'
import { useTapOutside } from '../task-list/tapOutside'
import type { ResurfaceDecision } from '../../lib/resurfaceOps'
import { NoteTitleInput, useNoteEditable } from './NoteTitleInput'
import { notesEditorChunk } from './noteEditorChunks'
import type { InitialNoteView } from '../NotesEditor'

const LazyNotesEditor = lazy(() => notesEditorChunk.load().then((c) => ({ default: c })))

const DECISIONS: readonly { id: ResurfaceDecision; key: string }[] = [
  { id: 'keep', key: 'resurface.keep' },
  { id: 'task', key: 'resurface.task' },
  { id: 'shelve', key: 'resurface.shelve' },
  { id: 'delete', key: 'resurface.delete' },
]
const label = (d: ResurfaceDecision) => (d === 'keep' ? t('Keep') : d === 'task' ? t('Make task') : d === 'shelve' ? t('Shelve') : t('Delete'))

const openNote = (id: string) => navigate({ view: 'notes', id })
const back = () => navigate({ view: 'notes' })

/**
 * The ids to walk: today's few, or (`all`) every due note not decided today. They follow
 * the rows until the first decision (a first sync may still be arriving), then stay put,
 * so a decision never reshuffles what is left.
 */
function useQueue(all: boolean): { ids: string[] | null; byId: ReadonlyMap<string, Note>; freeze: () => void } {
  const notes = useNoteRowsLoaded()
  const rows = useResurfaceRows()
  const prefs = useUserPrefsRow()
  const [frozen, setFrozen] = useState<string[] | null>(null)
  const live = useMemo(() => {
    if (notes === undefined || rows === undefined || prefs === undefined) return null
    const today = logicalToday()
    const per = notesPerDay(prefs)
    return per === 0 ? [] : (all ? dueNotes(notes, rows, today).map((d) => d.note) : todaysNotes(notes, rows, today, per)).map((n) => n.id)
  }, [all, notes, rows, prefs])
  const byId = useMemo(() => new Map((notes ?? []).map((n) => [n.id, n])), [notes])
  const ids = frozen ?? live
  const freeze = useCallback(() => setFrozen((f) => f ?? live), [live])
  return { ids, byId, freeze }
}

/** The page at /notes/resurface. */
export function ResurfaceView() {
  const phone = !useMediaQuery(DESKTOP_HEADER_QUERY)
  const off = notesPerDay(useUserPrefsRow()) === 0
  const [count, setCount] = useState<{ n: number; total: number } | null>(null)
  return (
    <PageBody data-resurface flush={phone} className={phone ? 'flex min-h-full flex-col' : undefined}>
      <PageHeader title={t('Resurface')} help="notes-resurface" kind="tool" back={{ label: t('Notes'), onClick: back, hideFrom: 'lg' }}
        meta={count && count.total > 1 && count.n <= count.total ? t('{n} of {total}', { n: count.n, total: count.total }) : undefined} />
      {off ? (
        <EmptyState title={t('Resurface is off.')} action={{ label: t('Notes settings'), onClick: () => navigate({ view: 'settings', section: 'features', page: 'notes' }) }} />
      ) : <ResurfaceQueue phone={phone} onCount={setCount} />}
    </PageBody>
  )
}

/**
 * One note at a time with its three decisions. `all` walks every due note (the weekly
 * review); `embedded` keeps the bar in the page and says "No notes waiting" at the end.
 */
export interface ResurfaceQueueState { remaining: number; editing: boolean }

export function ResurfaceQueue({ phone, all = false, embedded = false, onCount, onState }: {
  phone: boolean; all?: boolean; embedded?: boolean
  onCount?: (c: { n: number; total: number }) => void
  onState?: (state: ResurfaceQueueState | null) => void
}) {
  const { ids, byId, freeze } = useQueue(all)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<{ id: string; field: 'title' | 'body'; initialView?: InitialNoteView } | null>(null)
  // A note shelved, deleted or made a template meanwhile (another device) is passed over.
  const left = useMemo(() => (ids ?? []).slice(index).filter((id) => { const n = byId.get(id); return !!n && resurfaceable(n) }), [ids, index, byId])
  const note = left.length ? byId.get(left[0])! : null
  const editable = useNoteEditable(note)
  const editing = !!note && editable && edit?.id === note.id
  const pos = ids && note ? ids.indexOf(note.id) : -1
  useEffect(() => { if (ids) onCount?.({ n: pos >= 0 ? pos + 1 : ids.length + 1, total: ids.length }) }, [ids, pos, onCount])
  const card = useRef<HTMLElement>(null)
  const restoreCardFocus = useRef(true)
  // Editing changes the note's content clock: keep the queue's current note even if
  // it would otherwise no longer be due. Report that same queue to the review step.
  useEffect(() => { if (ids) onState?.({ remaining: left.length, editing }) }, [ids, left.length, editing, onState])
  useEffect(() => () => onState?.(null), [onState])
  const activate = (field: 'title' | 'body', point?: InitialNoteView['point']) => {
    if (!note || busy || editing) return
    if (!editable) { openNote(note.id); return }
    freeze()
    const scroller = card.current?.querySelector<HTMLElement>('[data-resurface-body-scroll]')
    setEdit({ id: note.id, field, initialView: scroller ? { scroller, scrollTop: scroller.scrollTop, point } : undefined })
  }
  const closeEditor = () => setEdit(null)
  // Outside taps (not scrolling or dragging) finish the automatic save. Keep the
  // editor open for its own controls and for the pickers/dialogs they open.
  useTapOutside(editing, (target) => !!target && (
    !!card.current?.querySelector('[data-note-form]')?.contains(target) ||
    overlayDepth() > 0 ||
    (target instanceof Element && !!target.closest('[data-overlay-root], [data-overlay]'))
  ), () => {
    restoreCardFocus.current = false
    closeEditor()
  })

  const run = useCallback(async (d: ResurfaceDecision) => {
    if (!note || busy || editing) return
    freeze()
    setBusy(true)
    try {
      const { decide } = await import('../../lib/resurfaceOps')
      const r = await decide(note.id, d)
      showUndoToast(r.label, r.undoId)
      setIndex(pos + 1)
    } catch (err) {
      reportActionError(err)
    } finally {
      setBusy(false)
    }
  }, [note, busy, editing, pos, freeze])

  useShortcutScope('view', {
    'resurface.keep': () => { if (!note || editing) return false; void run('keep') },
    'resurface.task': () => { if (!note || editing) return false; void run('task') },
    'resurface.shelve': () => { if (!note || editing) return false; void run('shelve') },
    'resurface.delete': () => { if (!note || editing) return false; void run('delete') },
    'resurface.open': (e) => { if (!note || editing || isActivationTarget(e.target)) return false; activate('body') },
    'resurface.escape': () => { if (editing) { closeEditor(); return } if (embedded) return false; back() },
  }, { view: 'notes' })

  useEffect(() => {
    if (editing) return
    // Escape and an empty-space tap return focus to the card; a tap on another
    // control keeps the focus that the person just moved there.
    if (restoreCardFocus.current || document.activeElement === document.body) card.current?.focus({ preventScroll: true })
    restoreCardFocus.current = true
  }, [note?.id, editing])

  if (!ids) return null
  if (!note) {
    return embedded
      ? <p className="flex items-center gap-2 py-2 text-body text-muted" data-empty-state="resurface"><Icon name="circle-check-big" className="shrink-0 text-success" />{t('No notes waiting.')}</p>
      : <div data-empty-state="resurface"><EmptyState title={t('Done for today')} /></div>
  }
  return (
    <>
      <ResurfaceCard key={note.id} note={note} cardRef={card} swipe={phone && !editing} embedded={embedded}
        editField={editing ? edit.field : null} initialView={editing ? edit.initialView : undefined} onActivate={activate} onClose={closeEditor} onSwipe={(d) => void run(d)} />
      <DecisionBar phone={phone} pinned={phone && !embedded && !editing} embedded={embedded} busy={busy || editing} onDecide={(d) => void run(d)} />
    </>
  )
}

/** The note: its age, project and labels, then the note itself, editable in place. */
function ResurfaceCard({ note, cardRef, swipe, embedded, editField, initialView, onActivate, onClose, onSwipe }: {
  note: Note; cardRef: React.RefObject<HTMLElement | null>; swipe: boolean; embedded: boolean
  editField: 'title' | 'body' | null; initialView?: InitialNoteView; onActivate: (field: 'title' | 'body', point?: InitialNoteView['point']) => void
  onClose: () => void; onSwipe: (d: ResurfaceDecision) => void
}) {
  const projects = useProjects()
  const labels = useAllLabels()
  const project = note.project_id ? projects.find((p) => p.id === note.project_id) : undefined
  const chips = (note.labels ?? []).map((id) => labels.find((l) => l.id === id)).filter((l) => !!l)
  const text = noteText(note)
  const title = note.title.trim()
  const [offset, setOffset] = useState(0)
  const [reviewTools, setReviewTools] = useState<HTMLDivElement | null>(null)
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!swipe) return
    beginSwipe(e, {
      onLock: () => undefined,
      onMove: setOffset,
      onEnd: (fire) => { setOffset(0); if (fire === 'right') onSwipe('keep'); else if (fire === 'left') onSwipe('shelve') },
    })
  }
  const word = offset >= SWIPE.reveal ? t('Keep') : offset <= -SWIPE.reveal ? t('Shelve') : null
  return (
    <article data-drag-id="resurface-card" ref={cardRef} tabIndex={-1} aria-label={title || t('Untitled note')} data-resurface-card={note.id} data-resurface-editing={!!editField || undefined}
      onPointerDown={onPointerDown}
      className={`relative max-w-[42rem] pt-2 outline-none motion-safe:animate-[row-fade-in_250ms_var(--ease-calm)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus ${swipe ? 'touch-pan-y' : ''}`}>
      {word && <span aria-hidden className="absolute top-2 text-meta font-semibold text-muted" style={{ insetInlineStart: offset > 0 ? 0 : undefined, insetInlineEnd: offset < 0 ? 0 : undefined }} data-resurface-word>{word}</span>}
      <div data-resurface-content style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted" data-resurface-meta>
          <span>{writtenAgo(note.created_at || Date.now(), logicalToday())}</span>
          {project && <span className="truncate">{project.name}</span>}
          {chips.map((l) => <LabelChip key={l.id} name={l.name} color={l.color} />)}
        </p>
        <div className="mt-2" data-resurface-form data-note-form={editField ? note.id : undefined}>
          <div className="flex items-start gap-2" data-resurface-title-row>
            <div className="min-w-0 flex-1" data-resurface-title-text>
              {editField ? (
                <NoteTitleInput note={note} readOnly={false} autoFocus={editField === 'title'} size={embedded ? 'review' : 'resurface'} onEscape={onClose} />
              ) : (
                <h2 className={`user-text font-semibold text-strong ${embedded ? 'text-h3' : 'text-h2'}`}>
                  <button type="button" onClick={() => onActivate('title')} className="block w-full rounded-control py-1 text-start focus-visible:outline-2 focus-visible:outline-focus" data-resurface-open>{title || t('Untitled note')}</button>
                </h2>
              )}
            </div>
            <div ref={setReviewTools} className="flex w-24 shrink-0 items-center justify-end" data-resurface-tools />
            <IconButton icon="external-link" label={t('Open note')} size="sm" className="touch-target shrink-0" onClick={() => openNote(note.id)} data-resurface-full-note />
          </div>
          {/* Keep one scroll container across reading and editing; a new note remounts the card. */}
          <div className="ui-scroller" data-resurface-body-scroll tabIndex={editField ? undefined : 0} role="region" aria-label={t('Notes')}>
            {/* Links and boxes keep their own clicks; clicking the text edits it. */}
            {editField ? <ResurfaceBodyEditor note={note} field={editField} onClose={onClose} reviewTools={reviewTools} initialView={initialView} /> : (
              <div className="stream-text user-text mt-1 cursor-text text-prose text-default" data-resurface-text
                onClick={(e) => { if (!(e.target as Element).closest('a, button, input')) onActivate('body', e.detail ? { left: e.clientX, top: e.clientY } : undefined) }}>
                {text.trim() && <Markdown source={text} className="resurface-preview" taskId={noteParent(note.id)} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

/** The same rich-text field as the Notes page, without its surrounding chrome. */
function ResurfaceBodyEditor({ note, field, onClose, reviewTools, initialView }: { note: Note; field: 'title' | 'body'; onClose: () => void; reviewTools: HTMLDivElement | null; initialView?: InitialNoteView }) {
  const [NotesEditor] = useState(() => notesEditorChunk.loaded() ?? LazyNotesEditor)
  const needsFold = !note.notes_doc && !!note.description
  const [foldFailed, setFoldFailed] = useState(false)
  useEffect(() => {
    if (!needsFold) return
    // A legacy Markdown note needs its local document before the editor mounts.
    // Keep the preview and its scroll position visible until the fold arrives.
    let active = true
    void foldNote('note', note.id).then((written) => {
      if (active && !written) setFoldFailed(true)
    }, (error) => {
      if (active) { reportActionError(error); setFoldFailed(true) }
    })
    return () => { active = false }
  }, [needsFold, note.id])
  const preview = <div aria-busy="true"><Markdown source={noteText(note)} className="resurface-preview" taskId={noteParent(note.id)} /></div>
  return (
    <div className="mt-1">
      <Suspense fallback={preview}>
        {needsFold && !foldFailed ? preview : <NotesEditor note={{ ...note, entity: 'note' }} readOnly={false} autoFocus={field === 'body'} onEscape={onClose} outline="menu" reviewTools={reviewTools} initialView={initialView} />}
      </Suspense>
    </div>
  )
}

/**
 * Keep, Make task, Shelve, Delete: four buttons under the note, or a row of them pinned at the
 * bottom on a phone. Keep leads, unless the review's Next already does (embedded).
 */
function DecisionBar({ phone, pinned, embedded, busy, onDecide }: { phone: boolean; pinned: boolean; embedded: boolean; busy: boolean; onDecide: (d: ResurfaceDecision) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  useToastAbove(bar, pinned)
  const buttons = DECISIONS.map((d) => {
    const b = <Button key={d.id} variant={d.id === 'keep' && !embedded ? 'primary' : 'secondary'} size={phone ? 'lg' : 'md'} className={phone ? 'min-w-0 flex-1' : undefined}
      disabled={busy} onClick={() => onDecide(d.id)} data-decision={d.id}>{label(d.id)}</Button>
    return phone ? b : <Tooltip key={d.id} label={label(d.id)} shortcut={keysOf(d.key)}>{b}</Tooltip>
  })
  return (
    <>
      {pinned && <div aria-hidden className="min-h-4 flex-1" />}
      <div ref={bar} role="toolbar" aria-label={t('Decisions')} data-resurface-bar={phone ? 'phone' : 'desktop'}
        className={pinned ? 'sticky bottom-0 z-5 -mx-page-gutter flex gap-2 border-t border-soft bg-canvas px-page-gutter py-2' : `mt-6 flex gap-2 ${phone ? '' : 'flex-wrap'}`}>
        {buttons}
      </div>
    </>
  )
}
