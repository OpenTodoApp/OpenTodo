// The `task-page` view (native-task-page D1): the native task page an iPhone opens from the quick
// sheet's Open details. The base of the web task page, in its order and words: the title, the notes,
// When with the sheet's picks, the Schedule rows (reminder, repeat), the Details rows (project,
// priority, labels), the subtasks, and the rows that still open the web page. Every change is a
// `task` intent the web app prepares here; the shell decides nothing about tasks.
import type { ShellRowAction, ShellTaskLabel, ShellTaskPage, ShellTaskSheetRow, ShellTaskSubtask } from '../../generated/bridge'
import { t } from '../../lib/i18n'
import { ruleWords } from '../../lib/recurrenceWords'
import { currentPreset, repeatPresets } from '../../lib/repeatPresets'
import { DEADLINE_PRESETS, RELATIVE_PRESETS } from '../../lib/reminderTime'
import type { Label, Reminder, Task } from '../../lib/types'
import { shownTitle } from '../../phone/rowModel'
import { routePath } from '../router'
import { hueHex, intent } from './listParts'
import { taskSheetView, type TaskSheetInput } from './taskSheetView'

export interface TaskPageInput extends TaskSheetInput {
  /** The task's labels that exist, in its order. */
  labels: readonly Label[]
  /** Its subtasks, in their order. */
  subtasks: readonly Task[]
  reminders: number
  /** The task's reminders, for the Reminder menu's checks (native-reminders D1); absent: the row opens the web page. */
  reminderList?: readonly Pick<Reminder, 'id' | 'kind' | 'offset_minutes'>[]
  comments: number
  attachments: number
}

/**
 * Notes the native field may edit: plain text and simple Markdown. Drawings, tables, pictures,
 * embedded blocks and code fences keep the web editor, which the row opens.
 */
