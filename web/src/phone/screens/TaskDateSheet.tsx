// The date sheet for one task (OpenSpec change phone-ui-trial, design D10): the
// phone's date panel in a bottom sheet, fed and written by what the desktop Do on
// editor uses: the quick choices, the month grid, the time of day row and the
// undoable writes. Opened by the task page's Do row, and to schedule a row by its swipe
// to the left and its menu's Schedule… (phone-one-date-sheet).
import { distinctChoices, dueFromView, formatDate, localDueOf, monthName, quickChoices, weekdayName } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { Button, Dialog, Icon, type IconName } from '../../ui'
import { act } from '../../app/actionError'
import { useDateTimeFormat } from '../../app/DateTimePrefsProvider'
import { TimeOfDay } from '../../app/task-detail/WhenControl'
import { calendarEditWithUndo, moveLateOccurrenceWithUndo, parkWithUndo, setDueWithUndo, unparkWithUndo } from '../../app/undoable'
import { useSlotChoices } from '../../app/task-list/slotChoices'
import { useToday, useViewerZone } from '../../app/useViews'
import { PhoneDatePanel, type DateChoice } from '../components/PhoneDateSheet'

const ICON: Record<string, IconName> = { today: 'sun', tomorrow: 'sunrise', weekend: 'coffee', 'next-week': 'calendar-range' }

export function TaskDateSheet({ task, schedule = false, readOnly = false, onClose }: {
  task: Task
  /**
   * Scheduling a row (its swipe or its menu's Schedule…): Someday and the day's slots are offered
   * too, and a day is one Rescheduled step that brings a parked task back (phone-one-date-sheet D2).
   */
  schedule?: boolean
  readOnly?: boolean
  onClose: () => void
}) {
  const viewer = useViewerZone()
  // A due fixed to a zone is read and edited in that zone's clock, as on the desktop (zone-time-field).
  const zone = task.due?.tz ?? viewer
  const dt = useDateTimeFormat().resolved
  const today = useToday()
  const view = localDueOf(task.due, zone)
  const choices: DateChoice[] = distinctChoices(quickChoices('due', today, dt)).flatMap((c) => (typeof c.date === 'string' && c.date !== 'someday'
    ? [{ id: c.id, label: c.label, icon: ICON[c.id] ?? 'calendar-days', hint: formatDate(c.date, 'long', dt, today), date: c.date }] : []))
  if (schedule) choices.push({ id: 'someday', label: t('Someday'), icon: 'moon', hint: '', date: 'someday' })
  const slots = useSlotChoices(task)

  const parked = task.start === 'someday'
  // A day keeps the task's time; Someday parks it, or brings a parked task back (#3606).
  // Either closes the sheet, as a choice in a menu does.
  const pick = (date: string | 'someday') => {
    if (date === 'someday') act(parked ? unparkWithUndo(task.id) : parkWithUndo(task.id))
    else {
      const due = dueFromView(task.due, { date, ...(view?.time ? { time: view.time } : {}) }, zone)
      // An overdue series on calendar dates: only the late occurrence moves (#3650).
      act((due ? moveLateOccurrenceWithUndo(task, due, today) : Promise.resolve(false)).then((moved) => moved ? undefined : schedule ? calendarEditWithUndo(task.id, { due }) : setDueWithUndo(task.id, due)))
    }
    onClose()
  }
  // Clear takes the date away, or takes a parked task out of Someday with no date (#3606).
  const clear = task.due ? () => { act(setDueWithUndo(task.id, null)); onClose() }
    : parked ? () => { act(unparkWithUndo(task.id)); onClose() } : undefined

  return (
    <Dialog title={t('Do on')} placement="bottom" onClose={onClose} testId="phone-date-sheet"
      actions={clear && !readOnly ? <Button variant="danger" size="sm" onClick={clear} data-date-clear>{t('Clear', { context: 'value' })}</Button> : undefined}>
      {/* Marked as a task's property editor, which it is: the checks find every editor by this. */}
      <div data-facet-editor>
        <PhoneDatePanel value={view?.date ?? null} today={today} choices={choices} weekStart={dt.weekStart}
          weekdays={Array.from({ length: 7 }, (_, i) => weekdayName((dt.weekStart + i) % 7, 'narrow'))}
          monthName={(anchor) => monthName(anchor, 'long', true)} onPick={readOnly ? () => {} : pick}
          time={<div className="p-3"><TimeOfDay task={task} readOnly={readOnly} zone={zone} viewer={viewer} /></div>} />
        {schedule && !readOnly && slots.length > 0 && (
          <ul className="mt-3 rounded-phone-card bg-canvas [&>*+*]:border-t [&>*+*]:border-soft">
            {slots.map((c) => (
              <li key={c.id}>
                <button type="button" data-schedule-choice={c.id} onClick={() => { onClose(); act(c.apply()) }}
                  className="flex min-h-12 w-full items-center gap-2.5 px-3 text-start text-body text-strong focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
                  <Icon name="calendar-clock" size="md" className="text-muted" />
                  <span className="min-w-0 truncate">{c.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
