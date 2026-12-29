// The task page on a phone (OpenSpec change phone-ui-trial, "Phone task page"): the
// container. It runs on the hooks the desktop page runs on (`useTaskDetail`,
// `useTaskFacts`) and hands their result to the drawing (`PhoneTaskView`). The
// editors are the present ones, which open as bottom sheets on a phone; only the
// date has a sheet of its own. Nothing here writes: every edit goes through the
// editor or the hook that the desktop page uses.
import { useCallback, useEffect, useRef, useState, Suspense } from 'react'
import { t } from '../../lib/i18n'
import { isSample } from '../../lib/sampleTasks'
import { roleOf } from '../../lib/sharing'
import { useTaskBarArrows } from '../../lib/taskBarArrows'
import type { Task } from '../../lib/types'
import { Icon, IconButton, setPageBar } from '../../ui'
import { LabelChip } from '../../app/LabelPicker'
import { LocationPreview } from '../../app/locations/LocationPreview'
import { SampleNotice } from '../../app/SampleNotice'
import { useShortcutScope } from '../../app/shortcuts'
import { TitleField } from '../../app/TitleField'
import { AddFactMenu } from '../../app/task-detail/AddFactMenu'
import { AttachmentsRow } from '../../app/task-detail/AttachmentsRow'
import { TaskTimeline } from '../../app/task-detail/TaskTimeline'
import { PartEditor, type PropertiesProps } from '../../app/task-detail/Facets'
import { FieldsGroup } from '../../app/task-detail/FieldsGroup'
import { useFollowing, useOccurrenceView } from '../../app/task-detail/occurrenceView'
import { RotationLine } from '../../app/task-detail/RotationLine'
import { EventLine } from '../../app/task-detail/EventLine'
import { TimeBlocksLine } from '../../app/task-detail/TimeBlocksLine'
import { WithLine } from '../../app/task-detail/WithLine'
import { Subtasks } from '../../app/task-detail/Subtasks'
import { TaskActionsMenu } from '../../app/task-detail/TaskActionsMenu'
import { ReadOnlyNote, TaskRelations } from '../../app/task-detail/TaskHead'
import { TaskNotes } from '../../app/task-detail/TaskNotes'
import { lazy } from '../../lib/lazy'
import type { TaskPageViewProps } from '../../app/task-detail/taskPageProps'
import { type TaskDetailModel, useTaskDetail } from '../../app/task-detail/useTaskDetail'
import { type Fact, useTaskFacts } from '../../app/task-detail/useTaskFacts'
import { useOwnBar } from '../chrome'
import { leaveScreen } from '../transition'
import { FACT_ROW, type FactModel } from '../components/FactRow'
import { PhoneTaskView } from './PhoneTaskView'
import { TaskDateSheet } from './TaskDateSheet'

// Publishing a task page is rare: its dialog is not on the first load.
const TaskPageDialog = lazy(() => import('../../app/task-detail/TaskPageDialog').then((m) => ({ default: m.TaskPageDialog })))

export function PhoneTaskPage({ taskId, userId, readOnly: viewer, projects, labelMap, nav, onOpen }: TaskPageViewProps) {
  const root = useRef<HTMLDivElement>(null)
  const m = useTaskDetail({ taskId, readOnly: viewer, projects, labelMap, onClose: nav.onBack, onOpen, scope: root })
  // On This occurrence a series' values show without editing them (series-exceptions D5).
  const occurrence = useOccurrenceView(m.task)
  const readOnly = viewer || !!occurrence
  // Under This and following only the series' own fields are edited (series-split D6).
  const following = useFollowing(m.task)
  const locked = readOnly || !!following
  useOwnBar()
  // The edge swipe and the system's Back read the way back from the page bar (app-shell "Edge swipe goes back").
  const onBack = nav.onBack
  const back = useCallback(() => leaveScreen(onBack), [onBack])
  useEffect(() => {
    setPageBar({ title: '', back: { label: t('Back to the list'), onClick: back } })
    return () => setPageBar(null)
  }, [back])
  // A hardware keyboard keeps the task page's keys (keyboard-shortcuts): j and k step, Esc returns.
  useShortcutScope('view', {
    'task.next': () => (nav.hasNext ? nav.onStep(1) : false),
    'task.prev': () => (nav.hasPrev ? nav.onStep(-1) : false),
    'task.escape': (e) => {
      if ((e.target as HTMLElement | null)?.closest('[data-overlay], [data-overlay-root]')) return false
      back()
    },
    'task.parent': () => {
      if (!m.parent || m.parent.deleted_at) return false
      onOpen(m.parent.id)
    },
  }, { view: 'task' })

  const { task } = m
  if (!task) return null
  return (
    <div ref={root} className="min-h-full" data-task-page={task.id} data-detail-for={task.id} data-detail-variant="phone">
      <Body m={m} task={task} viewer={viewer} readOnly={readOnly} locked={locked} root={root}
        facts={{ task, userId, readOnly, projects, labelMap, parent: m.parent ?? undefined, childCount: m.children.length, onOpen }}
        nav={nav} onBack={back} onOpen={onOpen} userId={userId} />
    </div>
  )
}

