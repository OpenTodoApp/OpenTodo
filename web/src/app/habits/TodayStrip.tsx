// Today's habits (OpenSpec changes habits-home D3, habits-polish D1, today-habits-pills):
// while Habits is on, a quiet "Habits" link above Today's first group, then one pill per
// habit due today or earlier, in part-of-the-day order, flowing along the row and wrapping;
// a habit kept today stays, tinted, until the day ends. A pill's small mark is the Habits
// screen's day mark in the habit's hue and checks in (or takes it back); the rest of the
// pill opens the habit. The measure is the pill's tooltip and is read, not drawn (D2). No
// heading, count or fold. On the first load: no thread; the action menu and form load on
// demand. Once every habit is kept the strip moves from above the groups to the end of the
// list, under Done today (habits-kept-below, #3422).
import { useTaskFeature } from '../../lib/allWorkspaces'
import { Suspense, useMemo, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { continuedIds, habitGoal, habitRowsOf, habitStats, habitStep, habitTarget, isAvoidHabit, isGraduated, isOpenHabit, threadDays, type DayState, type HabitOptions, type HabitStats } from '../../lib/habits'
import { t } from '../../lib/i18n'
import { formatTime, localDueOf } from '../../lib/dates'
import { useViewerZone } from '../useViews'
import type { Project, Task } from '../../lib/types'
import { act } from '../actionError'
import { navigate } from '../router'
import { addStepName, habitHue, measureText } from './habitText'
import { checkInWithUndo, pickDay, uncheckWithUndo } from './habitUndo'
import { CheckInNoteSlot } from './CheckInNoteSlot'
import { DayMark } from './DayMark'
import { useHabitOptions } from './useHabitOptions'
import { amountTarget } from './amountStore'
import { useRowMenuShortcut } from '../menus/useRowMenuShortcut'
import { Tooltip } from '../../ui'
import { compareHabits, habitRank } from '../../lib/habitOrder'
import { useUserPrefsRow } from '../../lib/localData'

// The phone's one Habits row (calm-mobile) draws the same marks; it may import from this file only (phone-ui-trial D1).
export { DayMark, habitHue, useHabitOptions }

const HabitCardMenu = lazy(() => import('./HabitCardMenu'))
const AmountHost = lazy(() => import('./AmountDialog').then((m) => ({ default: m.AmountHost })))

export interface StripHabit { task: Task; kept: boolean }

/**
 * The strip's habits (D3): due today or earlier and open, or kept today, a met target habit
 * left out; in part-of-the-day order, then the person's own order within it (`rank`,
 * habit-own-order D2), then time and title. `opts` carries the person's first day of the
 * week, which decides a target habit's period (habit-rest-everywhere D2).
 */
export function stripHabits(tasks: readonly Task[], today: string, opts?: HabitOptions, rank: ReadonlyMap<string, number> = new Map()): StripHabit[] {
  const rowsOf = habitRowsOf(tasks)
  const continued = continuedIds(tasks)
  const out: StripHabit[] = []
  for (const x of tasks) {
    if (!isOpenHabit(x) || isGraduated(x) || continued.has(x.id) || !x.due) continue
    const last = threadDays(x, rowsOf(x), today, opts).at(-1)
    const kept = last?.state === 'done' || last?.state === 'tiny'
    // A target habit whose period is met rests until the next one (habit-targets D1).
    if (!kept && habitTarget(x) && last?.state === 'rest') continue
    if (kept || x.due.date <= today) out.push({ task: x, kept })
  }
  const order = compareHabits(rank)
  return out.sort((a, b) => order(a.task, b.task))
}

/** Where Today shows its habits (habits-kept-below): at the top while one is still to do, at the end of the list once all are kept. */
export type HabitsPlace = 'top' | 'end'

/** The place the habits belong in: the end once there are habits and every one is kept. */
export function habitsPlace(habits: readonly StripHabit[]): HabitsPlace {
  return habits.length > 0 && habits.every((h) => h.kept) ? 'end' : 'top'
}

export function TodayStrip({ tasks, projects, today, place = 'top' }: { tasks: readonly Task[]; projects: readonly Project[]; today: string; place?: HabitsPlace }) {
  // In All workspaces a habit of a workspace with Habits off stays out (all-workspaces D5).
  const taskOn = useTaskFeature()
  const opts = useHabitOptions()
  const stored = useUserPrefsRow()?.habits_manual_order
  const habits = useMemo(() => stripHabits(tasks, today, opts, habitRank(stored)).filter((h) => taskOn(h.task, 'habits')), [tasks, today, opts, taskOn, stored])
  const amountDialog = amountTarget.use()
  const rowsOf = useMemo(() => habitRowsOf(tasks), [tasks])
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  // Drawn by the slot its habits belong in, so all kept moves it under Done today.
  const any = habits.length > 0 && habitsPlace(habits) === place
  const cards = useMemo(() => habits.map(({ task, kept }) => ({
    task, kept,
    stats: habitStats(task, rowsOf(task), today, opts),
    state: threadDays(task, rowsOf(task), today, opts).at(-1)?.state ?? 'pending' as DayState,
    hue: habitHue(task, task.project_id ? colours.get(task.project_id) : null),
  })), [habits, rowsOf, today, opts, colours])
  if (!any) return null
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  return (
    <>
    <section aria-label={t('Habits')} className="mb-4 px-2 max-md:px-0" data-today-habits>
      <button type="button" onClick={() => navigate({ view: 'habits' })} data-strip-habits
        className={`mb-1.5 rounded-control text-meta max-md:mx-2 font-medium text-muted hover:text-default ${focus}`}>{t('Habits')}</button>
      <ul className="flex flex-wrap gap-1.5" data-strip>
        {cards.map((c) => <HabitPill key={c.task.id} {...c} today={today} />)}
      </ul>
    </section>
    {/* "How did it go?" under the strip for the habit just checked in (habit-notes D2). */}
    {habits.map(({ task }) => <CheckInNoteSlot key={task.id} seriesId={task.id} title={task.title || t('Untitled')} className="-mt-2 mb-4 max-w-md px-2" />)}
    {/* The amount field, loaded only when a check-in or menu action opens it. */}
    {amountDialog && <Suspense fallback={null}><AmountHost /></Suspense>}
    </>
  )
}

/** The pill's measure (D2): the Habits screen's, a plain habit's kept count with its span ("4 of last 7"). */
function pillMeasure(stats: HabitStats | null, unit?: string): string | null {
  if (stats && !stats.backOnTrack && !stats.period && !stats.goal && stats.keptOf > 0) return t('{kept} of last {of}', { kept: stats.kept, of: stats.keptOf })
  return measureText(stats, unit)
}

/**
 * One habit's pill (D1): the small day mark checks in, a toggle pressed while kept that
 * takes the check-in back (habits-complete D4); an amount habit's mark keeps adding and
 * fills by its share. The title's button covers the rest of the pill and opens the habit.
 */
function HabitPill({ task, kept, stats, state, hue, today }: { task: Task; kept: boolean; stats: HabitStats | null; state: DayState; hue: string; today: string }) {
  const title = task.title || t('Untitled')
  const avoid = isAvoidHabit(task)
  const amount = habitGoal(task) > 0
  const share = amount && stats?.goal ? Math.min(1, (stats.amount ?? 0) / stats.goal) : undefined
  const measure = pillMeasure(stats, task.habit_unit)
  // The habit's time before its title, as a task row shows it (#4056).
  const zone = useViewerZone()
  const time = localDueOf(task.due, zone)?.time
  const mark: DayState = avoid ? state : kept ? state : 'pending'
  const label = avoid
    ? (kept ? t('Log slip for {title}', { title }) : t('Clear slip for {title}', { title }))
    : amount ? addStepName(habitStep(task), task.habit_unit, title, task.habit_ask) : t('Check in {title}', { title })
  const [menu, setMenu] = useState<{ x: number; y: number; control: HTMLElement } | null>(null)
  const openMenu = useRowMenuShortcut({ openMenu: () => {
    const control = document.activeElement
    if (!(control instanceof HTMLElement)) return
    const rect = control.getBoundingClientRect()
    setMenu({ x: rect.left, y: rect.bottom, control })
  } })
  return (
    <li data-strip-chip={task.id} data-hue={hue} data-kept-card={kept || undefined}
      onKeyDown={openMenu}
      onContextMenu={(e) => {
        e.preventDefault()
        e.stopPropagation()
        const control = (e.target as Element).closest<HTMLElement>('button') ?? e.currentTarget.querySelector<HTMLElement>('[data-strip-open]')
        if (!control) return
        setMenu({ x: e.clientX, y: e.clientY, control })
      }}
      className={`relative flex h-8 min-w-0 max-w-full items-center gap-2 rounded-full ps-1.5 pe-3 transition-colors duration-(--duration-moment)
        ${kept ? 'ui-group-tint' : 'bg-sunken hover:bg-hover'}`}>
      <button type="button" aria-label={label}
        aria-pressed={amount ? undefined : kept} data-kept={kept || undefined} data-strip-check
        onKeyDown={(e) => {
          if (e.key !== ' ' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || kept || amount || avoid) return
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat) act(checkInWithUndo(task.id, true))
        }}
        onClick={() => act(avoid ? pickDay(task.id, today, kept ? 'slipped' : 'clear') : kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
        className="touch-target relative z-1 flex shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&>[data-ring=due]]:hover:bg-hue-soft">
        <DayMark state={mark} later={false} share={share} size="sm" />
      </button>
      {/* The pill's own target: the title's button stretches over it (the mark sits above). Its tip is the measure (D2). */}
      <Tooltip label={measure ?? ''} disabled={!measure}>
        <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-strip-open
          className={`min-w-0 truncate rounded-full text-start text-body after:absolute after:inset-0 after:rounded-full after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus ${kept ? 'text-muted' : 'text-default'}`}>
          {time && <span className="me-1.5 text-meta tabular-nums text-muted" data-strip-time>{formatTime(time)}</span>}
          {title}
          {/* Read, not drawn (D2): the Habits screen shows it in full. */}
          {measure && <span className="sr-only">, <span data-strip-measure>{measure}</span></span>}
        </button>
      </Tooltip>
      {menu && <Suspense fallback={null}><HabitCardMenu task={task} kept={kept} today={today} at={menu} onClose={() => {
        setMenu(null)
        menu.control.focus({ preventScroll: true })
      }} /></Suspense>}
    </li>
  )
}
