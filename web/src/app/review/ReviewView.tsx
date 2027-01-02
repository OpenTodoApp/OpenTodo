// The weekly review (OpenSpec changes `stats-and-review` D3, D4, D8,
// `open-loops-method` D6 and `review-guided-stepper`): seven steps in three phases
// with live data from the local rows (lib/review.ts), walked one at a time: the
// progress above, the step in one card, Back and Next below (and `[` / `]`). List
// steps use the ordinary task rows, so the list keys work inside them; the Projects
// step is the project walk, which owns its keys while it is shown. "Finish review"
// writes the synced `review` row; the menu opens the Daily check and the Monthly look.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { Button, Card, DESKTOP_HEADER_QUERY, Dialog, Icon, MenuItem, Notice, PageBody, PageHeader, Skeleton, type IconName, Kbd, useMediaQuery } from '../../ui'
import { useNotesDue } from '../notes/ResurfaceDot'
import type { ResurfaceQueueState } from '../notes/ResurfaceView'
import { useAllLabels, useAllProjects, useProjectPrefsLoaded, useReviewEvery, useReviewRow, useReviewedAt } from '../../lib/localData'
import { formatInstant } from '../../lib/dates'
import { createTask } from '../../lib/ops'
import { chooseNextAction } from '../method/chooseNext'
import type { NextChoice } from '../../lib/method/rules'
import { completeWithUndo } from '../undoable'
import { resolveLabels } from '../../lib/labels'
import { hasTimeColumn } from '../../lib/rowTime'
import { listSlotsOff } from '../../lib/rowSlots'
import { finishReview, firstUnfinished, PHASE_OF, PHASE_TITLES, reviewSteps, STEP_IDS, STEP_TITLES, SWEEP_PROMPTS, type ReviewSteps, type StepId, type WalkProject } from '../../lib/review'
import { compute, periodFor, sharedIds } from '../../lib/stats'
import type { Project, Task } from '../../lib/types'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useWithMethod } from '../help/MethodLink'
import { LabelPickerDialog } from '../LabelPicker'
import { useMethodInput } from '../method/useMethodInput'
import { setPanelTaskId } from '../panel'
import { QuickAdd, type QuickAddInput } from '../QuickAdd'
import { navigate } from '../router'
import { TaskRow } from '../TaskRow'
import { useListKeys, useListState } from '../useListKeys'
import { t } from '../../lib/i18n'
import { useShortcutHints } from '../../lib/shortcutHints'
import { act } from '../actionError'
import { ProjectWalk } from './ProjectWalk'
import { ReviewProgress } from './ReviewProgress'
import { StepCard } from './StepCard'
import { SectorReview, sectorReviewTasks } from './SectorReview'
import { useTimeSectors } from '../../lib/sectorPrefs'
import { useObjectivesOn } from '../../lib/objectivePrefs'
import { useShortcutScope } from '../shortcuts'
import { useResetOnChange } from '../../lib/useResetOnChange'

// The Objectives section (plan-objectives D4): its own chunk, loaded only while the switch is on.
const ReviewObjectives = lazy(() => import('../objectives/ReviewObjectives'))
// Habits in Look back (habit-notes D6): its own chunk; renders nothing while Habits is off.
const ReviewHabits = lazy(() => import('./ReviewHabits'))
// The Notes step (notes-resurface D7): Resurface's queue, every due note, in its own chunk.
const ResurfaceQueue = lazy(() => import('../notes/ResurfaceView').then((m) => ({ default: m.ResurfaceQueue })))
// The week in notes (week-in-notes D3): the assistant sums up the week's notes; nothing without the assistant.
const WeekInNotes = lazy(() => import('../notes/WeekInNotes').then((m) => ({ default: m.WeekInNotes })))

const LIST_STEPS: readonly StepId[] = ['clear', 'back', 'waiting', 'ahead', 'someday']

