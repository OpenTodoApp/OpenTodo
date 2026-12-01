// Comments · Activity · History · Time area of the task panel (OpenSpec task-detail-redesign,
// D5; web-app "Comments, activity and history tabs"). The last tab is remembered on
// this device; Shift+C switches to Comments and focuses the composer. History is
// a separate chunk, loaded when its tab is first opened.
import { useFeature } from '../../lib/features'
import { Skeleton } from '../../ui'
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { useLiveCommentCount } from '../../lib/localData'
import type { Task } from '../../lib/types'
import { Tabs } from '../../ui'
import { ActivityTab } from './ActivityTab'
import { CommentsTab } from './CommentsTab'
import { TimeTab, useTaskTotal } from './TimeTab'
import { formatMinutes } from '../../lib/duration'
import { spokenMinutes } from '../../lib/time'
import { useTaskEntries } from '../../lib/timeEntries'
import { useShortcutScope } from '../shortcuts'
import { t } from '../../lib/i18n'
import { initialTaskTab, onTaskTabRequest, takeTaskTab, writeTaskTab, type TaskTab } from './taskTab'

const HistoryTab = lazy(() => import('./HistoryTab').then((m) => ({ default: m.HistoryTab })))


export interface ConversationTabsProps {
  task: Task
  userId?: string
  /** Viewer of the task's shared project: no restore, composer still available. */
  readOnly: boolean
  /** Open another task id (a restore may move the task across scopes and return a new id). */
  onOpen?: (id: string) => void
  /** The panel's pinned bottom, where the comment composer renders while Comments is shown. */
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

export function ConversationTabs({ task, userId, readOnly, onOpen, composerHost, page = false }: ConversationTabsProps) {
  const [tab, setTabState] = useState<TaskTab>(() => initialTaskTab(task.id))
  // The tab bar stays where it is on screen when the tab changes (task-panel-polish D5):
  // its position before the switch, and the height that keeps a shorter tab from pulling it down.
  const section = useRef<HTMLElement | null>(null)
  const bar = useRef<HTMLDivElement | null>(null)
  const keep = useRef<{ stuck: boolean; top: number; scroller: HTMLElement } | null>(null)
  const [minHeight, setMinHeight] = useState<number | undefined>(undefined)
  const [focusComment, setFocusComment] = useState<string | null>(null)
  const [focusComposer, setFocusComposer] = useState(0)
  const composerRef = useRef<HTMLElement | null>(null)
  const count = useLiveCommentCount(task.id)
  // Time (time-tracking D5): "Time · 35m" once something was tracked.
  const tracked = useTaskTotal(task.id)
  const hasEntries = useTaskEntries(task.id).length > 0

  const setTab = (item: TaskTab) => {
    if (bar.current && item !== tab) {
      const scroller = scrollerOf(bar.current)
      const top = bar.current.getBoundingClientRect().top - (scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top)
      const natural = section.current ? section.current.getBoundingClientRect().top - (scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top) : top
      // Pinned: the section starts above the top of the scroller while the bar sits at it.
      keep.current = { stuck: natural < top - 1, top, scroller }
    }
    setTabState(item)
    writeTaskTab(item)
  }

  useLayoutEffect(() => {
    const k = keep.current
    keep.current = null
    if (!k || !bar.current || !section.current) return
    // The scroller found before the switch: with a shorter tab it may no longer overflow.
    const scroller = k.scroller
    const origin = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top
    if (k.stuck) {
      // Keep the bar pinned and start the new tab under it: enough height below the bar, then
      // the scroll position that puts the section's start just above the visible area.
      const min = Math.max(0, scroller.clientHeight - bar.current.offsetHeight - Math.max(0, k.top))
      // On the element first, so the scroll position below is not clamped by the shorter tab.
      const tabPanel = bar.current.nextElementSibling as HTMLElement | null
      if (tabPanel) tabPanel.style.minHeight = `${min}px`
      setMinHeight(min)
      const sectionTop = section.current.getBoundingClientRect().top - origin + scroller.scrollTop
      const style = getComputedStyle(section.current)
      const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0)
      scroller.scrollTop = Math.max(0, sectionTop + padding - k.top)
    } else {
      const now = bar.current.getBoundingClientRect().top - origin
      if (Math.abs(now - k.top) > 1) scroller.scrollTop += now - k.top
    }
  }, [tab])

