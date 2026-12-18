// The row side of swipe actions (OpenSpec change phone-v2, design D3, D4): the hook
// that moves a touch row with the finger, its revealed edge, the Schedule sheet,
// and the one-time cue.
// Moves are applied to the row's children directly, so a gesture re-renders the
// row once (when it locks a direction), not on every pixel.
import { Suspense, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { customSwipes, primaryChoice, swipeName, swipeSettings, type SwipeChoice } from '../swipeSettings'
import type { SwipePicker } from './SwipeTray'
import { lazy } from '../../lib/lazy'
import { duplicateTask } from '../../lib/duplicate'
import { deleteWithUndo } from '../undoable'
import { useTask } from '../../lib/localData'
import { addDaysISO, formatDate, formatTime, logicalToday, quickChoices } from '../../lib/dates'
import { addTaskToSlot, liveSlots, slotName, useSlots } from '../../lib/slots'
import { runSlot } from '../calendar/slotActions'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Dialog, Icon } from '../../ui'
import { act } from '../actionError'
import { calendarEditWithUndo, parkWithUndo } from '../undoable'
import { DateField } from '../datetime/DateField'
import { prefersReducedMotion, tick } from '../motion'
import { beginSwipe, revealed, SWIPE, type SwipeDir } from '../rowSwipe'
import { showBulkToast } from '../bulk/toastStore'
import { createStore } from '../../lib/store'
import { readString, writeString } from '../../lib/deviceStorage'
import { inlineDelta } from '../../lib/direction'
import { ScheduleSheetDrawContext } from './rowDraw'

const SwipeTray = lazy(() => import('./SwipeTray').then((m) => ({ default: m.SwipeTray })))
const SwipePickerDialog = lazy(() => import('./SwipeTray').then((m) => ({ default: m.SwipePickerDialog })))

const EDGE = 'data-swipe-edge'

/** Every child of the row but the edge: what the finger moves. */
const movable = (row: HTMLElement) => [...row.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute(EDGE))

function place(row: HTMLElement, offset: number, animate: boolean) {
  const ease = animate ? `transform ${SWIPE.returnMs}ms var(--ease-calm)` : ''
  for (const c of movable(row)) { c.style.transition = ease; c.style.transform = offset ? `translateX(${inlineDelta(offset, row)}px)` : '' }
  const edge = row.querySelector<HTMLElement>(`[${EDGE}]`)
  if (edge) {
    edge.style.transition = animate ? `width ${SWIPE.returnMs}ms var(--ease-calm)` : ''
    edge.style.width = `${Math.abs(offset)}px`
    edge.toggleAttribute('data-revealed', revealed(offset))
    edge.toggleAttribute('data-full-swipe', offset <= -SWIPE.commit)
  }
}

export interface RowSwipe {
  /** Compose into the row's onPointerDown (before the drag's). */
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
  /** The tinted edge while a swipe runs. */
  layers: ReactNode
}

/**
 * Swipe right completes (or reopens). On eligible phone rows, a short left swipe
 * edits the title on release and a full left swipe opens Schedule.
 * `enabled` is false on a fine pointer, read-only rows, while anything is ticked, in
 * the Trash, on cards and while the inline editor is open (design D3).
 */