export function ReviewView({ step: routeStep }: { userId?: string; step?: string }) {
  const weekStart = useDateTimeFormat().resolved.weekStart
  const input = useMethodInput()
  const projects = useAllProjects()
  const labels = useAllLabels()
  const reviewedAt = useReviewedAt()
  const reviewEvery = useReviewEvery()
  // The walk's queue is fixed when it opens, so it waits for the stamps and intervals (project-review-cadence).
  const prefsLoaded = useProjectPrefsLoaded()
  const review = useReviewRow()
  const due = useNotesDue()
  const [notesState, setNotesState] = useState<ResurfaceQueueState | null>(null)
  const notesDue = notesState?.remaining ?? due
  const phone = !useMediaQuery(DESKTOP_HEADER_QUERY)
  const [now, setNow] = useState(() => Date.now())
  const steps = useMemo(() => {
    if (!input || !prefsLoaded) return null
    const thisWeek = compute({ tasks: input.tasks, projects: input.projects, shared: sharedIds([...input.memberships.values()]), me: input.me, today: input.today }, periodFor('this-week', input.today, weekStart), weekStart)
    return reviewSteps({ ...input, completedThisWeek: thisWeek.completed, reviewedAt, reviewEvery, now, notesDue })
  }, [input, prefsLoaded, reviewedAt, reviewEvery, now, weekStart, notesDue])

  const initial = (STEP_IDS as readonly string[]).includes(routeStep ?? '') ? (routeStep as StepId) : null
  const [step, setStep] = useState<StepId | null>(initial)
  // The screen opens on the first step that is not done (weekly-review "Review screen"),
  // and keeps following it while rows are still arriving (a first sync), until the user picks a step.
  const chosen = useRef(!!initial)
  const onNotesState = useCallback((state: ResurfaceQueueState | null) => {
    if (state?.editing) chosen.current = true
    setNotesState(state)
  }, [])
  useEffect(() => { if (steps && !chosen.current) setStep(firstUnfinished(steps.done)) }, [steps])
  // A link to another step (/review/projects) while the review is open opens that step.
  useEffect(() => {
    if (initial) { chosen.current = true; setStep(initial) }
  }, [initial])
  // Changing step (and opening the screen) puts focus on the step's title, which names it and its position.
  const title = useRef<HTMLHeadingElement>(null)
  const focusTitle = () => title.current?.focus({ preventScroll: false })
  useEffect(() => { if (step) focusTitle() }, [step])

  const list = useListState()
  const { selected, setSelected, pickerFor, setPickerFor, openId } = list
  const [addTo, setAddTo] = useState<Project | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [finished, setFinished] = useState<number | null>(null)
  useResetOnChange([step], () => setSelected(null))
  // Working in a step (a selection, an open task) counts as choosing it.
  useEffect(() => { if (selected) chosen.current = true }, [selected])
  // The walk compares stamps with "now"; refresh it when a project is marked reviewed.
  useResetOnChange([reviewedAt], () => setNow(Date.now()))

  const current = step ?? 'clear'
  const taskRows = useMemo(() => (steps ? stepTasks(steps, current) : []), [steps, current])
  // The time column (rows-v2 D2): one fact of the step's list.
  const timeColumn = useMemo(() => hasTimeColumn(taskRows), [taskRows])
  const slotsOff = useMemo(() => listSlotsOff(taskRows), [taskRows])
  // Time sectors in Look ahead (time-sectors): carried over and Next week, part of the step's key list.
  const sectorsOn = useTimeSectors()
  // Objectives in Look ahead (plan-objectives D4): above the next seven days, outside the step's counts.
  const objectivesOn = useObjectivesOn()
  const sectorRows = useMemo(() => (input ? sectorReviewTasks(input.tasks, input.today, weekStart, sectorsOn) : { carried: [], next: [] }), [input, weekStart, sectorsOn])
  const keyRows = useMemo(() => [...taskRows, ...(current === 'ahead' ? [...sectorRows.carried, ...sectorRows.next] : [])].map((tk) => ({ key: tk.id, task: tk })), [taskRows, current, sectorRows])
  useListKeys({
    ...list, rows: keyRows,
    paused: !LIST_STEPS.includes(current) || !!addTo,
    onIdleEscape: () => { setSelected(null); focusTitle() },
  })

  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const row = (item: Task) => (
    <TaskRow key={item.id} task={item} project={item.project_id ? projectMap.get(item.project_id) : undefined} labels={resolveLabels(item.labels, labelMap)}
      showProject={step !== 'clear'} selected={item.id === selected} timeColumn={timeColumn} slotsOff={slotsOff}
      onToggle={() => act(completeWithUndo(item.id, !item.completed_at))}
      onOpen={() => { setSelected(item.id); setPanelTaskId(item.id) }} />
  )
  const allDone = !!steps && STEP_IDS.every((s) => steps.done[s])
  const methodMeta = useWithMethod('review')

  const finish = async () => {
    const at = Date.now()
    await finishReview(at)
    setFinished(at)
    focusTitle()
  }
  // The address follows the step (replacing the entry), so Back from a page opened
  // in the review, such as a project in the walk, returns to the same step (#2257).
  const go = (s: StepId) => {
    chosen.current = true
    setStep(s)
    navigate({ view: 'review', step: s }, { replace: true })
  }
  const index = step ? STEP_IDS.indexOf(step) : 0
  const prev = index > 0 ? STEP_IDS[index - 1] : null
  const next = index < STEP_IDS.length - 1 ? STEP_IDS[index + 1] : null
  useShortcutScope('view', {
    'review.prev-step': () => { if (!prev) return false; go(prev) },
    'review.next-step': () => { if (!next) return false; go(next) },
  }, { view: 'review', paused: !step || !!addTo || !!pickerFor || !!notesState?.editing })

  const add = async ({ labels: typed, ...rest }: QuickAddInput) => {
    if (!addTo) return
    await createTask({ ...rest, project_id: addTo.id, labels: typed ?? [] })
    setNotice(t('Added a next action to {name}.', { name: addTo.name }))
    setAddTo(null)
  }
  // An open task of the project chosen as its next action instead (choose-next-action).
  const addToChoices = addTo ? [...(steps?.walk ?? []), ...(steps?.notDue ?? [])].find((w) => w.project.id === addTo.id)?.choices ?? [] : []
  const choose = (choice: NextChoice) => {
    if (!addTo) return
    act(chooseNextAction(choice, addTo.name))
    setAddTo(null)
  }

  return (
    <PageBody width="list" data-review-notes={step === 'notes' || undefined}>
      {/* Finish review is the last step's action, not the page's first control (header-diet). */}
      <PageHeader title={t('Weekly review')} meta={methodMeta} help="review"
        overflow={<>
          <MenuItem icon="calendar-range" label={t('Monthly look', { context: 'method' })} onSelect={() => navigate({ view: 'review', step: 'monthly' })} />
        </>} />
      {!steps || !step ? <Skeleton shape="row" count={4} /> : (
        <>
          {(allDone || finished) && <AllClear finished={finished} onFinish={finish} />}
          {notice && <div className="mb-3"><Notice tone="info">{notice}</Notice></div>}
          <ReviewProgress steps={steps} step={step} onStep={go} />
          <StepCard step={step} titleRef={title} icon={STEP_ICONS[step]} title={STEP_TITLES[step]}
            position={t('Step {n} of {total} · {phase}', { n: STEP_IDS.indexOf(step) + 1, total: STEP_IDS.length, phase: PHASE_TITLES[PHASE_OF[step]] })}
            navInside
            onBack={prev ? () => go(prev) : null}
            next={next ? { label: t('Next: {step}', { step: STEP_TITLES[next] }), onClick: () => go(next) } : { label: t('Finish review'), onClick: finish, finish: true }}>
            <StepIntro step={step} steps={steps} />
            {step === 'ahead' && objectivesOn && input && (
              <Suspense fallback={null}><ReviewObjectives today={input.today} lastReviewAt={review?.completed_at || 0} /></Suspense>
            )}
            {step === 'projects' ? (
              <ProjectWalk walk={steps.walk} notDue={steps.notDue} now={now} paused={!!addTo || !!openId} onAdd={(w: WalkProject) => setAddTo(w.project)} />
            ) : step === 'sweep' ? (
              <MindSweep projects={projects} labels={labels} />
            ) : step === 'notes' ? (
              <Suspense fallback={null}><WeekInNotes /><ResurfaceQueue phone={phone} all embedded onState={onNotesState} /></Suspense>
            ) : taskRows.length > 0 && (
              <ul className="-mx-2" data-testid={`review-${step}`}>
                {taskRows.map(row)}
              </ul>
            )}
            {step === 'back' && input && (
              <Suspense fallback={null}><ReviewHabits today={input.today} weekStart={weekStart} /></Suspense>
            )}
            {step === 'ahead' && input && (
              <SectorReview carried={sectorRows.carried} next={sectorRows.next} today={input.today} weekStart={weekStart} row={row}
                onDate={(item) => { setSelected(item.id); setPanelTaskId(item.id) }} />
            )}
          </StepCard>
        </>
      )}
      {addTo && (
        <Dialog title={t('Add a next action to {name}', { name: addTo.name })} onClose={() => setAddTo(null)}>
          <QuickAdd autoFocus hideHint placeholder={t('What is the next step?')} label={t('Next action for {name}', { name: addTo.name })}
            projects={projects.filter((p) => !p.deleted_at && !p.archived)} labels={labels} onAdd={add}
            choices={addToChoices.length ? { items: addToChoices, onPick: choose } : undefined} />
        </Dialog>
      )}
      <LabelPickerDialog taskId={pickerFor} onClose={() => setPickerFor(null)} />
    </PageBody>
  )
}