  useEffect(() => { setFocusComment(null); setMinHeight(undefined) }, [task.id])
  // A task opened for one tab while this area shows (statistics-time-entries D4).
  // A one-off tab for this task (statistics-time-entries D4): taken when the area opens on it or
  // moves to it, and when it is asked for while the area already shows it. Other tasks' requests pass by.
  const shownId = useRef(task.id)
  useEffect(() => {
    shownId.current = task.id
    const asked = takeTaskTab(task.id)
    if (asked) setTabState(asked)
  }, [task.id])
  useEffect(() => onTaskTabRequest((id) => {
    if (id !== shownId.current) return
    const asked = takeTaskTab(id)
    if (asked) setTabState(asked)
  }), [])
  // No Time tab while the current workspace has Time tracking off (workspace-feature-switches D4).
  const tracking = useFeature('time-tracking')
  useEffect(() => { if (!tracking && tab === 'time') setTabState('comments') }, [tracking, tab, setTabState])

  // Shift+C (outside text fields) shows Comments and focuses the composer (`panel.comment`); `c` completes the selected task.
  useShortcutScope('panel', { 'panel.comment': () => { setTab('comments'); setFocusComposer((n) => n + 1) } })

  // After the Comments tab rendered: focus the composer and bring it into view.
  useEffect(() => {
    if (!focusComposer) return
    const el = composerRef.current
    el?.focus()
    el?.scrollIntoView?.({ block: 'nearest' })
  }, [focusComposer, tab])

  return (
    <section ref={section} className="border-t border-default px-4 pb-4 pt-1" aria-label={t('Comments, activity, history and time')} data-conversation>
      {/* The tab bar pins under the panel header while the thread scrolls (web-app "Conversation tabs stay reachable").
          It spans the panel's padding, which the row inside keeps, so a long translation scrolls to the panel's edge. */}
      <Tabs label={t('Task conversation')} value={tab} onChange={(id) => setTab(id as TaskTab)}
        rowRef={(el) => { bar.current = el }} panelStyle={minHeight ? { minHeight, overflowAnchor: 'none' } : { overflowAnchor: 'none' }}
        rowClassName={`sticky z-5 -mx-4 [&>[role=tablist]]:px-4 ${page ? 'top-[var(--panel-header-h,0px)] bg-canvas' : 'top-0 bg-surface'}`}
        // The row fits the panel (sidebar-brand-and-row-grid D6): icons with their counts when the words do not fit.
        fit
        tabs={[
          { id: 'comments', label: t('Comments'), count, icon: 'message-circle', name: count != null ? t('Comments, {n}', { n: count }) : t('Comments') },
          { id: 'activity', label: t('Activity'), icon: 'activity', name: t('Activity') },
          { id: 'history', label: t('History'), icon: 'history', name: t('History') },
          ...(tracking ? [{ id: 'time', label: hasEntries ? t('Time · {duration}', { duration: formatMinutes(tracked) }) : t('Time', { context: 'tracking' }), icon: 'timer' as const,
            word: t('Time', { context: 'tracking' }), value: hasEntries ? formatMinutes(tracked) : undefined,
            name: hasEntries ? t('Time, {duration}', { duration: spokenMinutes(tracked) }) : t('Time', { context: 'tracking' }) }] : []),
        ]}>
        {tab === 'comments' && <CommentsTab ref={composerRef} task={task} userId={userId} focusComment={focusComment} composerHost={composerHost} expand={focusComposer} />}
        {tab === 'activity' && (
          <ActivityTab task={task} userId={userId} onOpenComment={(id) => { setFocusComment(id); setTab('comments') }} />
        )}
        {tab === 'history' && (
          <Suspense fallback={<Skeleton shape="line" count={4} label={t('Loading history')} />}>
            <HistoryTab taskId={task.id} readOnly={readOnly} onRestored={(id) => id !== task.id && onOpen?.(id)} />
          </Suspense>
        )}
        {tab === 'time' && tracking && <TimeTab task={task} readOnly={readOnly} />}
      </Tabs>
    </section>
  )
}
