// The week board of the Habits screen from 640 px (OpenSpec change habits-board, design
// D1 and D2): a column per day of the last seven, a row per habit with its title and
// facts, a mark per day to tick, its streak and its menu, in the groups of the part of
// the day. Today's mark checks in as the check button does; an earlier day's mark sets
// or clears that day; every write is the one the rows and the habit's page make. A row
// moves within its part of the day from its menu, with Alt+Up/Down, or dragged with a
// mouse (habit-own-order D3).
import { useMemo, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDrag } from '../../lib/dnd'
import { editableDay, habitGoal, habitStats, isAvoidHabit, shownState, threadDays, type DayCell, type HabitOptions } from '../../lib/habits'
import { noteDatesOf } from '../../lib/habitNotes'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { weekdayLabel } from '../../lib/dates'
import { Icon, ListGroupHeader, Tooltip, type HueName, ActionMenu } from '../../ui'
import { act } from '../actionError'
import { openSetAmount } from './amountStore'
import { CheckInNote } from './CheckInNote'
import { DayMark } from './DayMark'
import { habitActionItems, habitMoveItems, habitMoveKey, checkStateOf, onCheck, openHabit, type CheckState, type HabitPlace } from './HabitRow'
import { measureText, threadDayLabel } from './habitText'
import { checkInWithUndo, pickDay } from './habitUndo'
import { GROUP_TITLE, type HabitGroup, type HabitMove } from './useHabitsModel'

/** Where a dragged row would land: before or after a row of the same part. */
type RowDrop = { id: string; zone: 'before' | 'after' } | null

/** The index in `part` a row dropped before or after `drop.id` takes once lifted out of its place. */
export function dropIndex(part: readonly string[], id: string, drop: NonNullable<RowDrop>): number {
  const from = part.indexOf(id)
  let to = part.indexOf(drop.id) + (drop.zone === 'after' ? 1 : 0)
  if (from < to) to -= 1
  return to
}

/** The board's columns: the habit, seven days, the streak, the menu. */
// Compact when the board is narrower than 44 rem (a tablet with the sidebar open), full from there (a container query).
const COLS = 'grid grid-cols-[minmax(6rem,1fr)_repeat(7,2.25rem)_2.5rem_2.75rem] @[44rem]:grid-cols-[minmax(10rem,1fr)_repeat(7,2.75rem)_3.5rem_2.75rem] items-center gap-x-1'

function Header({ days, today }: { days: readonly string[]; today: string }) {
  return (
    <div className={`${COLS} sticky top-0 z-1 bg-surface pb-1 pt-2`} aria-hidden="true" data-board-head>
      <span />
      {days.map((d) => (
        <span key={d} className={`flex flex-col items-center leading-tight ${d === today ? 'text-accent' : 'text-muted'}`} data-board-day={d}>
          <span className="text-hint">{weekdayLabel(d)}</span>
          <span className={`text-meta tabular-nums ${d === today ? 'font-semibold' : ''}`}>{Number(d.slice(8))}</span>
        </span>
      ))}
      <span className="flex justify-center text-faint"><Icon name="flame" size="sm" /></span>
      <span />
    </div>
  )
}

