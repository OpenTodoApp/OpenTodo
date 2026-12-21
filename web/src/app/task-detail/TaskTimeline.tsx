// The task's timeline (OpenSpec change task-panel-timeline; web-app "Task timeline",
// "Timeline filter"): comment threads and the task's grouped changes in one list,
// oldest first, starting with its creation and ending at the composer (D1, D2). A
// comment appears once, as its thread: the "commented" lines of the activity are
// dropped where the thread is shown. Built from local data, so it reads offline with
// unsent changes marked pending; "Show older" pages earlier changes from the server.
// The heading "Activity" and the All / Comments filter pin under the panel header (D3).
// Version history and Time entries open from here as dialogs over the task (D4).
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useFeature } from '../../lib/features'
import { lazy } from '../../lib/lazy'
import { useLiveCommentCount } from '../../lib/localData'
import type { Thread } from '../../lib/comments'
import type { ActivityRun } from '../../lib/activityRuns'
import type { Task } from '../../lib/types'
import { readEnum, readString, removeItem, writeString } from '../../lib/deviceStorage'
import { t } from '../../lib/i18n'
import { Button, Dialog, ErrorText, SegmentedControl, Skeleton } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useShortcutScope } from '../shortcuts'
import { RunItem, useActivityRuns } from './ActivityTab'
import { CommentsTab } from './CommentsTab'
import { onTaskDialog, takeTaskDialog, type TaskDialog } from './taskDialogs'

const HistoryTab = lazy(() => import('./HistoryTab').then((m) => ({ default: m.HistoryTab })))
const TimeTab = lazy(() => import('./TimeTab').then((m) => ({ default: m.TimeTab })))

export const TIMELINE_KEY = 'ot.taskTimeline'
/** The remembered tab of the four-tab area this replaces (task-panel-timeline D6). */
export const OLD_TAB_KEY = 'ot.taskTab'
export type TimelineFilter = 'all' | 'comments'
const FILTERS: readonly TimelineFilter[] = ['all', 'comments']

/** The filter this device remembers; an old remembered tab is read once (Comments stays Comments) and removed. */
export function readTimelineFilter(): TimelineFilter {
  const old = readString(OLD_TAB_KEY)
  if (old !== null) {
    removeItem(OLD_TAB_KEY)
    if (readString(TIMELINE_KEY) === null) {
      const filter: TimelineFilter = old === 'comments' ? 'comments' : 'all'
      writeString(TIMELINE_KEY, filter)
      return filter
    }
  }
  return readEnum(TIMELINE_KEY, FILTERS, 'all')
}

export interface TaskTimelineProps {
  task: Task
  userId?: string
  /** Viewer of the task's shared project: no restore and no time entry edits; the composer stays. */
  readOnly: boolean
  /** Open another task id (a restore may move the task across scopes and return a new id). */
  onOpen?: (id: string) => void
  /** The panel's pinned bottom, where the comment composer renders. */
  composerHost?: HTMLElement | null
  /** The task page variant: the page scrolls and the header is sticky inside it. */
  page?: boolean
}

/** The nearest ancestor that scrolls vertically (the panel's body), else the page. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}
const topOf = (scroller: HTMLElement) => (scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top)

type Entry = { key: string; ts: number; thread?: Thread; run?: ActivityRun }

/** Threads and runs in time order, oldest first; comment runs whose comment is shown as a thread are left out (D1). */
export function timelineEntries(threads: readonly Thread[], runs: readonly ActivityRun[]): Entry[] {
  const shown = new Set(threads.flatMap((th) => [th.root.id, ...th.replies.map((r) => r.id)]))
  const entries: Entry[] = [
    ...threads.map((th) => ({ key: `c:${th.root.id}`, ts: th.root.created_at, thread: th })),
    ...runs.filter((r) => !(r.type === 'comment' && shown.has(r.events[0].entityId))).map((r) => ({ key: `r:${r.id}`, ts: r.firstTs, run: r })),
  ]
  // A creation is first even when a comment shares its millisecond; otherwise changes before threads at the same time.
  const rank = (e: Entry) => (e.run?.events.some((ev) => ev.kind === 'created') ? 0 : e.run ? 1 : 2)
  return entries.sort((a, b) => a.ts - b.ts || rank(a) - rank(b))
}

/** The comment a link points at: the address's `#comment-<id>`, else none. */
export function commentInHash(hash = window.location.hash): string | null {
  const m = /^#comment-([\w-]+)$/.exec(hash)
  return m ? m[1] : null
}