const STEP_ICONS: Record<StepId, IconName> = { clear: 'inbox', sweep: 'lightbulb', notes: 'notebook-pen', back: 'history', waiting: 'hourglass', projects: 'folder', ahead: 'calendar-days', someday: 'star' }

/** Every step done, or the review just finished: a calm moment of closure before the next week. */
/** Every step done: the card says so and, until it is recorded, holds Finish review (header-diet: not in the page header). */
function AllClear({ finished, onFinish }: { finished: number | null; onFinish: () => void }) {
  return (
    <Card className="mb-5 flex flex-col items-center gap-3 text-center sm:flex-row sm:text-start" data-review-all-clear>
      <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-success-soft text-on-success-soft">
        <Icon name="circle-check-big" size="lg" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-h3 font-semibold text-strong">{finished ? t('Review done. See you next week.') : t('All clear')}</p>
        {finished
          ? <p role="status" className="text-body text-muted" data-testid="review-finished">{t('Review finished {instant}.', { instant: formatInstant(finished, 'long') })}</p>
          : <p className="text-body text-muted">{t('Every step is done. Finish the review to record it on all your devices.')}</p>}
      </div>
      {!finished && <Button variant="primary" icon="check" onClick={onFinish} data-review-finish-all>{t('Finish review')}</Button>}
    </Card>
  )
}

