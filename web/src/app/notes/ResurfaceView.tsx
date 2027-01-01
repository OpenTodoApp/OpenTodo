// Resurface (OpenSpec change notes-resurface, D4): a few older notes, one at a time,
// each with Keep, Make task, Shelve or Delete. The queue is read once when the screen opens and
// walked in order, so a decision never reshuffles what is left. The weekly review's
// Notes step embeds the same queue without the day's cap (D7).
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { noteParent } from '../../lib/attachments'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useAllLabels, useProjects, useResurfaceRows, useUserPrefsRow } from '../../lib/localData'
import { noteText } from '../../lib/noteList'
import { useNoteRowsLoaded } from '../../lib/noteRows'
import { dueNotes, notesPerDay, resurfaceable, todaysNotes, writtenAgo } from '../../lib/resurface'
import { keysOf } from '../../lib/shortcuts'
import type { Note } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Icon, LabelChip, PageBody, PageHeader, Tooltip, useMediaQuery } from '../../ui'
import { reportActionError } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { Markdown } from '../Markdown'
import { beginSwipe, SWIPE } from '../rowSwipe'
import { navigate } from '../router'
import { useShortcutScope, isActivationTarget } from '../shortcuts'
import { useToastAbove } from '../TriageBar'
import type { ResurfaceDecision } from '../../lib/resurfaceOps'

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
export function ResurfaceQueue({ phone, all = false, embedded = false, onCount }: { phone: boolean; all?: boolean; embedded?: boolean; onCount?: (c: { n: number; total: number }) => void }) {
  const { ids, byId, freeze } = useQueue(all)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  // A note shelved, deleted or made a template meanwhile (another device) is passed over.
  const left = useMemo(() => (ids ?? []).slice(index).filter((id) => { const n = byId.get(id); return !!n && resurfaceable(n) }), [ids, index, byId])
  const note = left.length ? byId.get(left[0])! : null
  const pos = ids && note ? ids.indexOf(note.id) : -1
  useEffect(() => { if (ids) onCount?.({ n: pos >= 0 ? pos + 1 : ids.length + 1, total: ids.length }) }, [ids, pos, onCount])
  const card = useRef<HTMLElement>(null)

  const run = useCallback(async (d: ResurfaceDecision) => {
    if (!note || busy) return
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
  }, [note, busy, pos, freeze])

  useShortcutScope('view', {
    'resurface.keep': () => { if (!note) return false; void run('keep') },
    'resurface.task': () => { if (!note) return false; void run('task') },
    'resurface.shelve': () => { if (!note) return false; void run('shelve') },
    'resurface.delete': () => { if (!note) return false; void run('delete') },
    'resurface.open': (e) => { if (!note || isActivationTarget(e.target)) return false; openNote(note.id) },
    'resurface.escape': () => { if (embedded) return false; back() },
  }, { view: 'notes' })

  useEffect(() => { card.current?.focus({ preventScroll: true }) }, [note?.id])

  if (!ids) return null
  if (!note) {
    return embedded
      ? <p className="flex items-center gap-2 py-2 text-body text-muted" data-empty-state="resurface"><Icon name="circle-check-big" className="shrink-0 text-success" />{t('No notes waiting.')}</p>
      : <div data-empty-state="resurface"><EmptyState title={t('Done for today')} /></div>
  }
  return (
    <>
      <ResurfaceCard key={note.id} note={note} cardRef={card} swipe={phone} embedded={embedded} onSwipe={(d) => void run(d)} />
      <DecisionBar phone={phone} pinned={phone && !embedded} embedded={embedded} busy={busy} onDecide={(d) => void run(d)} />
    </>
  )
}

/** The note: its age, project and labels, then the note itself; activating it opens the note. */
function ResurfaceCard({ note, cardRef, swipe, embedded, onSwipe }: { note: Note; cardRef: React.RefObject<HTMLElement | null>; swipe: boolean; embedded: boolean; onSwipe: (d: ResurfaceDecision) => void }) {
  const projects = useProjects()
  const labels = useAllLabels()
  const project = note.project_id ? projects.find((p) => p.id === note.project_id) : undefined
  const chips = (note.labels ?? []).map((id) => labels.find((l) => l.id === id)).filter((l) => !!l)
  const text = noteText(note)
  const title = note.title.trim()
  const [offset, setOffset] = useState(0)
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
    <article data-drag-id="resurface-card" ref={cardRef} tabIndex={-1} aria-label={title || t('Untitled note')} data-resurface-card={note.id}
      onPointerDown={onPointerDown}
      className={`relative max-w-[42rem] pt-2 outline-none motion-safe:animate-[row-fade-in_250ms_var(--ease-calm)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus ${swipe ? 'touch-pan-y' : ''}`}>
      {word && <span aria-hidden className="absolute top-2 text-meta font-semibold text-muted" style={{ insetInlineStart: offset > 0 ? 0 : undefined, insetInlineEnd: offset < 0 ? 0 : undefined }} data-resurface-word>{word}</span>}
      <div style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-muted" data-resurface-meta>
          <span>{writtenAgo(note.created_at || Date.now(), logicalToday())}</span>
          {project && <span className="truncate">{project.name}</span>}
          {chips.map((l) => <LabelChip key={l.id} name={l.name} color={l.color} />)}
        </p>
        {title && (
          <h2 className={`user-text mt-3 font-semibold text-strong ${embedded ? 'text-h3' : 'text-h2'}`}>
            <button type="button" onClick={() => openNote(note.id)} className="rounded-control text-start focus-visible:outline-2 focus-visible:outline-focus" data-resurface-open>{title}</button>
          </h2>
        )}
        {/* A click on the text opens the note too; its links and boxes keep their own clicks. Enter opens it from the keyboard. */}
        <div className="stream-text user-text mt-2 cursor-text text-prose text-default" data-resurface-text
          onClick={(e) => { if (!(e.target as Element).closest('a, button, input')) openNote(note.id) }}>
          {text.trim() ? <Markdown source={text} taskId={noteParent(note.id)} /> : !title && <p className="text-faint">{t('Untitled note')}</p>}
        </div>
      </div>
    </article>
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
