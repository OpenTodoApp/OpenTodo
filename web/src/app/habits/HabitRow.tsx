// One habit on the Habits screen (OpenSpec changes habits-home D9, habits-polish D2):
// its colour, title (one line, cut, the full title in the tooltip and the name),
// anchor, the thread of the last seven days, its measure and the check button for
// the current occurrence, on every row: a habit due later checks in early. Space on
// the focused row checks in and Shift+Space logs the tiny version; a long press on the
// button logs it too, and the button's menu offers both. The title opens the habit page.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { habitGoal, habitStep, habitTarget, isAvoidHabit, threadDays, type HabitOptions, type HabitStats } from '../../lib/habits'
import { targetThread } from '../../lib/habitTargets'
import { noteDatesOf } from '../../lib/habitNotes'
import { t } from '../../lib/i18n'
import { keysOf } from '../../lib/shortcuts'
import type { Task } from '../../lib/types'
import { Icon, Tooltip, type HueName, ActionMenu, type ActionItem } from '../../ui'
import { formatDate, logicalToday } from '../../lib/dates'
import { act } from '../actionError'
import { checkInWithUndo, notTodayWithUndo, pickDay, skipWithUndo, stepAmount, uncheckWithUndo } from './habitUndo'
import { navigate } from '../router'
import { addStepName, measureText } from './habitText'
import { Thread } from './Thread'
import { TargetBar } from './TargetBar'
import { openSetAmount } from './amountStore'
import { CheckInNote } from './CheckInNote'
import { openDayNote } from './dayNoteStore'
import { openHabitForm } from './habitFormStore'
import { moveItems } from '../menus/objectMenu'
import type { HabitMove } from './useHabitsModel'

/** Where the current occurrence stands today: kept today, due (today or earlier), or later. */
export type CheckState = 'kept' | 'due' | 'later'

export function checkStateOf(series: Task, rows: readonly Task[], today: string, opts?: HabitOptions): CheckState {
  const day = threadDays(series, rows, today, opts).at(-1)
  if (day && (day.state === 'done' || day.state === 'tiny')) return 'kept'
  // A habit without a due date (made before habits-polish) checks in today, as completing it does;
  // an amount habit's button always adds to today (habit-targets D2).
  return !series.due || series.due.date <= today || habitGoal(series) > 0 || habitTarget(series) ? 'due' : 'later'
}

const LONG_PRESS_MS = 500

/** Opens a habit's own page (habits-polish D3). */
export function openHabit(id: string): void {
  navigate({ view: 'habits', id })
}

/**
 * The other ways to check in (habits-home D5, habit-targets D2, habits-complete D5): an
 * amount habit's Add, Subtract and Set amount; any other habit's Check in, the tiny
 * version and Skip, the last for a habit due today or earlier without a target.
 */
export function checkInItems(series: Task, state: CheckState, today: string): ActionItem[] {
  if (isAvoidHabit(series)) {
    return state === 'kept'
      ? [
          { kind: 'action', id: 'slipped', label: t('Log slip'), icon: 'x', shortcut: 'Space', onSelect: () => pickDay(series.id, today, 'slipped') },
          { kind: 'action', id: 'skip', label: t('Skip this day'), icon: 'arrow-right', onSelect: () => skipWithUndo(series.id) },
        ]
      : [
          { kind: 'action', id: 'clear', label: t('Clear slip'), icon: 'rotate-ccw', shortcut: 'Space', onSelect: () => pickDay(series.id, today, 'clear') },
        ]
  }
  const step = habitStep(series)
  if (habitGoal(series) > 0) {
    return [
      ...(state === 'kept' ? [] : [{ kind: 'action' as const, id: 'add', label: t('Add {step}', { step }), icon: 'plus' as const, shortcut: 'Space', onSelect: () => stepAmount(series.id, step) }]),
      { kind: 'action', id: 'subtract', label: t('Subtract {step}', { step }), icon: 'minus', onSelect: () => stepAmount(series.id, -step) },
      { kind: 'action', id: 'set', label: t('Set amount…'), icon: 'pencil', onSelect: () => openSetAmount(series.id, today) },
    ]
  }
  if (state === 'kept') return []
  return [
    { kind: 'action', id: 'done', label: t('Check in'), icon: 'check', shortcut: 'Space', onSelect: () => checkInWithUndo(series.id, false) },
    { kind: 'action', id: 'tiny', label: series.habit_tiny ? t('Log the tiny version: {tiny}', { tiny: series.habit_tiny }) : t('Log the tiny version'), icon: 'circle', shortcut: keysOf('habits.tiny'), onSelect: () => checkInWithUndo(series.id, true) },
    ...(state === 'due' && !habitTarget(series) ? [{ kind: 'action' as const, id: 'skip', label: t('Skip this day'), icon: 'arrow-right' as const, onSelect: () => skipWithUndo(series.id) }] : []),
    // A target habit can leave Today for the day, nothing counted (#3816).
    ...(state === 'due' && habitTarget(series) ? [{ kind: 'action' as const, id: 'not-today', label: t('Not today'), icon: 'arrow-right' as const, onSelect: () => notTodayWithUndo(series.id) }] : []),
  ]
}

