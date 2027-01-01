// The `task-sheet` view (native-task-sheet D1): what the iPhone's quick sheet over a native list
// shows for one task, every word and every change prepared here, as a row's actions are. The
// shell draws it and sends the picks back as `task` intents; it decides nothing about tasks.
import type { ShellDayPicker, ShellRowAction, ShellTaskSheet, ShellTaskSheetRow } from '../../generated/bridge'
import { dateOfPick } from '../../lib/bulk'
import { describeDue, type ResolvedDateTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { priorityName } from '../../lib/priority'
import type { Priority, Project, Task } from '../../lib/types'
import { shownTitle } from '../../phone/rowModel'
import { routePath } from '../router'
import { hueHex, intent } from './listParts'

export interface TaskSheetInput {
  today: string
  zone?: string
  dateTime?: ResolvedDateTime
  /** The task's project, if it has one that is not deleted. */
  project?: Project
  /** The task's project is shared with this account read-only. */
  readOnly?: boolean
  /** The names of whom of People the task is with (task-shows-its-people D3); none while People is off. */
  people?: readonly string[]
  /** The shell lists `day-picker`: Choose… is a month calendar in the sheet (native-day-picker D1). */
  dayPicker?: boolean
}

/** The sheet for `task`. */
export function taskSheetView(task: Task, input: TaskSheetInput): ShellTaskSheet {
  const id = task.id
  const due = task.due?.date ?? null
  const described = describeDue(task.due ?? null, input.today, input.zone, input.dateTime)
  const when = described?.label || t('No date')
  const readOnly = !!input.readOnly || !!task.completed_at
  const words = { when: t('When'), details: t('Open details'), title: t('Title'), done: t('Done') }
  const base = { id, title: shownTitle(task), done: !!task.completed_at, route: routePath({ view: 'task', id }), when, words }
  if (readOnly) {
    return { ...base, ...(input.readOnly ? { readOnly: true } : {}), picks: [], rows: rowsOf(task, input, false) }
  }
  const day = (pick: 'today' | 'tomorrow' | 'next-week') => dateOfPick(pick, input.today)
  const pick = (pickId: 'today' | 'tomorrow' | 'next-week', label: string, icon: string): ShellRowAction => {
    const date = day(pickId)
    return { id: pickId, label, icon, task: intent('reschedule', [id], { date }), ...(due === date ? { selected: true } : {}) }
  }
  const picks: ShellRowAction[] = [
    pick('today', t('Today'), 'calendar-check'),
    pick('tomorrow', t('Tomorrow'), 'sunrise'),
    pick('next-week', t('Next week'), 'calendar-range'),
    { id: 'no-date', label: t('No date'), icon: 'calendar-x', task: intent('clear-date', [id]), ...(due === null ? { selected: true } : {}) },
  ]
  const choose: ShellRowAction = { id: 'choose', label: t('Choose…'), icon: 'calendar-days', task: intent('sheet', [id], { sheet: 'date' }) }
  const dayPicker: ShellDayPicker | undefined = input.dayPicker
    ? {
        ...(due ? { day: due } : {}),
        weekStart: input.dateTime?.weekStart ?? 1,
        task: intent('reschedule', [id]),
        more: { id: 'more', label: t('More options'), icon: 'ellipsis', task: choose.task },
        label: t('Choose a date'),
      }
    : undefined
  return { ...base, picks, choose, rows: rowsOf(task, input, true), ...(dayPicker ? { dayPicker } : {}) }
}

function rowsOf(task: Task, input: TaskSheetInput, editable: boolean): ShellTaskSheetRow[] {
  const id = task.id
  const color = hueHex(input.project?.color)
  const project: ShellTaskSheetRow = {
    id: 'project', label: t('Project'), value: input.project?.name ?? t('Inbox'), ...(color ? { color } : {}),
    ...(editable ? { action: { id: 'move', label: t('Move to project'), icon: 'folder-input', task: intent('sheet', [id], { sheet: 'move' }) } } : {}),
  }
  const current = task.priority >= 1 && task.priority <= 4 ? task.priority : 4
  const priority: ShellTaskSheetRow = {
    id: 'priority', label: t('Priority'), value: priorityName(current as Priority),
    ...(editable ? {
      choices: ([1, 2, 3, 4] as const).map((p): ShellRowAction => ({
        id: `priority:${p}`, label: priorityName(p), icon: 'flag', task: intent('priority', [id], { priority: p }), ...(p === current ? { selected: true } : {}),
      })),
    } : {}),
  }
  // Whom of People it is with, as words (task-shows-its-people D3); linking is on the task page and in the row's menu.
  const people = input.people?.length ? [{ id: 'people', label: t('With'), value: input.people.join(', ') }] : []
  return [project, priority, ...people]
}