export function TaskTimeline({ task, userId, readOnly, onOpen, composerHost, page = false }: TaskTimelineProps) {
  const [filter, setFilterState] = useState<TimelineFilter>(readTimelineFilter)
  const section = useRef<HTMLElement | null>(null)
  const bar = useRef<HTMLDivElement | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const [focusComment, setFocusComment] = useState<string | null>(null)
  const [focusComposer, setFocusComposer] = useState(0)
  const composerRef = useRef<HTMLElement | null>(null)
  const count = useLiveCommentCount(task.id)
  const activity = useActivityRuns(task, userId)
  const dt = useDateTimeFormat()
  const tracking = useFeature('time-tracking')

  // The heading and filter stay where they are on screen when the filter changes (as the tab bar did, task-panel-polish D5).
  const keep = useRef<{ stuck: boolean; top: number; scroller: HTMLElement } | null>(null)
  const [minHeight, setMinHeight] = useState<number | undefined>(undefined)
  const setFilter = (next: TimelineFilter) => {
    if (next === filter) return
    if (bar.current) {
      const scroller = scrollerOf(bar.current)
      const top = bar.current.getBoundingClientRect().top - topOf(scroller)
      const natural = section.current ? section.current.getBoundingClientRect().top - topOf(scroller) : top
      keep.current = { stuck: natural < top - 1, top, scroller }
    }
    setFilterState(next)
    writeString(TIMELINE_KEY, next) // device-local convenience only
  }
  useLayoutEffect(() => {
    const k = keep.current
    keep.current = null
    if (!k || !bar.current || !section.current) return
    const scroller = k.scroller
    const origin = topOf(scroller)
    if (k.stuck) {
      // Pinned: keep the bar under the header and start the list under it, with room enough below.
      const min = Math.max(0, scroller.clientHeight - bar.current.offsetHeight - Math.max(0, k.top))
      if (list.current) list.current.style.minHeight = `${min}px`
      setMinHeight(min)
      const sectionTop = section.current.getBoundingClientRect().top - origin + scroller.scrollTop
      const style = getComputedStyle(section.current)
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0)
      scroller.scrollTop = Math.max(0, sectionTop + padding - k.top)
    } else {
      const now = bar.current.getBoundingClientRect().top - origin
      if (Math.abs(now - k.top) > 1) scroller.scrollTop += now - k.top
    }
  }, [filter])

  // "Show older": earlier changes load above the first entry without moving the one in view (D1).
  // An entry is a run (`data-entry`) or a thread (`data-thread`): the anchor keeps the selector that finds it again.
  const selectorOf = (el: HTMLElement) => (el.dataset.entry ? `[data-entry="${CSS.escape(el.dataset.entry)}"]` : `[data-thread="${CSS.escape(el.dataset.thread!)}"]`)
  const anchor = useRef<{ selector: string; top: number; scroller: HTMLElement } | null>(null)
  const loadOlder = () => {
    const root = list.current
    if (root) {
      const scroller = scrollerOf(root)
      const visibleTop = topOf(scroller)
      const items = [...root.querySelectorAll<HTMLElement>('[data-entry], [data-thread]')]
      const first = items.find((el) => el.getBoundingClientRect().bottom > visibleTop + (bar.current?.offsetHeight ?? 0)) ?? items[0]
      if (first) anchor.current = { selector: selectorOf(first), top: first.getBoundingClientRect().top, scroller }
    }
    void activity.loadOlder()
  }
  useLayoutEffect(() => {
    const a = anchor.current
    if (!a || activity.loadState === 'loading') return
    anchor.current = null
    const el = list.current?.querySelector<HTMLElement>(a.selector)
    if (el) a.scroller.scrollTop += el.getBoundingClientRect().top - a.top
  }, [activity.runs, activity.loadState])

  // A link to a comment is the task's address plus #comment-<id> (#2928).
  useEffect(() => { setFocusComment(commentInHash()); setMinHeight(undefined) }, [task.id])

  // Version history and Time entries (D4): one open at a time, asked for by the menu, the
  // How line's tracked part, the palette or Statistics; focus goes back where it came from.
  const [dialog, setDialog] = useState<{ which: TaskDialog; trigger: HTMLElement | null } | null>(null)
  const shownId = useRef(task.id)
  const show = useCallback((which: TaskDialog) => {
    setDialog({ which, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null })
  }, [])
  useEffect(() => {
    shownId.current = task.id
    setDialog(null)
    const asked = takeTaskDialog(task.id)
    if (asked) show(asked)
  }, [task.id, show])
  useEffect(() => onTaskDialog((id, which) => {
    if (id !== shownId.current) return
    takeTaskDialog(id)
    show(which)
  }), [show])
  // No Time entries while the current workspace has Time tracking off (workspace-feature-switches D4).
  useEffect(() => { if (!tracking && dialog?.which === 'time') setDialog(null) }, [tracking, dialog])

  // Shift+C (outside text fields) closes a dialog, shows the timeline's end and focuses the composer (`panel.comment`).
  // It fires over the task's own dialogs only: another one (a confirmation, Spotlight's sheet) keeps the key.
  useShortcutScope('panel', { 'panel.comment': () => {
    const other = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some((el) => !el.closest('[data-task-dialog]') && !el.querySelector('[data-task-dialog]') && !el.hasAttribute('data-spotlight'))
    if (other) return
    setDialog(null)
    setFocusComposer((n) => n + 1)
  } })
  useEffect(() => {
    if (!focusComposer || !section.current) return
    const scroller = scrollerOf(section.current)
    scroller.scrollTop = scroller.scrollHeight
    const el = composerRef.current
    el?.focus()
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [focusComposer])

  const created = activity.runs.some((r) => r.events.some((ev) => ev.kind === 'created'))
  const layout = (threads: Thread[], thread: (entry: Thread) => ReactNode) => {
    if (filter === 'comments') {
      return threads.length === 0
        ? <p className="text-meta text-faint" data-comments-empty>{t('No comments yet.')}</p>
        : <ol className="space-y-4" aria-label={t('Comments')}>{threads.map(thread)}</ol>
    }
    const entries = timelineEntries(threads, activity.runs)
    return (
      <>
        {/* Nothing is older than the task's creation: once it is here, there is nothing more to show. */}
        {activity.canLoadOlder && !created && (
          <Button variant="ghost" size="sm" busy={activity.loadState === 'loading'} onClick={loadOlder} data-show-older>{t('Show older')}</Button>
        )}
        {activity.loadState === 'error' && <ErrorText>{t('Older activity could not be loaded.')}</ErrorText>}
        {/* Without its creation on this device (a task from before the activity log), the timeline starts with its date. */}
        {!created && <p className="text-meta text-faint" data-activity-times>{t('Created {instant}', { instant: dt.formatInstant(task.created_at, 'datetime') })}</p>}
        <ol className="space-y-4" aria-label={t('Activity')}>
          {entries.map((e) => e.thread ? thread(e.thread) : (
            <li key={e.key} data-entry={e.key}>
              <RunItem run={e.run!} name={activity.name} self={activity.self} project={activity.project} task={activity.taskTitle} onOpenComment={setFocusComment} />
            </li>
          ))}
        </ol>
      </>
    )
  }

  return (
    <section ref={section} className="border-t border-default px-4 pb-4 pt-1" aria-labelledby={`timeline-${task.id}`} data-timeline>
      {/* The heading and filter pin under the panel header while the timeline scrolls (web-app "Timeline filter").
          The row spans the panel's padding, so what scrolls under it is hidden to the panel's edge. */}
      <div ref={bar} data-timeline-bar
        className={`sticky z-5 -mx-4 flex min-h-11 items-center gap-3 px-4 py-1.5 ${page ? 'top-[var(--panel-header-h,0px)]' : 'top-0'} bg-surface`}>
        <h2 id={`timeline-${task.id}`} className="text-body font-semibold text-strong">{t('Activity')}</h2>
        <SegmentedControl label={t('Show')} value={filter} onChange={setFilter} className="ms-auto" data-timeline-filter
          options={[
            { id: 'all', label: t('All') },
            { id: 'comments', label: t('Comments'), count: count || undefined,
              name: count ? `${t('Comments')}, ${t('{n, plural, one {# comment} other {# comments}}', { n: count })}` : t('Comments') },
          ]} />
      </div>
      <div ref={list} className="pt-3" style={minHeight ? { minHeight, overflowAnchor: 'none' } : { overflowAnchor: 'none' }}>
        <CommentsTab ref={composerRef} task={task} userId={userId} focusComment={focusComment} composerHost={composerHost} expand={focusComposer} layout={layout} />
      </div>
      {dialog?.which === 'history' && (
        <Dialog title={t('Version history')} onClose={() => setDialog(null)} trigger={dialog.trigger} placement="sheet" size="lg" data-task-dialog="history">
          <Suspense fallback={<Skeleton shape="line" count={4} label={t('Loading history')} />}>
            <HistoryTab taskId={task.id} readOnly={readOnly} onRestored={(id) => { setDialog(null); if (id !== task.id) onOpen?.(id) }} />
          </Suspense>
        </Dialog>
      )}
      {dialog?.which === 'time' && tracking && (
        <Dialog title={t('Time entries')} onClose={() => setDialog(null)} trigger={dialog.trigger} placement="sheet" size="lg" data-task-dialog="time">
          <Suspense fallback={<Skeleton shape="line" count={4} />}>
            <TimeTab task={task} readOnly={readOnly} />
          </Suspense>
        </Dialog>
      )}
    </section>
  )
}