/** The task rows of a list step. */
function stepTasks(steps: ReviewSteps, step: StepId): Task[] {
  switch (step) {
    case 'clear': return steps.inbox
    case 'back': return steps.overdue
    case 'waiting': return steps.waiting
    case 'ahead': return steps.ahead
    case 'someday': return steps.someday
    default: return []
  }
}

/** Mind sweep (weekly-review "Mind sweep"): trigger prompts and a quick add that captures into the Inbox and keeps focus. */
function MindSweep({ projects, labels }: { projects: Project[]; labels: ReturnType<typeof useAllLabels> }) {
  const [caught, setCaught] = useState(0)
  return (
    <div data-testid="review-sweep">
      <ul className="mb-4 flex flex-wrap gap-2" aria-label={t('Prompts')}>
        {SWEEP_PROMPTS.map((p) => <li key={p} className="rounded-chip border border-default bg-sunken px-3 py-1.5 text-meta text-default">{t(p)}</li>)}
      </ul>
      <QuickAdd hideHint placeholder={t('Whatever is on your mind…')} label={t('Catch into the Inbox')}
        projects={projects.filter((p) => !p.deleted_at && !p.archived)} labels={labels}
        onAdd={async (input) => { await createTask({ ...input, project_id: input.project_id ?? null, labels: input.labels ?? [] }); setCaught((n) => n + 1) }} />
      {caught > 0 && <p role="status" className="mt-2 text-meta text-muted">{t('{n, plural, one {# caught into the Inbox.} other {# caught into the Inbox.}}', { n: caught })}</p>}
    </div>
  )
}