export function useRowSwipe({ task, enabled, onComplete, onEditTitle, onSchedule, force, rowEl }: {
  task: Task
  enabled: boolean
  onComplete: () => void
  onEditTitle?: () => void
  /** What a swipe to the left opens; by default the Schedule sheet (the phone UI opens its date sheet, phone-ui-trial D10). */
  onSchedule?: () => void
  /** Stories: hold the row at this offset (positive: the complete edge, negative: schedule). */
  force?: number
  rowEl?: RefObject<HTMLElement | null>
}): RowSwipe {
  const [dir, setDir] = useState<SwipeDir | null>(force ? (force > 0 ? 'right' : 'left') : null)
  useLayoutEffect(() => {
    const el = rowEl?.current
    if (!force || !el) return
    el.style.overflow = 'hidden'
    place(el, force, false)
  }, [force, rowEl, dir])
  const settings = swipeSettings.use()
  const custom = customSwipes(settings)
  const [tray, setTray] = useState<SwipeDir | null>(null)
  const [picker, setPicker] = useState<SwipePicker | null>(null)
  const choices = useCallback((d: SwipeDir) => settings[d].filter((c) => c !== 'edit-title' || onEditTitle), [settings, onEditTitle])
  const choose = useCallback((choice?: SwipeChoice) => {
    setTray(null)
    if (!choice || !enabled) return
    switch (choice) {
      case 'complete': return onComplete()
      case 'schedule': return onSchedule ? onSchedule() : openRowSchedule(task.id)
      case 'edit-title': return onEditTitle?.()
      case 'delete': return act(deleteWithUndo(task.id))
      case 'duplicate': return act(duplicateTask(task.id))
      case 'priority': case 'labels': case 'move': return setPicker(choice)
      default: {
        const today = logicalToday()
        const nextWeek = quickChoices('start', today).find((c) => c.id === 'next-week')?.date ?? addDaysISO(today, 7)
        act(schedule(task, choice === 'today' ? today : choice === 'tomorrow' ? addDaysISO(today, 1) : nextWeek))
      }
    }
  }, [enabled, task, onComplete, onSchedule, onEditTitle])
  const canEdit = enabled && !!onEditTitle && !custom
  // A long press that ticked the row turns swipes off mid-gesture; the lock reads the latest value.
  const live = useRef(enabled)
  live.current = enabled
  // Whether the row is at the distance where letting go acts: reaching it ticks (phone-ease D8).
  const armed = useRef(false)
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!enabled) return
    const el = e.currentTarget
    beginSwipe(e, {
      titleOnLeft: canEdit,
      tray: (side) => settings[side].length > 1,
      onTray: (side) => { if (live.current) setTray(side) },
      canStart: () => live.current,
      onLock: (d) => { el.style.overflow = 'hidden'; setDir(d) },
      onMove: (offset) => {
        if (custom && !choices(offset > 0 ? 'right' : 'left').length) offset = 0
        const at = Math.abs(offset) >= SWIPE.commit
        if (at && !armed.current) tick()
        armed.current = at
        place(el, offset, false)
      },
      onEnd: (fire) => {
        armed.current = false
        const reduced = prefersReducedMotion()
        place(el, 0, !reduced && !fire)
        const done = () => { el.style.overflow = ''; for (const c of movable(el)) { c.style.transition = ''; c.style.transform = '' }; setDir(null) }
        if (fire || reduced) done()
        else setTimeout(done, SWIPE.returnMs)
        if (!fire || !live.current) return
        if (fire === 'edit-title') return choose(fire)
        const primary = primaryChoice(settings[fire], !!onEditTitle)
        if (primary) choose(primary)
        else if (choices(fire).length) setTray(fire)
      },
    })
  }, [canEdit, enabled, choose, choices, custom, settings, onEditTitle])
  const doneTask = !!task.completed_at
  const editOnLeft = dir === 'left' && canEdit
  if (enabled && picker) return { onPointerDown, layers: <Suspense fallback={null}><SwipePickerDialog picker={picker} id={task.id} close={() => setPicker(null)} /></Suspense> }
  if (enabled && tray) return { onPointerDown, layers: <Suspense fallback={null}><SwipeTray choices={choices(tray)} done={doneTask} onChoose={choose} close={() => setTray(null)} /></Suspense> }
  if (custom && dir) {
    const first = primaryChoice(settings[dir], !!onEditTitle)
    const edge = dir === 'right' ? 'inset-s-0' : 'inset-e-0'
    return { onPointerDown, layers: first && (
      <span aria-hidden="true" {...{ [EDGE]: dir }}
        className={`pointer-events-none absolute inset-y-0 flex w-0 items-center justify-center overflow-hidden bg-accent-soft text-center text-hint font-medium text-on-accent-soft ${edge}`}>
        {swipeName(first, doneTask)}
      </span>
    ) }
  }
  const edgeTone = dir === 'right' ? 'inset-s-0 bg-success-soft text-on-success-soft'
    : editOnLeft ? 'inset-e-0 bg-info-soft text-on-info-soft data-[full-swipe]:bg-accent-soft data-[full-swipe]:text-on-accent-soft'
      : 'inset-e-0 bg-accent-soft text-on-accent-soft'
  const fullOnly = editOnLeft ? 'hidden group-data-[full-swipe]/edge:block' : undefined
  const layers = dir && (
    <span aria-hidden="true" {...{ [EDGE]: dir }}
      // The icon over its word, so both fit from the reveal distance (64 px) on.
      className={`group/edge pointer-events-none absolute inset-y-0 flex w-0 flex-col items-center justify-center gap-0.5 overflow-hidden px-1 text-hint font-medium ${edgeTone}`}>
      {editOnLeft && <Icon name="pencil" size="sm" className="group-data-[full-swipe]/edge:hidden" />}
      <Icon name={dir === 'right' ? (doneTask ? 'rotate-ccw' : 'check') : 'calendar-days'} size="sm"
        className={fullOnly} />
      <span className="whitespace-nowrap opacity-0 transition-opacity duration-(--duration-ui) group-data-revealed/edge:opacity-100">
        {editOnLeft && <span className="group-data-[full-swipe]/edge:hidden">{t('Edit')}</span>}
        <span className={fullOnly}>{dir === 'right' ? (doneTask ? t('Reopen') : t('Complete')) : t('Schedule')}</span>
      </span>
    </span>
  )
  return { onPointerDown, layers }
}

