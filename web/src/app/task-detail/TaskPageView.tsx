// The task as a page (OpenSpec change task-full-page, design D1): a compact header
// with the breadcrumb (project › section › task), the task's place in the list it was
// opened from ("4 / 12") with the next and previous task, the menu and Close; then
// two columns: the content (title, notes, subtasks, attachments, the conversation and
// its composer pinned to the bottom) and the facts (TaskFacts). Below 1024 px the
// facts sit under the notes (below 768 px a phone draws the task with PhoneTaskPage).
// Esc, Close and Back return to the list.
import { isWontDo } from '../../lib/wontDo'
import { useLayoutEffect, useRef, useState, Suspense } from 'react'
import { roleOf } from '../../lib/sharing'
import { t } from '../../lib/i18n'
import { DESKTOP_HEADER_QUERY, IconButton, PAGE_FRAME, PageHeader, useMediaQuery, useNarrow } from '../../ui'
import { navigate } from '../router'
import { SampleNotice } from '../SampleNotice'
import { isSample } from '../../lib/sampleTasks'
import { useShortcutScope } from '../shortcuts'
import { blockedByFocus, deadlineFocus, dueFocus, estimateFocus } from '../signals'
import { ProjectMark } from '../ProjectMark'
import { keysOf } from '../../lib/shortcuts'
import { AttachmentsRow } from './AttachmentsRow'
import { TaskTimeline } from './TaskTimeline'
import { FieldsGroup } from './FieldsGroup'
import { BillingSlot } from './BillingSlot'
import { CompletionHistory } from './CompletionHistory'
import { Subtasks } from './Subtasks'
import { TaskActionsMenu } from './TaskActionsMenu'
import { TaskFacts } from './TaskFacts'
import { ReadOnlyNote, TaskHead, TaskRelations } from './TaskHead'
import { useFollowing, useOccurrenceView } from './occurrenceView'
import { TaskNotes } from './TaskNotes'
import { lazy } from '../../lib/lazy'
import { TaskPath } from './TaskPath'
import { useFooterKeepsScroll } from './pinnedFooterScroll'
import { useTaskDetail } from './useTaskDetail'
import type { TaskPageViewProps } from './taskPageProps'

// Publishing a task page is rare: its dialog is not on the first load.
const TaskPageDialog = lazy(() => import('./TaskPageDialog').then((m) => ({ default: m.TaskPageDialog })))

export type { TaskPageViewProps } from './taskPageProps'