/** Where a habit stands in its part of the day as shown, and how to move it (habit-own-order D3). */
export interface HabitPlace { part: readonly string[]; move: HabitMove }

/** Move up and Move down within the part, left out at its ends; `keys` names Alt+↑ and Alt+↓. */
export function habitMoveItems(id: string, place: HabitPlace | undefined, keys = true): ActionItem[] {
  if (!place) return []
  const i = place.part.indexOf(id)
  if (i < 0) return []
  return moveItems((d) => place.move(place.part, id, i + d), { first: i === 0, last: i === place.part.length - 1 }, { keys })
}

/** Alt+Up and Alt+Down on a focused habit row: one place within its part, the focus kept. True when the key was taken. */
export function habitMoveKey(e: KeyboardEvent<HTMLElement>, id: string, place: HabitPlace | undefined): boolean {
  if (!place || !e.altKey || e.shiftKey || e.metaKey || e.ctrlKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return false
  e.preventDefault()
  const to = place.part.indexOf(id) + (e.key === 'ArrowUp' ? -1 : 1)
  if (to < 0 || to >= place.part.length) return true
  void place.move(place.part, id, to).then(() => requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`li[data-habit-row="${CSS.escape(id)}"]`)?.focus()
  }))
  return true
}

/** The habit's full actions, shared by the board and Today's cards. */
export function habitActionItems(series: Task, state: CheckState, today: string): ActionItem[] {
  return [
    ...checkInItems(series, state, today),
    { kind: 'action', id: 'open', label: t('Open'), icon: 'panel-right', onSelect: () => openHabit(series.id) },
    { kind: 'action', id: 'edit', label: t('Edit…'), icon: 'pencil', onSelect: () => openHabitForm({ taskId: series.id }) },
  ]
}

/**
 * Check in, or take it back (habits-complete D4): a toggle that is pressed while the habit
 * is kept today and keeps its name. An amount habit's button always adds its step.
 */
export function onCheck(series: Task, state: CheckState, today?: string): Promise<void> {
  if (isAvoidHabit(series)) {
    const d = today ?? logicalToday()
    return pickDay(series.id, d, state === 'kept' ? 'slipped' : 'clear')
  }
  if (state === 'kept' && habitGoal(series) === 0) return uncheckWithUndo(series.id)
  return checkInWithUndo(series.id, false)
}