// The Schedule sheet lives outside the row and the menu that ask for it (both may unmount
// as it opens: a menu closes, a row departs); the list renders its host once.
const scheduleId = createStore<string | null>('rowSchedule', null)
export const openRowSchedule = scheduleId.set

/** The Schedule sheet of the task a swipe or the touch menu asked for: the phone's date sheet when it gives one (phone-one-date-sheet D1). */
export function RowScheduleHost() {
  const id = scheduleId.use()
  const task = useTask(id)
  const draw = useContext(ScheduleSheetDrawContext)
  if (!id || !task) return null
  const close = () => openRowSchedule(null)
  return draw ? draw(task, close) : <RowScheduleSheet task={task} onClose={close} />
}

export type ScheduleChoice = { id: string; label: string; apply: () => Promise<void> }
type Choice = ScheduleChoice

/**
 * The slots a Schedule sheet offers (calendar-slots D10): today's and those of the task's day
 * that do not hold it yet, at most four, earliest first ("Add to Admin 16:00").
 */
export function useSlotChoices(task: Task): ScheduleChoice[] {
  const today = logicalToday()
  const slots = useSlots()
  return liveSlots(slots)
    .filter((s) => (s.date === today || s.date === task.due?.date) && !s.task_ids?.includes(task.id))
    .sort((a, b) => (a.date! + a.start < b.date! + b.start ? -1 : 1))
    .slice(0, 4)
    .map((s) => ({
      id: `slot:${s.id}`,
      label: s.date === today ? t('Add to {slot} {time}', { slot: slotName(s), time: formatTime(s.start) }) : t('Add to {slot} {time}, {day}', { slot: slotName(s), time: formatTime(s.start), day: formatDate(s.date!, 'compact') }),
      apply: () => runSlot(addTaskToSlot(s.id, task.id)).then(() => undefined),
    }))
}

/**
 * The day a choice sets: the task keeps its time, a parked task comes back. One step of undo
 * history with the Undo toast, as a drop on a calendar day (undo-row-schedule).
 */
async function schedule(task: Task, date: string): Promise<void> {
  const patch: Partial<Task> = { due: task.due ? { ...task.due, date } : { date } }
  if (task.start === 'someday') patch.start = null
  await calendarEditWithUndo(task.id, patch)
}

