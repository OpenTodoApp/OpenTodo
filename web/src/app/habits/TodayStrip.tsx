// Today's habits (OpenSpec changes habits-home D3, habits-polish D1, today-habits-cards):
// while Habits is on, a quiet "Habits" link above Today's first group, then one row of
// small flat cards, one per habit due today or earlier, in part-of-the-day order; a
// habit kept today stays, filled and tinted, until the day ends. A card's mark is the
// Habits screen's day mark in the habit's hue and checks in (or takes it back); the
// rest of the card opens the habit. A wide list shows the mark beside the title and
// its measure, each card as wide as it needs up to 16 rem, flowing onto more rows
// (#2682); a narrow one stacks the mark over the title on one row of an even grid,
// what does not fit folded into a "+N" link that opens Habits, N the folded habits
// still to do (today-habits-left), none once they are all kept. No heading, count or
// fold. On the first load: no thread; the action menu and form load on demand. Once every habit is kept the strip
// moves from above the groups to the end of the list, under Done today (habits-kept-below, #3422).
import { useTaskFeature } from '../../lib/allWorkspaces'
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { continuedIds, habitGoal, habitRowsOf, habitStats, habitStep, habitTarget, isGraduated, isOpenHabit, threadDays, type DayState, type HabitStats } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import { act } from '../actionError'
import { navigate } from '../router'
import { addStepName, habitHue, measureText } from './habitText'
import { checkInWithUndo, uncheckWithUndo } from './habitUndo'
import { CheckInNoteSlot } from './CheckInNoteSlot'
import { DayMark } from './DayMark'
import { useHabitOptions } from './useHabitOptions'
import { amountTarget } from './amountStore'
import { useRowMenuShortcut } from '../menus/useRowMenuShortcut'

// The phone's one Habits row (calm-mobile) draws the same marks; it may import from this file only (phone-ui-trial D1).
export { DayMark, habitHue, useHabitOptions }

const HabitCardMenu = lazy(() => import('./HabitCardMenu'))
const AmountHost = lazy(() => import('./AmountDialog').then((m) => ({ default: m.AmountHost })))

const PART_ORDER = (x: Task) => (x.day_part === 'morning' ? 0 : x.day_part === 'afternoon' ? 1 : x.evening ? 2 : 3)

export interface StripHabit { task: Task; kept: boolean }

/** The strip's habits (D3): due today or earlier and open, or kept today, a met target habit left out; in part-of-the-day order, then time and title. */
export function stripHabits(tasks: readonly Task[], today: string): StripHabit[] {
  const rowsOf = habitRowsOf(tasks)
  const continued = continuedIds(tasks)
  const out: StripHabit[] = []
  for (const x of tasks) {
    if (!isOpenHabit(x) || isGraduated(x) || continued.has(x.id) || !x.due) continue
    const last = threadDays(x, rowsOf(x), today).at(-1)
    const kept = last?.state === 'done' || last?.state === 'tiny'
    // A target habit whose period is met rests until the next one (habit-targets D1).
    if (!kept && habitTarget(x) && last?.state === 'rest') continue
    if (kept || x.due.date <= today) out.push({ task: x, kept })
  }
  return out.sort((a, b) => PART_ORDER(a.task) - PART_ORDER(b.task) || (a.task.due?.time ?? '99').localeCompare(b.task.due?.time ?? '99') || a.task.title.localeCompare(b.task.title))
}

/** Where Today shows its habits (habits-kept-below): at the top while one is still to do, at the end of the list once all are kept. */
export type HabitsPlace = 'top' | 'end'

/** The place the habits belong in: the end once there are habits and every one is kept. */
export function habitsPlace(habits: readonly StripHabit[]): HabitsPlace {
  return habits.length > 0 && habits.every((h) => h.kept) ? 'end' : 'top'
}

/** The stacked grid (today-habits-cards D2, D3): a card's least width in rem, the gap, the "+N" cell's width, and the list width below which cards stack. */
const STACKED_REM = 4.5
const GAP_REM = 0.5
const MORE_REM = 2.75
const STACK_BELOW_REM = 30

/**
 * The row at a list width in px (D3): whether the cards stack, and if so how many
 * columns they share and how many habits show. When they don't all fit, the shown ones
 * leave room for a narrow "+N" cell at the end, and at least one habit always shows.
 * Wide cards fit their content and wrap onto more rows, so every habit shows (#2682).
 */