function StepIntro({ step, steps }: { step: StepId; steps: ReviewSteps }) {
  const hints = useShortcutHints()
  switch (step) {
    case 'clear':
      return (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-body text-muted">{steps.inbox.length ? t('{count} to process: move, schedule, complete or trash each Inbox task.', { count: steps.inbox.length }) : t('The Inbox is empty.')}</p>
          {steps.inbox.length > 0 && <Button size="sm" onClick={() => navigate({ view: 'triage' })}>{t('Process the Inbox')}</Button>}
        </div>
      )
    case 'sweep':
      return <p className="mb-3 text-body text-muted">{t('What else is on your mind? Read each prompt and catch whatever comes up. Process it in the Inbox step afterwards.')}</p>
    case 'notes':
      return <p className="mb-3 text-body text-muted">{steps.left.notes ? t('{count, plural, one {# older note to look at again.} other {# older notes to look at again.}}', { count: steps.left.notes }) : t('No notes waiting.')}</p>
    case 'back':
      return (
        <p className="mb-3 text-body text-muted">
          {t('{n, plural, one {You completed # task this week.} other {You completed # tasks this week.}}', { n: steps.completedThisWeek })}{' '}
          {steps.overdue.length ? t('{n} from earlier: complete them with c, or open one to give it a new date.', { n: steps.overdue.length }) : t('Nothing is open from earlier.')}{' '}
          <button type="button" className="text-accent underline" onClick={() => navigate({ view: 'stats' })}>{t('See statistics')}</button>
        </p>
      )
    case 'waiting':
      return <p className="mb-3 text-body text-muted">{steps.waiting.length ? t('Assigned to someone else or blocked by another task. Open one to follow up in its comments.') : t('Nothing is waiting.')}</p>
    case 'projects':
      // The keys only with "Show shortcut hints" on, as keycaps (issue 1935); the walk's
      // buttons and its Review every… menu name them too.
      // No space after full-width punctuation (Chinese).
      const question = t('One project at a time: is it still alive, and is its next step clear?')
      return (
        <p className="mb-3 text-body text-muted" data-step-intro>
          {question}
          {hints && <span data-kbd-hint>{/[。？！]$/.test(question) ? '' : ' '}{t.rich('{r} marks it reviewed, {q} adds a next action, {e} sets how often it comes up.', { r: <Kbd hint k="r" />, q: <Kbd hint k="q" />, e: <Kbd hint k="e" /> })}</span>}
        </p>
      )
    case 'someday':
      return <p className="mb-3 text-body text-muted">{steps.someday.length ? t('Anything you now want to do? n brings a task back from Someday, c completes it, Delete trashes it.') : t('Nothing is parked in Someday.')}</p>
    default:
      return <p className="mb-3 text-body text-muted">{steps.ahead.length ? t('Due today and in the next six days. Set priorities with 1 to 4.') : t('Nothing is due in the next seven days.')}</p>
  }
}
