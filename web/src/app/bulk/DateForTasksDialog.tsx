// "Date for N tasks" (OpenSpec change date-dialog-calendar): the date that "Pick a
// date…" of the Actions menu and of Today's Reschedule gives every task, typed into
// the focused field or picked in the month shown under it, the row's calendar.
import { useState } from 'react'
import { logicalToday } from '../../lib/dates'
import type { Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { useTasksByIdRead } from '../../lib/localData'
import { Dialog } from '../../ui'
import { DateField } from '../datetime/DateField'

/**
 * The date every task shares, today or later, else null (date-dialog-calendar D2): the
 * calendar opens on it, selected, and on today's month when the tasks differ, have
 * none, or share a past date (Earlier's tasks, which are being moved on).
 */
export function sharedDate(tasks: readonly Pick<Task, 'due'>[], today: string = logicalToday()): string | null {
  const first = tasks[0]?.due?.date ?? null
  return first && first >= today && tasks.every((tk) => tk.due?.date === first) ? first : null
}

/**
 * The dialog for a date already read. A new date closes it and goes to `onPick`; the
 * shared date picked again only closes it; an emptied field does nothing (No date is
 * the menu's own item).
 */
export function DateForTasks({ n, date, onPick, onClose }: { n: number; date: string | null; onPick: (iso: string) => void; onClose: () => void }) {
  return (
    <Dialog title={t('Date for {tasks}', { tasks: t('{n, plural, one {# task} other {# tasks}}', { n }) })} onClose={onClose}>
      <DateField label={t('Date')} autoFocus inlineCalendar value={date}
        onChange={(iso) => { if (!iso) return; onClose(); if (iso !== date) onPick(iso) }} />
    </Dialog>
  )
}

/** Reads the tasks' dates, then shows the dialog; `onPick` runs only for a new date. */
export function DateForTasksDialog({ ids, onPick, onClose }: { ids: readonly string[]; onPick: (iso: string) => void; onClose: () => void }) {
  // The tasks as the dialog opened on them: a parent's new ids never unmount it mid-pick.
  const [opened] = useState(ids)
  const { tasks, read } = useTasksByIdRead(opened)
  // A local read of a few rows: waiting for it opens the calendar on the right month at once.
  if (!read) return null
  return <DateForTasks n={tasks.length || opened.length} date={sharedDate(tasks)} onPick={onPick} onClose={onClose} />
}
