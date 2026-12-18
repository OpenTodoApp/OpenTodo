import { useState } from 'react'
import { addDaysISO, formatDate, formatTime, logicalToday, quickChoices } from '../../lib/dates'
import { addTaskToSlot, liveSlots, slotName, useSlots } from '../../lib/slots'
import { runSlot } from '../calendar/slotActions'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Dialog } from '../../ui'
import { act } from '../actionError'
import { calendarEditWithUndo, parkWithUndo } from '../undoable'
import { DateField } from '../datetime/DateField'

type ScheduleChoice = { id: string; label: string; apply: () => Promise<void> }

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

/** The same quick date actions for the swipe edge and the Schedule sheet. */
export function scheduleChoice(task: Task, choice: 'today' | 'tomorrow' | 'next-week') {
  const today = logicalToday()
  const date = choice === 'today' ? today : choice === 'tomorrow' ? addDaysISO(today, 1)
    : quickChoices('start', today).find((c) => c.id === 'next-week')?.date ?? addDaysISO(today, 7)
  return schedule(task, date)
}

/** The Schedule sheet of a left swipe and of the touch row menu: five choices (design D3). */
export default function RowScheduleSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [picking, setPicking] = useState(false)
  const choices: ScheduleChoice[] = [
    { id: 'today', label: t('Today'), apply: () => scheduleChoice(task, 'today') },
    { id: 'tomorrow', label: t('Tomorrow'), apply: () => scheduleChoice(task, 'tomorrow') },
    { id: 'next-week', label: t('Next week'), apply: () => scheduleChoice(task, 'next-week') },
    { id: 'someday', label: t('Someday'), apply: () => parkWithUndo(task.id) },
  ]
  const slotChoices = useSlotChoices(task)
  const run = (c: ScheduleChoice) => { onClose(); void act(c.apply()) }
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
