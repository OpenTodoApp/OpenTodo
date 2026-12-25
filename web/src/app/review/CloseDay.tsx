// Close the day (OpenSpec changes close-the-day, close-the-day-v2,
// close-the-day-redesign and close-the-day-wizard): a guided ritual of three steps,
// one at a time, in the weekly review's look: its stepper above one step card with
// Back, Close the day and Next in the card's footer (wizard D1, D2). Done lists what
// was finished today, each tick able to reopen its task (D4); What moves takes every
// unfinished task on one list, each with Tomorrow, Later or Someday (CarryOver.tsx);
// Tomorrow's first thing picks the task tomorrow starts with, plus a line for the
// morning. Decisions are device state: nothing is written until "Close the day",
// which writes ONE batch with one Undo (lib/closeDay.ts `closeTheDay`). Undo in the
// card's header (and Ctrl/⌘+Z) steps back through what was done here, newest first (D3).
// The day being closed is the logical today when the screen opened and stays that
// day (v2 D1). The screen then shows Done for today (DoneForToday.tsx), whose Undo
// returns to the steps with the decisions kept.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { formatInstant } from '../../lib/dates'
import { assignedToSomeoneElse } from '../../lib/dayLists'
import { t } from '../../lib/i18n'
import { useReviewRow } from '../../lib/localData'
import {
  CLOSE_STEP_IDS, CLOSE_STEP_TITLES, closeTheDay, daySummary, decisionOf, tomorrowsTasks,
  type CarryDecision, type CarryTask, type CloseStepId, type DaySummary,
} from '../../lib/closeDay'
import { closedAtNow, dayClosed, TOMORROW_NOTE_MAX } from '../../lib/review'
import { canUndoBatch, useUndoneBatches } from '../../lib/undoHistory'
import { canEditTask } from '../../lib/sharing'
import type { Membership, Project, Task } from '../../lib/types'
import { useTodayView } from '../task-list/useTodayView'
import { completeUndoable } from '../../lib/undoActions'
import { Button, DESKTOP_HEADER_QUERY, Dialog, Icon, Input, PageBody, PageHeader, Skeleton, Tooltip, TruncatedText, useMediaQuery, type IconName } from '../../ui'
import { act } from '../actionError'
import { showBulkToast, showUndoToast } from '../bulk/toastStore'
import { undoToast } from '../bulk/UndoToast'
import { DateField } from '../datetime/DateField'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useMethodInput } from '../method/useMethodInput'
import { navigate } from '../router'
import { isActivationTarget, isTypingTarget, useShortcutScope } from '../shortcuts'
import { reopenDayAction } from '../reopenDay'
import { MovesList, type Kind } from './CarryOver'
import { DoneForToday, type DayDoneFigures } from './DoneForToday'
import { ReviewProgress } from './ReviewProgress'
import { StepCard } from './StepCard'
import { inlineKey } from '../../lib/direction'

/** Completed tasks shown before "and n more". */
const DONE_FOLD = 8

const STEP_ICONS: Record<CloseStepId, IconName> = { done: 'circle-check-big', moves: 'arrow-right', first: 'sunrise' }
/** The stepper's one phase, which has no name: the page title already says Close the day. */
const PHASE_OF = { done: 'close', moves: 'close', first: 'close' } as const
const NO_LEFT: Record<CloseStepId, number> = { done: 0, moves: 0, first: 0 }

/**
 * One step back of the wizard's Undo (close-the-day-wizard D3): the decisions and the
 * first thing as they were before a choice (device state), or a batch this screen
 * wrote (a task ticked open or done again on the Done step), undone like any other.
 */
type UndoStep = { kind: 'choice'; decisions: Map<string, CarryDecision>; first: string | null } | { kind: 'write'; id: string }

/**
 * The day being closed (close-the-day-v2 D1): the first logical today the screen
 * sees, kept until it is left, so a close finished after midnight closes the day
 * it was started on. `initialDay` fixes it (the stories).
 */
