// The slots a Schedule surface offers (calendar-slots D10): the phone's Schedule sheet and,
// since schedule-slots-desktop (GitHub issue #3171), the desktop When editor's Do on.
import { formatDate, formatTime, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { addTaskToSlot, liveSlots, slotName, useSlots } from '../../lib/slots'
import type { Task } from '../../lib/types'
import { runSlot } from '../calendar/slotActions'

export type ScheduleChoice = { id: string; label: string; apply: () => Promise<void> }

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