/** The Schedule sheet of a left swipe and of the touch row menu: five choices (design D3). */
export function RowScheduleSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const today = logicalToday()
  const nextWeek = quickChoices('start', today).find((c) => c.id === 'next-week')?.date ?? addDaysISO(today, 7)
  const choices: Choice[] = [
    { id: 'today', label: t('Today'), apply: () => schedule(task, today) },
    { id: 'tomorrow', label: t('Tomorrow'), apply: () => schedule(task, addDaysISO(today, 1)) },
    { id: 'next-week', label: t('Next week'), apply: () => schedule(task, nextWeek) },
    { id: 'someday', label: t('Someday'), apply: () => parkWithUndo(task.id) },
  ]
  const slotChoices = useSlotChoices(task)
  const run = (c: Choice) => { onClose(); void act(c.apply()) }
  return (
    <Dialog title={t('Schedule')} onClose={onClose} size="sm" placement="sheet" testId="row-schedule-sheet">
      {picking ? (
        <DateField label={t('Date')} autoFocus value={task.due?.date ?? null} onChange={(iso) => { onClose(); if (iso) void act(schedule(task, iso)) }} />
      ) : (
        <div className="grid gap-1" role="group" aria-label={t('Schedule')}>
          {choices.slice(0, 3).map((c) => <SheetChoice key={c.id} id={c.id} label={c.label} onClick={() => run(c)} />)}
          <SheetChoice id="pick" label={t('Pick a day…')} onClick={() => setPicking(true)} />
          <SheetChoice id="someday" label={choices[3].label} onClick={() => run(choices[3])} />
          {slotChoices.map((c) => <SheetChoice key={c.id} id={c.id} label={c.label} onClick={() => run(c)} />)}
        </div>
      )}
    </Dialog>
  )
}

function SheetChoice({ id, label, onClick }: { id: string; label: string; onClick: () => void }) {
  return (
    <button type="button" data-schedule-choice={id} onClick={onClick}
      className="flex min-h-12 items-center rounded-control px-3 text-start text-body hover:bg-sunken dark:hover:bg-raised">
      {label}
    </button>
  )
}

const CUE_KEY = 'opentodo.swipe-cue'

/** Whether the list's rows swipe (coarse pointer, nothing ticked, not select mode); runs the one-time cue. */
export function useListSwipe(root: React.RefObject<HTMLElement | null>, on: boolean, rowCount: number): boolean {
  useSwipeCue(root, on, rowCount)
  return on
}

/**
 * The one-time cue (design D4): on the first touch list with a swipeable row, the
 * first row peeks 40 px right and back over 400 ms, then a toast names the gesture
 * and its menu twin. Once per device; under reduced motion only the toast.
 */
export function useSwipeCue(root: React.RefObject<HTMLElement | null>, enabled: boolean, rowCount: number): void {
  const shown = useRef(false)
  useEffect(() => {
    if (customSwipes(swipeSettings.get()) || !enabled || rowCount === 0 || shown.current) return
    if (readString(CUE_KEY) === '1') return // private mode: show it
    // The rows may land a frame after the count (large lists render in steps): look a few times.
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      const first = root.current?.querySelector<HTMLElement>('[data-swipeable]')
      if (!first) { if (++tries < 10) timer = setTimeout(look, 50); return }
      shown.current = true
      writeString(CUE_KEY, '1')
      if (!prefersReducedMotion()) {
        const peek = inlineDelta(40, first)
        for (const c of movable(first)) c.animate?.([{ transform: 'translateX(0)' }, { transform: `translateX(${peek}px)` }, { transform: 'translateX(0)' }], { duration: 400, easing: 'ease-in-out' })
      }
      showBulkToast(t('Swipe right to complete, left to schedule. Also in a task\'s menu.'), null)
    }
    look()
    return () => clearTimeout(timer)
  }, [root, enabled, rowCount])
}

/**
 * A long press selects on touch (phone-v2 D8): the row is ticked, every checkbox and
 * the selection bar show, and the device ticks once where it can vibrate and the
 * haptics preference is on (focus-everywhere D3: the shared `tick`).
 */
export function holdSelect(id: string, selection: { ticked: ReadonlySet<string>; toggle: (id: string) => void }, setSelectMode: (on: boolean) => void): void {
  if (!selection.ticked.has(id)) selection.toggle(id)
  setSelectMode(true)
  tick()
}

/**
 * A tap on the row's grip selects on touch (bulk-actions on touch): the row is ticked,
 * or unticked when it already was, and every checkbox and the selection bar show. It
 * shares the hold's feedback — one `tick` that respects the Haptic feedback preference
 * (focus-everywhere D3) — so both touch selection paths live here.
 */
export function gripSelect(id: string, selection: { ticked: ReadonlySet<string>; toggle: (id: string) => void }, setSelectMode: (on: boolean) => void): void {
  selection.toggle(id)
  setSelectMode(true)
  tick()
}