export function CheckButton({ series, state, today, compact = false, moves = [] }: { series: Task; state: CheckState; today: string; compact?: boolean; moves?: ActionItem[] }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const long = useRef(false)
  const title = series.title || t('Untitled')
  const kept = state === 'kept'
  const avoid = isAvoidHabit(series)
  const step = habitStep(series)
  const amount = habitGoal(series) > 0
  // A habit due later checks in its current occurrence early, named with its date (D2).
  // An amount habit's button adds its step to today (habit-targets D2). A kept habit's
  // button is pressed and takes the check-in back (habits-complete D4).
  // An avoidance habit toggles today between clean (kept) and slipped (habit-avoidance D4).
  const name = avoid ? (kept ? t('Log slip for {title}', { title }) : t('Clear slip for {title}', { title }))
    : amount ? addStepName(step, series.habit_unit, title, series.habit_ask)
      : state === 'later' && series.due ? t('Check in {title} early ({date})', { title, date: formatDate(series.due.date, 'full', undefined, today) })
        : t('Check in {title}', { title })
  const down = (e: PointerEvent) => {
    if (avoid || kept || e.button !== 0) return
    long.current = false
    timer.current = setTimeout(() => { long.current = true; act(checkInWithUndo(series.id, true)) }, LONG_PRESS_MS)
  }
  const up = () => { if (timer.current) clearTimeout(timer.current); timer.current = null }
  const items = checkInItems(series, state, today)
  return (
    <span className="flex shrink-0 items-center">
      <button type="button" data-check-in={series.id} data-kept={kept || undefined}
        aria-label={name} aria-pressed={amount ? undefined : kept} data-later={state === 'later' || undefined}
        onPointerDown={down} onPointerUp={up} onPointerLeave={up}
        onClick={() => { if (long.current) { long.current = false; return } act(onCheck(series, state, today)) }}
        className={`touch-target flex ${compact ? 'h-6 w-6' : 'h-8 w-8'} items-center justify-center rounded-full border-2 transition-colors duration-(--duration-moment)
          ${avoid && !kept ? 'border-strong bg-sunken text-muted' : kept ? 'border-hue-solid bg-hue-solid text-surface' : state === 'later' ? 'border-hue-solid border-dashed text-hue hover:bg-hue-soft' : 'border-hue-solid text-hue hover:bg-hue-soft'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`}>
        <Icon name={avoid && !kept ? 'x' : 'check'} size="sm" className={kept || avoid ? '' : 'opacity-0'} />
      </button>
      {/* The menu's slot keeps its width on a kept row, so buttons and measures line up (habits-polish D2). */}
      {!compact && <span className="flex w-7 justify-center">{items.length + moves.length > 0 && (
        <ActionMenu label={t('More ways to check in {title}', { title })} align="end" width="sm:w-56"
          trigger={<Icon name="chevron-down" size="xs" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-1 text-faint opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100"
          groups={[{ items }, { items: moves }].filter((g) => g.items.length > 0)} />
      )}</span>}
    </span>
  )
}

export function HabitRow({ series, rows, stats, hue, today, opts, place }: { series: Task; rows: readonly Task[]; stats: HabitStats | null; hue: HueName; today: string; opts?: HabitOptions; place?: HabitPlace }) {
  const state = checkStateOf(series, rows, today, opts)
  const measure = measureText(stats, series.habit_unit)
  const title = series.title || t('Untitled')
  // A target habit's thread is its period's bar (habit-targets D5).
  const bar = habitTarget(series) ? targetThread(series, rows, today, opts) : null
  const thread = bar ? <TargetBar thread={bar} /> : <Thread days={threadDays(series, rows, today, opts)} today={today} notes={noteDatesOf(series, rows)}
    goal={habitGoal(series) || undefined} unit={series.habit_unit} avoid={isAvoidHabit(series)}
    onPick={(date, c) => act(pickDay(series.id, date, c))} onNote={(date) => openDayNote(series.id, date)} />
  const onKey = (e: KeyboardEvent<HTMLLIElement>) => {
    if (e.target !== e.currentTarget) return
    if (habitMoveKey(e, series.id, place)) return
    if (e.key === 'Enter') { e.preventDefault(); openHabit(series.id); return }
    if (e.key !== ' ') return
    e.preventDefault()
    if (isAvoidHabit(series)) { act(onCheck(series, state, today)); return }
    // Space on a kept row takes the check-in back, as the button does (habits-complete D4).
    act(state === 'kept' && !e.shiftKey ? onCheck(series, state, today) : state === 'kept' ? Promise.resolve() : checkInWithUndo(series.id, e.shiftKey))
  }
  // A grid that never wraps (D2): the title cuts to one line; below 640 px the thread is a second row under it.
  return (
    <li tabIndex={0} onKeyDown={onKey} data-hue={hue} data-habit-row={series.id}
      className="group grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 rounded-control px-2 py-1.5 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] dark:hover:bg-raised">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-hue-solid" aria-hidden="true" />
      <HabitTitle title={title} anchor={series.habit_anchor} onOpen={() => openHabit(series.id)} />
      <span className="hidden sm:block">{thread}</span>
      <span className={`shrink-0 text-end text-meta tabular-nums sm:w-24 ${stats?.backOnTrack ? 'text-hue' : 'text-muted'}`} data-habit-measure>{measure}</span>
      <CheckButton series={series} state={state} today={today} moves={habitMoveItems(series.id, place)} />
      <span className="col-start-2 col-end-[-1] sm:hidden">{thread}</span>
      <CheckInNote seriesId={series.id} title={title} className="col-start-2 col-end-[-1] pb-1" />
    </li>
  )
}

/** The title button: one line, cut with an ellipsis; while cut, the full title opens in the Tooltip. Its name is the whole title. */
function HabitTitle({ title, anchor, onOpen }: { title: string; anchor?: string; onOpen: () => void }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setCut(el.scrollWidth > el.clientWidth + 1)
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [title])
  return (
    <Tooltip label={title} disabled={!cut}>
      <button type="button" className="flex min-w-0 items-baseline gap-2 text-start" onClick={onOpen} tabIndex={-1} data-habit-open>
        <span ref={ref} className="min-w-0 truncate text-body text-default" data-habit-title>{title}</span>
        {anchor && <span className="hidden min-w-0 shrink-[2] truncate text-meta text-muted sm:inline" data-habit-anchor>{anchor}</span>}
      </button>
    </Tooltip>
  )
}
