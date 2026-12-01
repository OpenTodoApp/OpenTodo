// Today's habits (OpenSpec changes habits-home D3, habits-polish D1, today-habits-cards):
// while Habits is on, a quiet "Habits" link above Today's first group, then one row of
// small flat cards, one per habit due today or earlier, in part-of-the-day order; a
// habit kept today stays, filled and tinted, until the day ends. A card's mark is the
// Habits screen's day mark in the habit's hue and checks in (or takes it back); the
// rest of the card opens the habit. A wide list shows the mark beside the title and
// its measure; a narrow one stacks the mark over the title. The cards share one row
// on an even grid; what does not fit folds into a "+N" card that opens Habits. No
// heading, count or fold. On the first load: no thread, no menu, no form.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { continuedIds, habitGoal, habitRowsOf, habitStats, habitTarget, isGraduated, isOpenHabit, threadDays, type DayState, type HabitStats } from '../../lib/habits'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import { act } from '../actionError'
import { navigate } from '../router'
import { habitHue, measureText } from './habitText'
import { checkInWithUndo, uncheckWithUndo } from './habitUndo'
import { CheckInNoteSlot } from './CheckInNoteSlot'
import { DayMark } from './DayMark'
import { useHabitOptions } from './useHabitOptions'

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

/** The grid (today-habits-cards D2): a card's least width in rem, wide and stacked, the gap, and the list width below which cards stack. */
const WIDE_REM = 10
const STACKED_REM = 4.5
const GAP_REM = 0.5
const STACK_BELOW_REM = 30

/** How many cards share the row at a width in px, and whether they stack (D2, D3). */
export function stripGrid(width: number, rem: number): { cols: number; stacked: boolean } {
  const stacked = width < STACK_BELOW_REM * rem
  const min = (stacked ? STACKED_REM : WIDE_REM) * rem
  return { cols: Math.max(1, Math.floor((width + GAP_REM * rem) / (min + GAP_REM * rem))), stacked }
}

export function TodayStrip({ tasks, projects, today }: { tasks: readonly Task[]; projects: readonly Project[]; today: string }) {
  const habits = useMemo(() => stripHabits(tasks, today), [tasks, today])
  const opts = useHabitOptions()
  const rowsOf = useMemo(() => habitRowsOf(tasks), [tasks])
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  const box = useRef<HTMLUListElement>(null)
  const [width, setWidth] = useState(0)
  const any = habits.length > 0
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [any])
  if (!any) return null
  const rem = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  // Before the first measure (and in tests without layout) every card is drawn, wide.
  const grid = width > 0 ? stripGrid(width, rem) : null
  const shown = !grid || habits.length <= grid.cols ? habits : habits.slice(0, grid.cols - 1)
  const more = habits.length - shown.length
  const stacked = grid?.stacked ?? false
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  return (
    <>
    <section aria-label={t('Habits')} className="mb-4 px-2 max-md:px-0" data-today-habits data-stacked={stacked || undefined}>
      <button type="button" onClick={() => navigate({ view: 'habits' })} data-strip-habits
        className={`mb-1.5 rounded-control text-meta max-md:mx-2 font-medium text-muted hover:text-default ${focus}`}>{t('Habits')}</button>
      <ul ref={box} className="grid gap-2" style={grid ? { gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` } : { gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)' }} data-strip>
        {shown.map(({ task, kept }) => (
          <HabitCard key={task.id} task={task} kept={kept} stacked={stacked} stats={habitStats(task, rowsOf(task), today, opts)}
            state={threadDays(task, rowsOf(task), today, opts).at(-1)?.state ?? 'pending'}
            hue={habitHue(task, task.project_id ? colours.get(task.project_id) : null)} />
        ))}
        {more > 0 && (
          <li data-strip-chip="more" className="flex min-w-0">
            <button type="button" onClick={() => navigate({ view: 'habits' })} aria-label={t('{n, plural, one {# more habit} other {# more habits}}', { n: more })} data-strip-more
              className={`flex min-h-12 flex-1 items-center justify-center rounded-card border max-md:rounded-phone-card border-default bg-surface text-meta text-muted tabular-nums hover:bg-hover dark:bg-raised hover:text-default ${focus}`}>+{more}</button>
          </li>
        )}
      </ul>
    </section>
    {/* "How did it go?" under the strip for the habit just checked in (habit-notes D2). */}
    {habits.map(({ task }) => <CheckInNoteSlot key={task.id} seriesId={task.id} title={task.title || t('Untitled')} className="-mt-2 mb-4 max-w-md px-2" />)}
    </>
  )
}

/**
 * One habit's card (D1): the day mark checks in, a toggle pressed while kept that takes
 * the check-in back (habits-complete D4); an amount habit's mark keeps adding and fills
 * by its share. The title's button covers the rest of the card and opens the habit.
 */
function HabitCard({ task, kept, stacked, stats, state, hue }: { task: Task; kept: boolean; stacked: boolean; stats: HabitStats | null; state: DayState; hue: string }) {
  const title = task.title || t('Untitled')
  // The step as `habitStep` reads it, without loading the amount planning on the first load.
  const step = task.habit_step && task.habit_step > 0 ? task.habit_step : 1
  const amount = habitGoal(task) > 0
  const share = amount && stats?.goal ? Math.min(1, (stats.amount ?? 0) / stats.goal) : undefined
  const measure = measureText(stats, task.habit_unit)
  const mark: DayState = kept ? state : 'pending'
  return (
    <li data-strip-chip={task.id} data-hue={hue} data-kept-card={kept || undefined}
      className={`relative flex min-w-0 rounded-card border max-md:rounded-phone-card transition-colors duration-(--duration-moment)
        ${stacked ? 'flex-col items-center gap-1.5 px-1.5 pt-2.5 pb-2' : 'items-center gap-2.5 px-2.5 py-2'}
        ${kept ? 'ui-group-tint border-transparent' : 'border-default bg-surface hover:bg-hover dark:bg-raised dark:hover:bg-hover'}`}>
      <button type="button" aria-label={amount ? t('Add {step} to {title}', { step: task.habit_unit ? `${step} ${task.habit_unit}` : step, title }) : t('Check in {title}', { title })}
        aria-pressed={amount ? undefined : kept} data-kept={kept || undefined} data-strip-check
        onClick={() => act(kept && !amount ? uncheckWithUndo(task.id) : checkInWithUndo(task.id, false))}
        className={`touch-target relative z-1 flex shrink-0 items-center justify-center rounded-full ${kept ? '[&>span]:ring-2 [&>span]:ring-surface' : ''} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&>[data-ring=due]]:hover:bg-hue-soft`}>
        <DayMark state={mark} later={false} share={share} size="lg" />
      </button>
      <div className={`flex min-w-0 flex-col ${stacked ? 'w-full items-center text-center' : 'flex-1'}`}>
        {/* The card's own target: the title's button stretches over it (the mark sits above). */}
        <button type="button" onClick={() => navigate({ view: 'habits', id: task.id })} data-strip-open
          className={`min-w-0 max-w-full rounded-card text-default after:absolute after:inset-0 after:rounded-card max-md:after:rounded-phone-card after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus
            ${stacked ? 'line-clamp-2 text-hint break-words' : 'truncate text-start text-body'}`}>{title}</button>
        {measure && <span className={stacked ? 'sr-only' : 'truncate text-hint text-muted tabular-nums'} data-strip-measure>{measure}</span>}
      </div>
    </li>
  )
}