export function stripGrid(width: number, rem: number, count: number): { cols: number; shown: number; stacked: boolean } {
  const stacked = width < STACK_BELOW_REM * rem
  if (!stacked) return { cols: 0, shown: count, stacked }
  const step = (STACKED_REM + GAP_REM) * rem
  const cols = Math.max(1, Math.floor((width + GAP_REM * rem) / step))
  if (count <= cols) return { cols, shown: count, stacked }
  const shown = Math.max(1, Math.floor((width - MORE_REM * rem) / step))
  return { cols: shown, shown, stacked }
}

/** The root font size in px, which sets the rem of the grid (larger text, fewer cards). */
function remPx(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
}

export function TodayStrip({ tasks, projects, today, place = 'top' }: { tasks: readonly Task[]; projects: readonly Project[]; today: string; place?: HabitsPlace }) {
  // In All workspaces a habit of a workspace with Habits off stays out (all-workspaces D5).
  const taskOn = useTaskFeature()
  const habits = useMemo(() => stripHabits(tasks, today).filter((h) => taskOn(h.task, 'habits')), [tasks, today, taskOn])
  const opts = useHabitOptions()
  const amountDialog = amountTarget.use()
  const rowsOf = useMemo(() => habitRowsOf(tasks), [tasks])
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  const box = useRef<HTMLUListElement>(null)
  const [size, setSize] = useState<{ width: number; rem: number }>({ width: 0, rem: 16 })
  // Drawn by the slot its habits belong in, so all kept moves it under Done today.
  const any = habits.length > 0 && habitsPlace(habits) === place
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setSize((was) => {
      const next = { width: el.clientWidth, rem: remPx() }
      return next.width === was.width && next.rem === was.rem ? was : next
    })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Each measure also reads the root font size, so a change of text size applies with the next resize.
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [any])
  const cards = useMemo(() => habits.map(({ task, kept }) => ({
    task, kept,
    stats: habitStats(task, rowsOf(task), today, opts),
    state: threadDays(task, rowsOf(task), today, opts).at(-1)?.state ?? 'pending' as DayState,
    hue: habitHue(task, task.project_id ? colours.get(task.project_id) : null),
  })), [habits, rowsOf, today, opts, colours])
  if (!any) return null
  // Before the first measure (and in tests without layout) every card is drawn, wide.
  const grid = size.width > 0 ? stripGrid(size.width, size.rem, cards.length) : null
  const shown = grid ? cards.slice(0, grid.shown) : cards
  // "+N" counts the folded habits still to do; once they are all kept it goes (today-habits-left).
  const more = cards.slice(shown.length).filter((c) => !c.kept).length
  const stacked = grid?.stacked ?? false
  // Titles line up: while any shown card has a measure, every wide card's text is at least
  // a title and a measure tall, so a title on two lines fills that space instead of adding a row.
  const measured = !stacked && shown.some((c) => cardMeasure(c.stats, c.task.habit_unit))
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  return (
    <>
    <section aria-label={t('Habits')} className="mb-4 px-2 max-md:px-0" data-today-habits data-stacked={stacked || undefined}>
      <button type="button" onClick={() => navigate({ view: 'habits' })} data-strip-habits
        className={`mb-1.5 rounded-control text-meta max-md:mx-2 font-medium text-muted hover:text-default ${focus}`}>{t('Habits')}</button>
      <ul ref={box} className={stacked ? 'grid gap-2' : 'flex flex-wrap gap-2'}
        style={grid && stacked ? { gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))${more > 0 ? ' auto' : ''}` } : undefined} data-strip>
        {shown.map((c) => <HabitCard key={c.task.id} {...c} stacked={stacked} measured={measured} today={today} />)}
        {more > 0 && (
          <li data-strip-chip="more" className="flex">
            {/* A narrow cell, not a card: it reads as "and more", never as an empty habit. */}
            <button type="button" onClick={() => navigate({ view: 'habits' })} aria-label={t('{n, plural, one {# more habit} other {# more habits}}', { n: more })} data-strip-more
              className={`touch-target flex min-w-9 items-center justify-center rounded-control px-1.5 text-meta text-muted tabular-nums hover:bg-hover hover:text-default ${focus}`}>+{more}</button>
          </li>
        )}
      </ul>
    </section>
    {/* "How did it go?" under the strip for the habit just checked in (habit-notes D2). */}
    {habits.map(({ task }) => <CheckInNoteSlot key={task.id} seriesId={task.id} title={task.title || t('Untitled')} className="-mt-2 mb-4 max-w-md px-2" />)}
    {/* The amount field, loaded only when a check-in or menu action opens it. */}
    {amountDialog && <Suspense fallback={null}><AmountHost /></Suspense>}
    </>
  )
}

/** The card's measure (D1): the Habits screen's, a plain habit's kept count with its span ("4 of last 7"). */
function cardMeasure(stats: HabitStats | null, unit?: string): string | null {
  if (stats && !stats.backOnTrack && !stats.period && !stats.goal && stats.keptOf > 0) return t('{kept} of last {of}', { kept: stats.kept, of: stats.keptOf })
  return measureText(stats, unit)
}

/**
 * One habit's card (D1): the day mark checks in, a toggle pressed while kept that takes
 * the check-in back (habits-complete D4); an amount habit's mark keeps adding and fills
 * by its share. The title's button covers the rest of the card and opens the habit.
 */
function HabitCard({ task, kept, stacked, measured, stats, state, hue, today }: { task: Task; kept: boolean; stacked: boolean; measured: boolean; stats: HabitStats | null; state: DayState; hue: string; today: string }) {
  const title = task.title || t('Untitled')
  const amount = habitGoal(task) > 0
  const share = amount && stats?.goal ? Math.min(1, (stats.amount ?? 0) / stats.goal) : undefined
  const measure = cardMeasure(stats, task.habit_unit)
  const mark: DayState = kept ? state : 'pending'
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
      className={`relative flex min-w-0 rounded-card border max-md:rounded-phone-card transition-colors duration-(--duration-moment)
        ${stacked ? 'flex-col items-center gap-1.5 px-1.5 pt-2.5 pb-2' : 'max-w-[min(16rem,100%)] items-center gap-2 px-2 py-2'}
        ${kept ? 'ui-group-tint border-transparent' : 'border-default bg-surface hover:bg-hover dark:bg-raised dark:hover:bg-hover'}`}>
      <button type="button" aria-label={amount ? addStepName(habitStep(task), task.habit_unit, title, task.habit_ask) : t('Check in {title}', { title })}
        aria-pressed={amount ? undefined : kept} data-kept={kept || undefined} data-strip-check
        onKeyDown={(e) => {
          if (e.key !== ' ' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || kept || amount) return
          e.preventDefault()
          e.stopPropagation()
          if (!e.repeat) act(checkInWithUndo(task.id, true))
        }}
        onClick={() => act(kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
        className={`touch-target relative z-1 flex shrink-0 items-center justify-center rounded-full ${kept ? '[&>span]:ring-2 [&>span]:ring-surface' : ''} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&>[data-ring=due]]:hover:bg-hue-soft`}>
        <DayMark state={mark} later={false} share={share} size="lg" />
      </button>
      <div className={`flex min-w-0 flex-col ${stacked ? 'w-full items-center text-center' : `flex-1 ${measured ? 'min-h-9' : ''}`}`}>
        {/* The card's own target: the title's button stretches over it (the mark sits above). */}
        <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-strip-open
          className={`min-w-0 max-w-full rounded-card text-default after:absolute after:inset-0 after:rounded-card max-md:after:rounded-phone-card after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus
            ${stacked ? 'text-hint' : 'text-start text-body'}`}>
          {/* A button does not clamp its own lines: a span inside it does, two lines ending in an ellipsis (state-fixes). */}
          <span className="line-clamp-2 break-words">{title}</span>
        </button>
        {/* The measure is never cut (#2682): the card is at least as wide as it. */}
        {measure && <span className={stacked ? 'sr-only' : 'whitespace-nowrap text-hint text-muted tabular-nums'} data-strip-measure>{measure}</span>}
      </div>
      {menu && <Suspense fallback={null}><HabitCardMenu task={task} kept={kept} today={today} at={menu} onClose={() => {
        setMenu(null)
        menu.control.focus({ preventScroll: true })
      }} /></Suspense>}
    </li>
  )
}