function useClosingDay(initialDay?: string) {
  const live = useMethodInput()
  const day = useRef<string | null>(initialDay ?? null)
  if (live && !day.current) day.current = live.today
  const input = useMemo(() => (live && day.current ? { ...live, today: day.current } : null), [live])
  return { live, input, day: day.current }
}

/** The close shown in Done for today: its figures, its time and the batch its Undo reverses. */
interface Closed { figures: DayDoneFigures; at: number; undoId: string | null }

const NO_PICKED: readonly Task[] = []

/** `initialStep` opens another step first, `initialDay` fixes the day (the stories). */
export function CloseDay({ initialStep = 'done', initialDay }: { initialStep?: CloseStepId; initialDay?: string } = {}) {
  const weekStart = useDateTimeFormat().resolved.weekStart
  const { live, input, day } = useClosingDay(initialDay)
  const review = useReviewRow()
  // The saved view Today also shows (today-also-shows) is part of the day.
  const picked = useTodayView(!!input, input?.tasks ?? NO_PICKED, input?.today ?? '')?.tasks
  const summary = useMemo(() => (input ? daySummary(input, review, weekStart, picked) : null), [input, review, weekStart, picked])
  const [step, setStep] = useState<CloseStepId>(initialStep)
  const [seen, setSeen] = useState<Set<CloseStepId>>(() => new Set(CLOSE_STEP_IDS.slice(0, CLOSE_STEP_IDS.indexOf(initialStep) + 1)))
  const [decisions, setDecisions] = useState<Map<string, CarryDecision>>(() => new Map())
  const [cursor, setCursor] = useState<string | null>(null)
  const [first, setFirst] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [picking, setPicking] = useState<CarryTask | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [closed, setClosed] = useState<Closed | null>(null)
  const [history, setHistory] = useState<UndoStep[]>([])
  // The Done step's rows for as long as the wizard lasts (D4): every task shown done here,
  // so a task unticked keeps its row, also after the step is left and opened again.
  const [doneShown, setDoneShown] = useState<string[]>([])
  const closing = useRef(false)
  // Opening the screen, every step change and coming back from Done for today put focus on the step's title.
  const title = useRef<HTMLHeadingElement>(null)
  const loaded = !!summary
  useEffect(() => { if (loaded && !closed) title.current?.focus({ preventScroll: false }) }, [step, loaded, closed])

  useEffect(() => {
    const add = (summary?.completed ?? []).map((x) => x.id).filter((id) => !doneShown.includes(id))
    if (add.length) setDoneShown((ids) => [...ids, ...add])
  }, [summary, doneShown])
  // A task unticked on the Done step is on What moves too, also when Today does not list it
  // (undated, or due later): it was done today, so tonight decides where it goes (D4).
  // A task assigned to someone else stays off it, as Today leaves it out (task-assignment).
  const unfinished = useMemo(() => {
    const today = summary?.unfinished ?? []
    if (!input) return today
    const listed = new Set(today.map((x) => x.task.id))
    const byId = new Map(input.tasks.map((x) => [x.id, x]))
    const memberships = input.memberships as Map<string, Membership>
    const reopened = doneShown.map((id) => byId.get(id)).filter((x): x is Task => !!x && !x.deleted_at && !x.completed_at && !listed.has(x.id) && !assignedToSomeoneElse(x, input.me))
    return [...today, ...reopened.map((task) => ({ task, editable: canEditTask(task, memberships), reopened: true }))]
  }, [summary, input, doneShown])
  // Batches this screen wrote that are undone already (from their toast, Ctrl+Z elsewhere): the
  // wizard's Undo skips them, and one redone comes back in its place (D3).
  const writeIds = history.flatMap((h) => (h.kind === 'write' ? [h.id] : []))
  const undone = useUndoneBatches(writeIds)
  const steps = history.filter((h) => h.kind === 'choice' || !undone.has(h.id))
  const rowAt = unfinished.find((x) => x.task.id === cursor) ?? unfinished[0] ?? null
  const tomorrow = useMemo(() => (input && day ? tomorrowsTasks(decisions, unfinished, day, input.tasks, input.me) : []), [input, day, decisions, unfinished])
  const chosen = first && tomorrow.some((x) => x.id === first) ? first : null
  const projects = useMemo(() => new Map((input?.projects ?? []).map((p) => [p.id, p])), [input])

  // Every choice keeps what it replaces, so Undo can put it back (D3).
  const remember = () => setHistory((h) => [...h, { kind: 'choice', decisions, first }])
  const decide = (x: CarryTask, d: CarryDecision, advance: boolean) => {
    if (!x.editable) return
    const was = decisionOf(decisions, x)
    if (JSON.stringify(was) !== JSON.stringify(d)) {
      remember()
      setDecisions((m) => new Map(m).set(x.task.id, d))
    }
    if (advance) {
      const next = unfinished[unfinished.indexOf(x) + 1]
      if (next) setCursor(next.task.id)
    }
  }
  const choose = (x: CarryTask, kind: Kind, advance = false) => {
    if (!x.editable) return
    if (kind === 'day') setPicking(x)
    else decide(x, { kind } as CarryDecision, advance)
  }
  const chooseFirst = (id: string | null) => {
    if (id === chosen) return
    remember()
    setFirst(id)
  }
  // All to tomorrow resets Today's rows to Tomorrow; a reopened row that Today does not list keeps
  // its own choice (by default it stays as it is), since "not done after all" is no reason to date it (D4).
  const allToTomorrow = () => {
    const keepIds = new Set(unfinished.filter((x) => x.reopened).map((x) => x.task.id))
    const next = new Map([...decisions].filter(([id]) => keepIds.has(id)))
    if (next.size === decisions.size) return
    remember()
    setDecisions(next)
  }
  // A tick on the Done step (D4): the task reopens, or completes again, as one ordinary write with its toast.
  const toggleDone = async (task: Task) => {
    const r = await completeUndoable(task.id, !task.completed_at)
    if (!r.entry) return
    showUndoToast(r.label, r.entry.id)
    setHistory((h) => [...h, { kind: 'write', id: r.entry!.id }])
  }
  const undo = async () => {
    const last = steps[steps.length - 1]
    if (!last) return
    setHistory((h) => h.filter((x) => x !== last))
    if (last.kind === 'choice') {
      setDecisions(last.decisions)
      setFirst(last.first)
    } else {
      // Undone elsewhere since the live query last looked: nothing to do but drop it.
      if (await canUndoBatch(last.id)) await undoToast(last.id)
    }
    // The button goes with the last step: focus stays on the step, not on the page.
    if (steps.length === 1) title.current?.focus({ preventScroll: true })
  }

  const index = CLOSE_STEP_IDS.indexOf(step)
  const prev = index > 0 ? CLOSE_STEP_IDS[index - 1] : null
  const next = index < CLOSE_STEP_IDS.length - 1 ? CLOSE_STEP_IDS[index + 1] : null
  const go = (to: CloseStepId) => {
    setSeen((s) => new Set(s).add(to))
    setStep(to)
  }

  // The one write (close-the-day-redesign D5): carry-over, first thing, stamp, note and record.
  const finish = async () => {
    if (!summary || !day || !input || closing.current) return
    closing.current = true
    try {
      const at = Date.now()
      const r = await closeTheDay({ decisions, tasks: unfinished, day, note, first: chosen, all: [...input.tasks], now: at })
      if (r.entry) showBulkToast(r.label, r.entry.id)
      const firstTask = chosen ? tomorrow.find((x) => x.id === chosen) : undefined
      setClosed({
        at, undoId: r.entry?.id ?? null,
        figures: { time: formatInstant(at, 'time'), planned: summary.planned, done: summary.done, carried: r.carried, kept: r.carried.keep, note: note.trim(), first: firstTask ? firstTask.title || t('Untitled') : undefined },
      })
    } finally {
      closing.current = false
    }
  }
  // The close undone, from Done for today, its toast or Ctrl/⌘+Z (D6): back to the steps,
  // the decisions as they were. Waits until the close has been read back first.
  const readBack = useRef(false)
  useEffect(() => {
    if (!closed) { readBack.current = false; return }
    if (review?.closed_at === closed.at) readBack.current = true
    else if (readBack.current) setClosed(null)
  }, [closed, review])
  // Undo of the close (D6): only while Reopen would be offered, and only when it put the day back;
  // when it restored nothing (the batch is gone or was changed since), the screen stays and offers Reopen.
  const undoClose = async () => {
    if (!closed?.undoId) return
    if (await canUndoBatch(closed.undoId)) await undoToast(closed.undoId)
    if (await closedAtNow() === closed.at) setClosed({ ...closed, undoId: null })
    else setClosed(null)
  }

  const onRow = (fn: (x: CarryTask) => void) => () => {
    if (step !== 'moves' || !rowAt) return false
    fn(rowAt)
  }
  const moveCursor = (by: number) => () => {
    if (step !== 'moves' || !rowAt) return false
    const to = unfinished[Math.max(0, Math.min(unfinished.length - 1, unfinished.indexOf(rowAt) + by))]
    setCursor(to.task.id)
    document.querySelector(`[data-carry-row="${CSS.escape(to.task.id)}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }
  useShortcutScope('view', {
    'review.prev-step': () => { if (!prev) return false; go(prev) },
    'review.next-step': () => { if (!next) return false; go(next) },
    'close.next': (e) => {
      if (isActivationTarget(e.target) || isTypingTarget(e.target)) return false
      if (next) go(next)
      else void act(finish())
    },
    'close.leave': () => navigate({ view: 'today' }),
    'close.down': moveCursor(1),
    'close.up': moveCursor(-1),
    'close.all-tomorrow': () => { if (step !== 'moves') return false; allToTomorrow() },
    'close.tomorrow': onRow((x) => choose(x, 'tomorrow', true)),
    'close.pick': onRow((x) => choose(x, 'day', true)),
    'close.someday': onRow((x) => choose(x, 'someday', true)),
    'close.keep': onRow((x) => choose(x, 'keep', true)),
    'close.done': onRow((x) => choose(x, 'done', true)),
    // Nothing done here yet: the ordinary undo of the device's last change runs instead.
    'close.undo': () => { if (!steps.length) return false; void act(undo()) },
  }, { view: 'review', paused: !!picking || menuOpen, enabled: !closed })

  // The header and Reopen follow the day being closed and the live day: Reopen only while that day lasts.
  const closedHere = !!day && dayClosed(review, day)
  const reopenable = !!live && dayClosed(review, live.today)
  const meta = closedHere ? t('Day closed, {time}', { time: formatInstant(review!.closed_at, 'time') }) : undefined
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const showReopen = reopenable && !!live && !closed
  const reopen = showReopen && <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => reopenDayAction(live.today)} data-reopen-day>{t('Reopen the day')}</Button>
  const bulk = step === 'moves' && unfinished.some((x) => x.editable)
  const allButton = <Button variant="ghost" size="sm" onClick={allToTomorrow} aria-keyshortcuts="Shift+T" data-close-all-tomorrow>{t('All to tomorrow')}</Button>
  const undoButton = steps.length > 0 && (
    <Tooltip label={t('Undo')} shortcut="Ctrl+Z">
      <Button variant="ghost" size="sm" icon="undo-2" className="shrink-0" onClick={() => void act(undo())} aria-keyshortcuts="Control+Z Meta+Z" data-close-undo>{t('Undo')}</Button>
    </Tooltip>
  )
  // Spoken and drawn alike (D1): a step passed is done (a check), except What moves, which is
  // decided but not yet moved (its own arrow) until the close writes.
  const progressStatus = (s: CloseStepId) => (s === step ? t('current step') : !seen.has(s) ? t('not yet') : s === 'moves' ? t('decided, not moved yet') : t('done'))
  const doneOf = useMemo(() => Object.fromEntries(CLOSE_STEP_IDS.map((s) => [s, seen.has(s)])) as Record<CloseStepId, boolean>, [seen])

  return (
    <PageBody width="list">
      {/* On a phone Reopen stands in the page, under the shell's bar and its one divider; in the header it drew a second (no-layout-jump). */}
      <PageHeader title={t('Close the day')} meta={meta} help="review/close"
        actions={desktop && reopen ? reopen : undefined}
        back={{ label: t('Today'), onClick: () => navigate({ view: 'today' }), hideFrom: 'lg' }} />
      {!desktop && reopen && <div className="pt-2">{reopen}</div>}
      {closed && live ? (
        <DoneForToday figures={closed.figures} onBack={() => navigate({ view: 'today' })}
          onUndo={closed.undoId && reopenable ? () => void act(undoClose()) : undefined}
          onReopen={!closed.undoId && reopenable ? () => { reopenDayAction(live.today); setClosed(null) } : undefined} />
      ) : !summary || !day || !input ? <Skeleton shape="row" count={4} /> : (
        <div className="pt-4">
          <ReviewProgress<CloseStepId, 'close'> steps={{ done: doneOf, left: NO_LEFT }} step={step} onStep={go} ids={CLOSE_STEP_IDS}
            phases={['close']} phaseOf={PHASE_OF} phaseTitles={{ close: '' }} stepTitles={CLOSE_STEP_TITLES}
            label={t('Close the day progress')} status={progressStatus} doneIcon={(s) => (s === 'moves' ? 'arrow-right' : 'check')} />
          <StepCard step={step} data-close-step={step} titleRef={title} titleId="close-step-title" icon={STEP_ICONS[step]} title={CLOSE_STEP_TITLES[step]}
            position={t('Step {n} of {total}', { n: index + 1, total: CLOSE_STEP_IDS.length })}
            badge={(undoButton || bulk) && <div className="flex shrink-0 items-center gap-1">{undoButton}{bulk && <span className="max-sm:hidden">{allButton}</span>}</div>} navInside
            onBack={prev ? () => go(prev) : null}
            secondary={next && <Button variant="ghost" onClick={() => void act(finish())} data-close-now>{t('Close the day')}</Button>}
            next={next ? { label: t('Next'), onClick: () => go(next) } : { label: t('Close the day'), onClick: () => void act(finish()), finish: true }}>
            {step === 'done' && <DoneStep summary={summary} projects={projects} memberships={input.memberships as Map<string, Membership>} tasks={input.tasks} ids={doneShown} onToggle={(x) => void act(toggleDone(x))} />}
            {step === 'moves' && (unfinished.length === 0
              ? <Quiet data-close-nothing>{t('Today is done: nothing to carry over.')}</Quiet>
              : <>
                  {/* Below 640 px the card's header has no room beside the title: All to tomorrow leads the list. */}
                  {bulk && <div className="-mt-1 mb-2 flex justify-end sm:hidden">{allButton}</div>}
                  <MovesList rows={unfinished} day={day} decisions={decisions} projects={projects} cursor={rowAt?.task.id ?? null}
                    onCursor={setCursor} onChoose={(x, k) => choose(x, k)} onMenu={setMenuOpen} />
                </>)}
            {step === 'first' && <FirstStep tasks={tomorrow} projects={projects} chosen={chosen} onChoose={chooseFirst} note={note} onNote={setNote} onClose={finish} />}
          </StepCard>
        </div>
      )}
      {picking && (
        <Dialog title={t('Move {title} to', { title: picking.task.title || t('Untitled') })} onClose={() => setPicking(null)}>
          <DateField label={t('Date')} autoFocus value={null} onChange={(iso) => {
            const x = picking
            setPicking(null)
            if (iso) decide(x, { kind: 'day', date: iso }, x.task.id === rowAt?.task.id)
          }} />
        </Dialog>
      )}
    </PageBody>
  )
}

function Quiet({ children, ...hooks }: { children: ReactNode; [hook: `data-${string}`]: boolean | string | undefined }) {
  return <p {...hooks} className="py-2 text-body text-muted">{children}</p>
}

/** The Done step's lead: "5 of 8 done · focus 2 of 3". Each number is its own tag, so a translation can move it and the tests can read it. */
function DoneLead({ summary }: { summary: DaySummary }) {
  if (summary.planned === 0) return null
  const figure = (key: string) => (s: ReactNode) => <strong className="font-semibold tabular-nums text-default" data-close-figure={key}>{s}</strong>
  return (
    <p className="mb-3 text-body text-muted" data-close-summary>
      {t.rich('<n-done>{done}</n-done> of <n-planned>{planned}</n-planned> done', { planned: summary.planned, done: summary.done, 'n-planned': figure('planned'), 'n-done': figure('done') })}
      {summary.focusTotal > 0 && <>
        <span aria-hidden="true"> · </span>
        {t.rich('focus <n-focus>{done} of {total}</n-focus>', { done: summary.focusDone, total: summary.focusTotal, 'n-focus': figure('focus') })}
      </>}
    </p>
  )
}

function ProjectName({ task, projects }: { task: Task; projects: ReadonlyMap<string, Project> }) {
  const p = task.project_id ? projects.get(task.project_id) : undefined
  return p ? <span className="shrink-0 truncate text-meta text-muted max-md:max-w-1/3 max-md:leading-5">{p.name}</span> : null
}

/**
 * Done (weekly-review "How the day went"): the tasks completed today in completion
 * order, under the day's figures. Each tick is a checkbox (close-the-day-wizard D4):
 * unticked, the task is open again and moves on to What moves; the row stays, so a
 * second tick completes it again. A task the user may not edit keeps a plain tick.
 */
function DoneStep({ summary, projects, memberships, tasks, ids, onToggle }: {
  summary: DaySummary
  /** Every task shown done since the wizard opened, in that order (CloseDay keeps them). */
  ids: readonly string[]
  projects: ReadonlyMap<string, Project>
  memberships: Map<string, Membership>
  tasks: readonly Task[]
  onToggle: (task: Task) => void
}) {
  const [all, setAll] = useState(false)
  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks])
  // The first render, before CloseDay has taken the day's completed tasks in, shows them as they are.
  const order = ids.length ? ids : summary.completed.map((x) => x.id)
  const rows = order.map((id) => byId.get(id)).filter((x): x is Task => !!x && !x.deleted_at)
  if (summary.planned === 0 && rows.length === 0) return <Quiet data-close-empty>{t('Nothing was planned for today and nothing was completed.')}</Quiet>
  const shown = all ? rows : rows.slice(0, DONE_FOLD)
  const more = rows.length - shown.length
  return (
    <>
      <DoneLead summary={summary} />
      {rows.length === 0 ? <Quiet data-close-none-done>{t('Nothing finished yet today.')}</Quiet> : (
        <ul className="-mx-2 sm:-mx-3" aria-label={t('Done today')} data-close-done-list>
          {shown.map((x) => {
            const done = !!x.completed_at
            const title = x.title || t('Untitled')
            const editable = canEditTask(x, memberships)
            return (
              <li key={x.id} className="flex min-w-0 items-center gap-3 rounded-control px-2 py-2 max-md:items-start sm:px-3" data-close-done-row={x.id} data-done={done || undefined}>
                <button type="button" role="checkbox" aria-checked={done} aria-label={title} disabled={!editable} onClick={() => onToggle(x)} data-close-done-toggle
                  className="touch-target -m-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus">
                  <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors duration-(--duration-ui) ${done ? 'bg-success-soft text-success' : 'border border-strong text-transparent'}`}>
                    <Icon name="check" size="sm" />
                  </span>
                </button>
                <TruncatedText as="span" wrap="phone" text={title} className={`user-text min-w-0 flex-1 text-body ${done ? 'text-default' : 'text-muted'}`} />
                <ProjectName task={x} projects={projects} />
              </li>
            )
          })}
        </ul>
      )}
      {more > 0 && (
        <button type="button" onClick={() => setAll(true)} data-close-done-more
          className="mt-1 cursor-pointer rounded-control px-2 py-1 text-meta text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-focus sm:-mx-1">
          {t('and {n} more', { n: more })}
        </button>
      )}
    </>
  )
}