export function notesAreNative(notes: string): boolean {
  if (/^\s*```/m.test(notes)) return false
  if (/^\s*\|.*\|\s*$/m.test(notes)) return false
  if (/!\[[^\]]*\]\(/.test(notes)) return false
  if (/<[a-z][\s\S]*>/i.test(notes)) return false
  return true
}

const page = (id: string, label: string, icon: string, route: string): ShellRowAction => ({ id, label, icon, task: intent('page', [], { route }) })

/**
 * Repeat as a menu (native-repeat D1): the task panel's five presets, the current one marked, Doesn’t
 * repeat, and Custom…, which opens the web task page for the full rule editor. A rule no preset
 * matches marks Custom….
 */
function repeatChoices(task: Task, input: TaskPageInput, route: string): ShellRowAction[] {
  const presets = repeatPresets(task, input.zone, input.dateTime, input.today)
  const current = currentPreset(task, presets)
  return [
    ...presets.map((p): ShellRowAction => ({ id: `repeat:${p.id}`, label: p.label, icon: 'repeat', task: intent('repeat', [task.id], { rule: p.rule }), ...(current === p.id ? { selected: true } : {}) })),
    { id: 'repeat:none', label: t('Doesn’t repeat'), icon: 'x', task: intent('repeat', [task.id]), ...(!task.recurrence ? { selected: true } : {}) },
    { id: 'repeat:custom', label: t('Custom…'), icon: 'pencil', task: intent('page', [], { route }), ...(task.recurrence && !current ? { selected: true } : {}) },
  ]
}

/**
 * Reminder as a menu (native-reminders D1): the task panel's presets before the due time and, with a
 * deadline, before the deadline. A preset the task has is checked, and picking it again removes that
 * reminder; Custom… opens the web task page, where every reminder can be edited.
 */
function reminderChoices(task: Task, list: NonNullable<TaskPageInput['reminderList']>, route: string): ShellRowAction[] {
  const pick = (kind: 'relative' | 'deadline', minutes: number, label: string, icon: string): ShellRowAction => {
    const have = list.find((r) => r.kind === kind && (r.offset_minutes ?? 0) === minutes)
    return have
      ? { id: `remind:${kind}:${minutes}`, label, icon, selected: true, task: intent('unremind', [task.id], { reminder: have.id }) }
      : { id: `remind:${kind}:${minutes}`, label, icon, task: intent('remind', [task.id], { offset: minutes, ...(kind === 'deadline' ? { from: 'deadline' } : {}) }) }
  }
  return [
    ...RELATIVE_PRESETS.map((p) => pick('relative', p.minutes, p.label, 'bell')),
    ...(task.deadline ? DEADLINE_PRESETS.map((p) => pick('deadline', p.minutes, p.label, 'hourglass')) : []),
    { id: 'remind:custom', label: t('Custom…'), icon: 'pencil', task: intent('page', [], { route }) },
  ]
}

/** The page for `task`. A read-only task (a project shared read-only) or a completed one carries no changes. */
export function taskPageView(task: Task, input: TaskPageInput): ShellTaskPage {
  const sheet = taskSheetView(task, input)
  const id = task.id
  const route = routePath({ view: 'task', id })
  const viewer = !!input.readOnly
  const editable = !viewer && !task.completed_at
  const notes = task.description ?? ''
  const row = (r: ShellTaskSheetRow) => r
  const schedule: ShellTaskSheetRow[] = [
    row({ id: 'reminders', label: t('Reminder'), value: input.reminders > 0 ? t('{reminders, plural, one {# reminder} other {# reminders}}', { reminders: input.reminders }) : t('Add a reminder'), ...(editable ? (input.reminderList ? { choices: reminderChoices(task, input.reminderList, route) } : { action: page('reminders', t('Reminder'), 'alarm-clock', route) }) : {}) }),
    row({ id: 'repeat', label: t('Repeat'), value: task.recurrence ? ruleWords(task.recurrence, true) : t('Doesn’t repeat'), ...(editable ? { choices: repeatChoices(task, input, route) } : {}) }),
  ]
  const labels: ShellTaskLabel[] = input.labels.map((l) => { const color = hueHex(l.color); return { name: l.name, ...(color ? { color } : {}) } })
  const details: ShellTaskSheetRow[] = [
    ...sheet.rows.filter((r) => r.id !== 'people'),
    row({ id: 'labels', label: t('Labels'), value: labels.length ? labels.map((l) => l.name).join(', ') : t('Add labels'), ...(editable ? { action: { id: 'labels', label: t('Labels'), icon: 'tag', task: intent('sheet', [id], { sheet: 'labels' }) } } : {}) }),
    ...sheet.rows.filter((r) => r.id === 'people'),
  ]
  const subtasks: ShellTaskSubtask[] = input.subtasks.map((s) => ({
    id: s.id, title: shownTitle(s), done: !!s.completed_at, route: routePath({ view: 'task', id: s.id }),
    ...(viewer ? {} : { toggle: intent(s.completed_at ? 'reopen' : 'complete', [s.id]) }),
  }))
  const done = input.subtasks.filter((s) => s.completed_at).length
  const more: ShellTaskSheetRow[] = [
    { id: 'attachments', label: t('Attachments'), value: input.attachments > 0 ? String(input.attachments) : '', action: page('attachments', t('Attachments'), 'paperclip', route) },
    { id: 'activity', label: t('Activity'), value: input.comments > 0 ? t('{n, plural, one {# comment} other {# comments}}', { n: input.comments }) : '', action: page('activity', t('Activity'), 'message-square', route) },
    { id: 'all', label: t('Add details'), value: '', action: page('all', t('Add details'), 'plus', route) },
  ]
  const menu: ShellRowAction[] = editable
    ? [
        { id: 'duplicate', label: t('Duplicate'), icon: 'copy', task: intent('duplicate', [id]) },
        { id: 'more', label: t('More actions'), icon: 'ellipsis', task: intent('page', [], { route }) },
        { id: 'delete', label: t('Delete'), icon: 'trash-2', destructive: true, task: intent('delete', [id]) },
      ]
    : [{ id: 'more', label: t('More actions'), icon: 'ellipsis', task: intent('page', [], { route }) }]
  return {
    id,
    title: sheet.title,
    done: sheet.done,
    priority: task.priority >= 1 && task.priority <= 4 ? task.priority : 4,
    ...(viewer ? { readOnly: true } : {}),
    route,
    notes,
    notesNative: editable && notesAreNative(notes),
    when: sheet.when,
    picks: editable ? sheet.picks : [],
    ...(editable && sheet.choose ? { choose: sheet.choose } : {}),
    schedule,
    details: editable ? details : details.map(({ action: _a, choices: _c, ...r }) => r),
    labels,
    subtasks,
    more,
    menu,
    words: {
      back: t('Back to the list'), title: t('Title'), notes: t('Add notes…'), schedule: t('Schedule'), details: t('Details'),
      subtasks: t('Subtasks'), ...(subtasks.length ? { progress: t('{done} of {total}', { done, total: subtasks.length }) } : {}),
      addSubtask: t('Add a subtask'), done: t('Done'), menu: t('Task actions'), when: t('Do'),
      undo: t('Undo'), complete: t('Complete task'), reopen: t('Reopen task'),
    },
  }
}