/** One day of one habit: a toggle where the day can change, a quiet dot where the habit does not repeat. */
function Day({ series, cell, today, check, goal, unit, note }: { series: Task; cell: DayCell; today: string; check: CheckState; goal: number; unit?: string; note: boolean }) {
  const isToday = cell.date === today
  const later = isToday && check === 'later'
  // An overdue habit's today reads due and checks in; its open earlier days read missed (overdue-habit-past-days).
  const state = shownState(cell, today)
  const name = threadDayLabel(cell.date, state, note, goal && cell.amount ? { amount: cell.amount, goal, unit } : undefined)
  const kept = cell.state === 'done' || cell.state === 'tiny'
  // Today checks in unless the habit does not repeat today; an earlier day can be set when it is over and scheduled.
  const active = isToday ? !((state === 'blank' || state === 'upcoming') && !later) : editableDay(cell, today)
  if (!active) {
    return <span role="img" aria-label={name} data-board-cell={cell.date} data-state={cell.state} className="flex justify-center"><span className="h-1.5 w-1.5 rounded-full bg-(--border-color-strong)" /></span>
  }
  const share = goal > 0 ? Math.min(1, (cell.amount ?? 0) / goal) : undefined
  const avoid = isAvoidHabit(series)
  const tap = () => {
    if (isToday) return act(onCheck(series, check, today))
    if (goal > 0) return openSetAmount(series.id, cell.date)
    if (avoid) return act(pickDay(series.id, cell.date, cell.state === 'slipped' ? 'clear' : 'slipped'))
    act(pickDay(series.id, cell.date, kept ? 'clear' : 'done'))
  }
  return (
    <button type="button" onClick={tap} aria-label={name} aria-pressed={goal > 0 ? undefined : kept} tabIndex={isToday ? 0 : -1}
      data-board-cell={cell.date} data-state={state} data-check-in={isToday ? series.id : undefined} data-kept={kept || undefined}
      className="touch-target relative flex h-9 w-9 @[44rem]:h-11 @[44rem]:w-11 items-center justify-center rounded-full hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus dark:hover:bg-raised">
      <DayMark state={later ? 'pending' : state} later={later} share={share} size="lg" />
      {note && <span aria-hidden className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" data-note-mark={cell.date} />}
    </button>
  )
}

function BoardRow({ series, rows, today, opts, hue, group, place, drop, onDrag }: {
  series: Task; rows: readonly Task[]; today: string; opts?: HabitOptions; hue: HueName
  group: HabitGroup; place?: HabitPlace; drop?: RowDrop; onDrag?: (e: ReactPointerEvent, series: Task) => void
}) {
  const title = series.title || t('Untitled')
  const days = useMemo(() => threadDays(series, rows, today, opts), [series, rows, today, opts])
  const stats = useMemo(() => habitStats(series, rows, today, opts), [series, rows, today, opts])
  const notes = useMemo(() => noteDatesOf(series, rows), [series, rows])
  const check = checkStateOf(series, rows, today, opts)
  const goal = habitGoal(series)
  const facts = [series.habit_anchor, measureText(stats, series.habit_unit)].filter(Boolean).join(' · ')
  const streak = stats?.current ?? 0
  const items = habitActionItems(series, check, today)
  const moves = habitMoveItems(series.id, place)
  // Space checks in (Shift for the tiny version) and Enter opens the habit, as on the rows (habits-home D9).
  const onKey = (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget) return
    if (habitMoveKey(e, series.id, place)) return
    if (e.key === 'Enter') { e.preventDefault(); openHabit(series.id); return }
    if (e.key !== ' ') return
    e.preventDefault()
    if (isAvoidHabit(series)) { act(onCheck(series, check, today)); return }
    if (check === 'kept' && e.shiftKey) return
    act(check === 'kept' || !e.shiftKey ? onCheck(series, check, today) : checkInWithUndo(series.id, true))
  }
  return (
    <li tabIndex={0} onKeyDown={onKey} data-hue={hue} data-habit-row={series.id} data-board-row={series.id} data-drag-id="habit-row"
      data-drop-target={onDrag ? `habit:${group}:${series.id}` : undefined} onPointerDown={onDrag ? (e) => onDrag(e, series) : undefined}
      className="group relative rounded-control focus-visible:outline-2 focus-visible:outline-focus">
      {drop?.id === series.id && <span aria-hidden="true" data-habit-drop={drop.zone} className={`pointer-events-none absolute inset-x-1 h-0.5 rounded-control bg-accent ${drop.zone === 'before' ? '-top-px' : '-bottom-px'}`} />}
      <div className={`${COLS} rounded-control py-1 hover:bg-sunken/60`}>
        <Tooltip label={title}>
        <button type="button" onClick={() => openHabit(series.id)} tabIndex={-1} className="flex min-w-0 items-center gap-3 px-2 text-start" data-habit-open>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block truncate text-body text-strong" data-habit-title>{title}</span>
            {facts && <span className={`block truncate text-meta ${stats?.backOnTrack ? 'text-hue' : 'text-muted'}`} data-habit-measure>{facts}</span>}
          </span>
        </button>
        </Tooltip>
        {days.map((c) => <Day key={c.date} series={series} cell={c} today={today} check={check} goal={goal} unit={series.habit_unit} note={notes.has(c.date)} />)}
        <span className={`flex items-center justify-center gap-0.5 text-meta tabular-nums ${streak > 0 ? 'text-hue font-semibold' : 'text-faint'}`}
          data-board-streak={streak}>
          <Icon name="flame" size="xs" />{streak}
        </span>
        <ActionMenu label={t('More ways to check in {title}', { title })} align="end" width="sm:w-56" groups={[{ items }, { items: moves }].filter((g) => g.items.length > 0)}
          trigger={<Icon name="ellipsis" size="sm" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1 text-faint opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100" />
      </div>
      <CheckInNote seriesId={series.id} title={title} className="ms-8 max-w-md pb-1" />
    </li>
  )
}

export function HabitBoard({ groups, rowsOf, hue, today, opts, move }: {
  groups: readonly { g: HabitGroup; items: readonly Task[] }[]
  rowsOf: (t: Task) => readonly Task[]
  hue: (t: Task) => HueName
  today: string
  opts?: HabitOptions
  move?: HabitMove
}) {
  const [drop, setDrop] = useState<RowDrop>(null)
  // A mouse or pen drag within the row's own part (D3); touch keeps its hold for the menu.
  const drag = (g: HabitGroup, part: readonly string[]) => (e: ReactPointerEvent, series: Task) => {
    if (!move || e.pointerType === 'touch' || (e.target as Element).closest('[data-board-cell], [aria-haspopup], input')) return
    let current: RowDrop = null
    const prefix = `habit:${g}:`
    beginDrag(e, {
      label: series.title || t('Untitled'),
      onMove: (target, _x, y) => {
        const id = target?.startsWith(prefix) ? target.slice(prefix.length) : null
        const row = id && id !== series.id ? document.querySelector(`[data-board-row="${CSS.escape(id)}"]`) : null
        const box = row?.getBoundingClientRect()
        const next: RowDrop = id && box ? { id, zone: y - box.top < box.height / 2 ? 'before' : 'after' } : null
        if (next?.id !== current?.id || next?.zone !== current?.zone) { current = next; setDrop(next) }
      },
      onDrop: () => {
        if (!current) return
        const to = dropIndex(part, series.id, current)
        if (to !== part.indexOf(series.id)) void move(part, series.id, to)
      },
      onEnd: () => { current = null; setDrop(null) },
    })
  }
  const days = useMemo(() => {
    const d = new Date(`${today}T00:00:00Z`)
    return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() - (6 - i) * 86_400_000).toISOString().slice(0, 10))
  }, [today])
  return (
    <div className="@container max-w-[60rem]" data-habit-board>
      <Header days={days} today={today} />
      {groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_TITLE[g]()} data-habit-group={g} className="mt-2">
          <ListGroupHeader title={GROUP_TITLE[g]()} />
          <ul className="space-y-0.5">
            {items.map((x, _i, all) => {
              const part = all.map((y) => y.id)
              return <BoardRow key={x.id} series={x} rows={rowsOf(x)} today={today} opts={opts} hue={hue(x)} group={g}
                place={move ? { part, move } : undefined} drop={drop} onDrag={move ? drag(g, part) : undefined} />
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