/** A fact as the phone draws it; while its sheet opens from Add, `value` is the fact's quiet action ("Set a deadline"). */
/** The facts a phone task page always lists, set or not (calm-mobile D3): the day, the reminder, where it lives. */
const ALWAYS = new Set(['due', 'reminders', 'project'])

const shown = (f: Fact, fixed: boolean): FactModel => ({
  id: f.id, label: f.label, icon: f.icon, fixed,
  value: f.value ?? f.empty,
  tone: f.value === null ? 'text-faint' : f.tone,
})

function Body({ m, task, viewer, readOnly, locked, root, facts: props, nav, onBack, onOpen, userId }: {
  m: TaskDetailModel; task: Task; viewer: boolean; readOnly: boolean; locked: boolean
  root: React.RefObject<HTMLDivElement | null>
  facts: PropertiesProps
  nav: TaskPageViewProps['nav']; onBack: () => void; onOpen: (id: string) => void; userId?: string
}) {
  const f = useTaskFacts(props)
  const [dating, setDating] = useState(false)
  const [arrows, setArrows] = useTaskBarArrows()
  // The pinned end of the page: the comment composer renders here while Comments is shown.
  const [footer, setFooter] = useState<HTMLDivElement | null>(null)

  const fixed = (x: Fact) => readOnly || (x.id === 'origin' && !!f.parts.get('origin')?.fixed)
  // What the task has, as rows (task-facts-set-only); a fact picked from Add is a row while its sheet is open.
  // Do, Reminder and Project are always rows on a phone (calm-mobile D3); the rest only once set, from Add details.
  // With the person's layout (task-fields D4) its Always fields replace these, in one card in their order.
  const always = (x: Fact) => !readOnly && !f.ordered && ALWAYS.has(x.id)
  const labels = f.m.labels
  const labelFact: FactModel = { id: 'labels', label: t('Labels'), icon: 'tag', fixed: readOnly, tone: labels.length ? undefined : 'text-faint',
    value: labels.length ? <span className="flex min-w-0 flex-wrap justify-end gap-1">{labels.map((l) => <LabelChip key={l.id} label={l} />)}</span> : t('Add labels') }
  let schedule: FactModel[] = []
  const details: FactModel[] = []
  if (f.ordered) {
    const rows = f.ordered.map((x) => (x === 'labels' ? labelFact : shown(x, fixed(x))))
    if (dating && !rows.some((x) => x.id === 'due')) rows.unshift(shown(f.schedule.find((x) => x.id === 'due')!, false))
    details.push(...rows)
  } else {
    schedule = f.schedule.filter((x) => f.shows(x) || always(x) || (x.id === 'due' && dating)).map((x) => shown(x, fixed(x)))
    // The desktop column's order: details, labels, then where the task is.
    details.push(...f.details.filter(f.shows).map((x) => shown(x, fixed(x))))
    if (f.labelsShown) details.push(labelFact)
    details.push(...f.where.filter((x) => f.shows(x) || always(x)).map((x) => shown(x, fixed(x))))
  }
  const offers = f.offers.map((g) => ({ ...g, offers: g.offers.filter((o) => f.ordered || !ALWAYS.has(o.id)) }))

  const openFact = (id: string) => {
    if (id === 'due' && !readOnly) { setDating(true); return }
    f.pe.activate(id)
  }
  const position = nav.position ? t('{n} of {total}', { n: nav.position.index + 1, total: nav.position.total }) : ''

  return (
    <>
      <PhoneTaskView
        title={(
          <TitleField multiline title={task.title} value={m.title} onChange={m.setTitle} onCommit={m.commitTitle}
            projects={props.projects} labels={m.labelList} readOnly={readOnly} fieldRef={m.titleField}
            className="block w-full resize-none overflow-hidden rounded-control bg-transparent text-h1 font-semibold text-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/30"
            ariaLabel={t('Title')} placeholder={t('Untitled')} dataAttrs={{ 'data-task-title': true }} />
        )}
        done={!!task.completed_at} wontDo={!!task.completed_at && !!task.skipped} priority={(task.priority >= 1 && task.priority <= 4 ? task.priority : 4) as 1 | 2 | 3 | 4} readOnly={locked}
        backLabel={nav.backLabel}
        schedule={schedule} details={details} openFact={dating ? 'due' : f.pe.open} factAnchor={f.pe.partRef} factsRef={f.m.section}
        add={!locked && (
          <AddFactMenu groups={offers} attachTo={task.id} customise label={t('Add details')} onPick={(id) => (id === 'due' ? setDating(true) : f.add(id))}
            trigger={<><Icon name="plus" size="md" className="text-muted" /><span>{t('Add details')}</span></>}
            triggerClassName={`${FACT_ROW} text-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus`} />
        )}
        notice={<>{viewer && <ReadOnlyNote />}{isSample(task) && !readOnly && <SampleNotice />}</>}
        relations={<TaskRelations m={m} onOpen={onOpen} readOnly={viewer} parentLine={false} />}
        notes={(
          <div className="space-y-2" data-task-notes-block>
            <TaskNotes task={task} readOnly={locked} outline="auto" />
          </div>
        )}
        extra={<><EventLine task={task} readOnly={readOnly} className="px-1" /><RotationLine as="div" className="px-1" task={task} userId={userId} /><TimeBlocksLine task={task} readOnly={readOnly} className="px-1" /><WithLine task={task} readOnly={locked} className="px-1" /><LocationPreview shown={f.shownLocation} /></>}
        rest={(
          <div className="min-w-0 space-y-4" data-task-rest>
            <FieldsGroup task={task} readOnly={locked} />
            <Subtasks task={task} items={m.children} progress={m.progress} readOnly={locked} boxed onToggle={m.toggle} onOpen={onOpen} />
            <AttachmentsRow taskId={task.id} userId={userId} role={roleOf(task.project_id, m.memberships ?? new Map())} dropTarget={root} />
            <TaskTimeline task={task} userId={userId} readOnly={readOnly} onOpen={onOpen} composerHost={footer} page />
            {/* Above the conversation's sticky tab bar (z 5), which would otherwise paint over the open composer. */}
            <div ref={setFooter} data-panel-footer className="sticky bottom-0 z-[6] bg-canvas pb-3 pt-2 empty:hidden" />
          </div>
        )}
        menu={<TaskActionsMenu m={m} page readOnly={locked} onOpen={onOpen}
          step={position ? { position, hasPrev: nav.hasPrev, hasNext: nav.hasNext, onStep: nav.onStep, arrows, onArrows: setArrows } : undefined} />}
        steps={position && arrows ? <>
          <IconButton icon="arrow-up" size="sm" label={t('Previous task')} disabled={!nav.hasPrev} onClick={() => nav.onStep(-1)} className="touch-target" data-task-prev />
          <IconButton icon="arrow-down" size="sm" label={t('Next task')} disabled={!nav.hasNext} onClick={() => nav.onStep(1)} className="touch-target" data-task-next />
        </> : undefined}
        onBack={onBack} onToggle={() => m.toggle(task)} onFact={openFact} />
      {!readOnly && f.pe.open && (
        <PartEditor id={f.pe.open} props={props} m={f.m} anchor={f.pe.anchor} segment={f.pe.segment} onSegment={f.pe.setSegment} onClose={f.pe.close} />
      )}
      {dating && <TaskDateSheet task={task} onClose={() => setDating(false)} />}
      {m.pageDialog && <Suspense fallback={null}><TaskPageDialog task={task} status={m.pageStatus ?? null} onClose={() => m.setPageDialog(false)} /></Suspense>}
    </>
  )
}