export function TaskPageView({ taskId, userId, readOnly: viewer, projects, labelMap, nav, onOpen }: TaskPageViewProps) {
  const root = useRef<HTMLDivElement>(null)
  const m = useTaskDetail({ taskId, readOnly: viewer, projects, labelMap, onClose: nav.onBack, onOpen, scope: root })
  // On This occurrence a series' values show without editing them (series-exceptions D5).
  const occurrence = useOccurrenceView(m.task)
  const readOnly = viewer || !!occurrence
  // Under This and following only the series' own fields are edited: the first edit splits it (series-split D6).
  const following = useFollowing(m.task)
  const locked = readOnly || !!following
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  // A column narrower than 40 rem (a tablet beside the sidebar): the header's row keeps the nearest step up, as the phone bar does (tablet-header-room).
  const [rootRef, narrow] = useNarrow(root)
  // The pinned bottom of the content column: the comment composer renders here while Comments is shown.
  const [footer, setFooter] = useState<HTMLDivElement | null>(null)
  useFooterKeepsScroll(footer)
  // The header's height, so the conversation's tab bar and the facts pin just under it.
  useLayoutEffect(() => {
    const el = root.current
    const head = el?.querySelector<HTMLElement>('[data-page-header]')
    if (el && head) el.style.setProperty('--panel-header-h', `${head.offsetHeight}px`)
  })

  // The task page's keys (keyboard-shortcuts): j and k step through the list, Esc returns to it.
  useShortcutScope('view', {
    'task.next': () => (nav.hasNext ? nav.onStep(1) : false),
    'task.prev': () => (nav.hasPrev ? nav.onStep(-1) : false),
    'task.escape': (e) => {
      // An overlay above the page (a popover, a dialog) keeps its own Escape.
      if ((e.target as HTMLElement | null)?.closest('[data-overlay], [data-overlay-root]')) return false
      nav.onBack()
    },
    'task.parent': () => {
      if (!m.parent || m.parent.deleted_at) return false
      onOpen(m.parent.id)
    },
    // The list's keys for the open task (GitHub issue #4022).
    'task.rename': () => {
      const el = m.titleField.current
      if (!el || locked) return false
      el.focus()
      el.select()
    },
    'task.complete': () => { if (!m.task || readOnly) return false; m.toggle(m.task) },
    // Won't do (wont-do-key): the task menu's action; on a Won't do task it reopens it, as c does.
    'task.wont-do': () => {
      const task = m.task
      if (!task || readOnly || task.deleted_at) return false
      if (task.completed_at) { if (!isWontDo(task)) return false; m.toggle(task); return }
      void import('../bulk/BulkActions').then((b) => b.runBulk([task.id], { kind: 'wont-do' }))
    },
    'task.date': () => { if (!m.task || locked) return false; dueFocus.request(m.task.id) },
    'task.deadline': () => { if (!m.task || locked) return false; deadlineFocus.request(m.task.id) },
    'task.estimate': () => { if (!m.task || locked) return false; estimateFocus.request(m.task.id) },
    'task.blocked-by': () => { if (!m.task || readOnly) return false; blockedByFocus.request(m.task.id) },
  }, { view: 'task' })

  const { task } = m
  if (!task) return null
  const project = task.project_id ? projects.find((p) => p.id === task.project_id) : undefined

  const stepper = (
    <>
      {nav.position && (
        <span className="px-1 text-meta tabular-nums text-muted" data-task-position>
          <span aria-hidden="true">{nav.position.index + 1} / {nav.position.total}</span>
          <span className="sr-only">{t('Task {n} of {total}', { n: nav.position.index + 1, total: nav.position.total })}</span>
        </span>
      )}
      {nav.position && <IconButton icon="arrow-up" size="sm" label={t('Previous task')} shortcut={keysOf('task.prev')} disabled={!nav.hasPrev} onClick={() => nav.onStep(-1)} data-task-prev />}
      {nav.position && <IconButton icon="arrow-down" size="sm" label={t('Next task')} shortcut={keysOf('task.next')} disabled={!nav.hasNext} onClick={() => nav.onStep(1)} data-task-next />}
    </>
  )
  // The first crumb leads back to the list the task was opened from (Today, a view, a
  // label), with the task selected there; the project follows when it is another page.
  // Every parent follows, the middle ones folded when there is more than one. A phone shows the
  // nearest step only.
  const origin = nav.backLabel && !nav.fromProject
  const crumbs = (
    <TaskPath
      origin={origin ? { label: nav.backLabel, onClick: nav.onBack } : null}
      project={project
        ? { label: project.name, onClick: nav.fromProject ? nav.onBack : () => navigate({ view: 'project', id: project.id }), mark: <ProjectMark project={project} /> }
        : !origin ? { label: t('Inbox'), onClick: nav.onBack } : null}
      parents={m.parents.map((p) => ({ id: p.id, title: p.title }))}
      current={task.title || t('Untitled')}
      onOpen={onOpen}
      nearestOnly={!desktop || narrow}
      back={desktop && narrow}
    />
  )

  return (
    <div ref={rootRef} className={`${PAGE_FRAME} px-page-gutter lg:flex lg:min-h-full lg:flex-col`} data-task-page={task.id} data-detail-for={task.id} data-detail-variant="page">
      <PageHeader title={crumbs} help="task-panel" barActions
        back={desktop ? undefined : { label: t('Back to the list'), onClick: nav.onBack }}
        menu={<TaskActionsMenu m={m} page readOnly={locked} onOpen={onOpen} />}
        actions={<>{stepper}{desktop && <IconButton icon="x" size="sm" label={t('Close')} shortcut="Esc" onClick={nav.onBack} data-task-close />}</>} />
      {viewer && <ReadOnlyNote />}
      {isSample(task) && !readOnly && <SampleNotice />}
      {/* From 1024 px the facts column spans the three blocks; the last row takes the height the
          facts need beyond the content, so no gap opens between the title and the notes. */}
      {/* From 1024 px the grid fills the page's height, so the facts column's divider runs to its end. */}
      <div className="grid min-w-0 gap-x-10 gap-y-6 pb-6 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr]">
        {/* The facts sit between the title and the notes in reading order, so below 1024 px the
            card shows above a long note; from 1024 px they are the sticky column beside all
            three blocks (task-panel-notes-below D3, GitHub issue 444). */}
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1 lg:pt-4" data-task-content>
          <div className="flex min-w-0 items-start gap-2">
            <TaskHead m={m} readOnly={readOnly} completeLocked={locked} projects={projects} size="page" />
          </div>
          <TaskRelations m={m} onOpen={onOpen} readOnly={viewer} parentLine={false} />
        </div>
        {/* The aside spans the column's full height, so its divider does; the facts inside it stay pinned. */}
        <aside aria-label={t('Facts')} className="min-w-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:border-s lg:border-soft lg:ps-8 max-lg:rounded-card max-lg:border max-lg:border-default md:max-lg:p-3 max-md:overflow-hidden" data-task-facts>
          <div className="lg:sticky lg:top-(--panel-header-h) lg:pt-4">
            <TaskFacts task={task} userId={userId} readOnly={readOnly} projects={projects} labelMap={labelMap}
              parent={m.parent ?? undefined} childCount={m.children.length} onOpen={onOpen} attachTo={locked ? undefined : task.id} />
          </div>
        </aside>
        {/* From 1024 px the notes follow the title as one block, as before: the grid's row gap is taken back. */}
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-2 lg:-mt-3" data-task-notes-block data-outline-room>
          <TaskNotes task={task} readOnly={locked} outline="auto" />
        </div>
        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-3" data-task-rest>
          {/* Custom field values of the task's project (custom-fields). */}
          <FieldsGroup task={task} readOnly={locked} />
          {/* Billable and the billing text, for people with Billing on (billable-tasks). */}
          <BillingSlot task={task} readOnly={locked} />
          <Subtasks task={task} items={m.children} progress={m.progress} readOnly={locked} boxed onToggle={m.toggle} onOpen={onOpen} />
          {/* When a repeating task was done (completion-history). */}
          <CompletionHistory task={task} />
          <AttachmentsRow taskId={task.id} userId={userId} role={roleOf(task.project_id, m.memberships ?? new Map())} dropTarget={root} />
          <TaskTimeline task={task} userId={userId} readOnly={readOnly} onOpen={onOpen} composerHost={footer} page />
          {/* Above the sticky tab bar (z 5), under the page header (z 10): pinned over the thread, the
              composer covers the tab bar scrolling under it instead of being cut by it (GitHub issue 1939). */}
          <div ref={setFooter} data-panel-footer className="sticky bottom-0 z-6 bg-surface pb-3 pt-2 empty:hidden" />
        </div>
      </div>
      {m.pageDialog && <Suspense fallback={null}><TaskPageDialog task={task} status={m.pageStatus ?? null} onClose={() => m.setPageDialog(false)} /></Suspense>}
    </div>
  )
}