/** Tomorrow's first thing (weekly-review "Tomorrow's first thing"): one of tomorrow's tasks, or none, and the line for the morning. */
function FirstStep({ tasks, projects, chosen, onChoose, note, onNote, onClose }: {
  tasks: Task[]
  projects: ReadonlyMap<string, Project>
  chosen: string | null
  onChoose: (id: string | null) => void
  note: string
  onNote: (v: string) => void
  onClose: () => Promise<void>
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const at = Math.max(0, tasks.findIndex((x) => x.id === chosen))
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const to = e.key === 'ArrowDown' || inlineKey(e) === 'ArrowRight' ? i + 1 : e.key === 'ArrowUp' || inlineKey(e) === 'ArrowLeft' ? i - 1 : null
    if (to === null || to < 0 || to >= tasks.length) return
    e.preventDefault()
    refs.current[to]?.focus()
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(onClose()) }} data-close-note>
      {tasks.length === 0 ? <Quiet data-close-first-none>{t('Nothing is due tomorrow yet.')}</Quiet> : (
        <div role="radiogroup" aria-label={CLOSE_STEP_TITLES.first} className="-mx-2 sm:-mx-3" data-close-first-list>
          {tasks.map((x, i) => {
            const on = x.id === chosen
            return (
              <button key={x.id} ref={(el) => { refs.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={i === at ? 0 : -1}
                onClick={() => onChoose(on ? null : x.id)} onKeyDown={(e) => onKeyDown(e, i)} data-close-first={x.id}
                className={`flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-control px-2 py-2.5 text-start max-md:items-start outline-none transition-colors duration-(--duration-ui) hover:bg-hover focus-visible:ring-2 focus-visible:ring-focus sm:px-3 ${on ? 'bg-accent-soft' : ''}`}>
                <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border max-md:mt-0.5 ${on ? 'border-accent bg-accent' : 'border-strong'}`}>
                  {on && <span className="h-1.5 w-1.5 rounded-full bg-on-accent" />}
                </span>
                <span className={`user-text title-phone min-w-0 flex-1 text-body ${on ? 'font-medium text-strong' : 'text-default'}`}>{x.title || t('Untitled')}</span>
                <ProjectName task={x} projects={projects} />
              </button>
            )
          })}
        </div>
      )}
      <label className="mt-8 block">
        <span className="mb-1.5 block text-meta font-medium text-muted">{t('A line for tomorrow')}</span>
        <Input value={note} maxLength={TOMORROW_NOTE_MAX} onChange={(e) => onNote(e.target.value)} placeholder={t('Start with…')} data-close-note-input />
      </label>
      {note.trim() && (
        <p className="mt-2 text-meta text-muted" data-close-note-preview>{t('Tomorrow Today starts with: “{note}”', { note: note.trim() })}</p>
      )}
    </form>
  )
}

