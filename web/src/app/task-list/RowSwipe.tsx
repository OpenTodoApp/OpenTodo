// The swipe actions of a task's row (OpenSpec change phone-v2, design D3, D4): what each
// side does, the Schedule sheet, and the one-time cue. swipeRow.tsx moves the row.
import { type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject, useCallback, useContext, useState } from 'react'
import { useTask } from '../../lib/localData'
import { addDaysISO, logicalToday, quickChoices } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Dialog, Icon } from '../../ui'
import { act } from '../actionError'
import { calendarEditWithUndo, moveLateOccurrenceWithUndo, parkWithUndo } from '../undoable'
import { DateField } from '../datetime/DateField'
import { tick } from '../motion'
import { SwipeEdge, SwipeWord, useCue, useSwipe } from '../swipeRow'
import { createStore } from '../../lib/store'
import { ScheduleSheetDrawContext } from './rowDraw'
import { useSlotChoices, type ScheduleChoice } from './slotChoices'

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
  const left = useCallback(() => { if (onSchedule) onSchedule(); else openRowSchedule(task.id) }, [onSchedule, task.id])
  const canEdit = enabled && !!onEditTitle
  const { onPointerDown, dir } = useSwipe({ enabled, onRight: onComplete, onLeft: left, onEditTitle, force, rowEl })
  const doneTask = !!task.completed_at
  const editOnLeft = dir === 'left' && canEdit
  const edgeTone = dir === 'right' ? 'bg-success-soft text-on-success-soft'
    : editOnLeft ? 'bg-info-soft text-on-info-soft data-[full-swipe]:bg-accent-soft data-[full-swipe]:text-on-accent-soft'
      : 'bg-accent-soft text-on-accent-soft'
  const fullOnly = editOnLeft ? 'hidden group-data-[full-swipe]/edge:block' : undefined
  const layers = dir && (
    <SwipeEdge dir={dir} tone={edgeTone}>
      {editOnLeft && <Icon name="pencil" size="sm" className="group-data-[full-swipe]/edge:hidden" />}
      <Icon name={dir === 'right' ? (doneTask ? 'rotate-ccw' : 'check') : 'calendar-days'} size="sm"
        className={fullOnly} />
      <SwipeWord>
        {editOnLeft && <span className="group-data-[full-swipe]/edge:hidden">{t('Edit')}</span>}
        <span className={fullOnly}>{dir === 'right' ? (doneTask ? t('Reopen') : t('Complete')) : t('Schedule')}</span>
      </SwipeWord>
    </SwipeEdge>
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

type Choice = ScheduleChoice

/**
 * The day a choice sets: the task keeps its time, a parked task comes back. One step of undo
 * history with the Undo toast, as a drop on a calendar day (undo-row-schedule).
 */
async function schedule(task: Task, date: string): Promise<void> {
  // An overdue series on calendar dates: only the late occurrence moves (#3650).
  if (task.start !== 'someday' && await moveLateOccurrenceWithUndo(task, task.due ? { ...task.due, date } : { date }, logicalToday())) return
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

/** The one-time cue on the first touch list with a swipeable task. */
export const useSwipeCue = (root: RefObject<HTMLElement | null>, enabled: boolean, rowCount: number): void =>
  useCue(root, enabled, rowCount, CUE_KEY, t('Swipe right to complete, left to schedule. Also in a task\'s menu.'))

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
