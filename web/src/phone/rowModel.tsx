// A task as a phone row (OpenSpec change phone-ui-trial, "Phone task rows"): the
// words of its one line of facts, from the functions the desktop row and the task
// page read (`describeDue`, the subtask progress, the project), in a fixed order:
// when, deadline, waiting on, subtasks, repeat, project, workspace (a view's opt-in), labels. At most four. The list's Show on rows can
// leave out the date, the project and the labels (OpenSpec change phone-row-labels).
import { addDaysISO, describeDeadline, describeDue, formatDate, localDueOf } from '../lib/dates'
import type { ResolvedDateTime } from '../lib/dates'
import { t } from '../lib/i18n'
import type { ListRow } from '../lib/listGroups'
import type { Progress } from '../lib/subtasks'
import type { Label, Project, RowProperty, Task, Workspace } from '../lib/types'
import { workspaceLabel } from '../lib/workspaces'
import { ruleWords } from '../lib/recurrenceWords'
import { ProjectMark } from '../app/ProjectMark'
import { WorkspaceMark } from '../app/WorkspaceMark'
import { shortAddresses } from '../lib/shortAddress'
import { waitingFor, waitingLabel, waitingWords } from '../lib/waiting'
import { MAX_ROW_FACTS, type PhoneRowFact, type PhoneRowModel } from './components/PhoneRow'

/** The title as shown: an encrypted title that cannot be read, or none, reads Untitled. */
export function shownTitle(task: Pick<Task, 'title' | '_e2ee'>): string {
  return task._e2ee?.raw?.title || !task.title ? t('Untitled') : task.title
}

/** What one row's facts are read from: the day, and the task's own project and subtask progress. */
export interface FactsOf {
  today: string
  zone?: string
  dateTime?: ResolvedDateTime
  project?: Project
  progress?: Progress
  /** The task's labels, resolved; deleted ones are left out. */
  labels?: readonly Label[]
  /** The label whose page is open: its name is left out. */
  omitLabel?: string
  /** The properties the list's Show on rows hides. */
  hidden?: readonly RowProperty[]
  /** The task's workspace, given only where a view's Show on rows turns Workspace on (row-workspace-chip). */
  workspace?: Workspace
  /** The account shows deadlines as dates (deadline-dates) instead of the countdown. */
  deadlineDates?: boolean
  /** The list is the page of whom its tasks wait on: a row says how long, not the name again (people D6). */
  waitingOnThem?: boolean
  /** Keeps every fact, not the row's first four: a native Detailed row shows them all (native-row-details D2). */
  all?: boolean
}

/** The facts of one task, for a row that is given its project and progress (the list's rows, phone-lists D4). */
export function factsOf(task: Task, implied: ListRow['implied'], of: FactsOf): PhoneRowFact[] {
  const facts: PhoneRowFact[] = []
  const hides = (p: RowProperty) => !!of.hidden?.includes(p)
  const due = hides('date') ? null : describeDue(task.due ?? null, of.today, of.zone, of.dateTime)
  if (due) {
    // Under a heading that names the day, the time alone; a task of another day keeps its day.
    const sameDay = !!implied?.date && due.tone === 'today'
    // The day before today is Yesterday, as tomorrow is Tomorrow (phone-calm D7).
    const yesterday = due.date === addDaysISO(of.today, -1)
    const text = sameDay ? due.time : yesterday ? [t('Yesterday'), due.time].filter(Boolean).join(' ') : due.label
    if (text) facts.push({ id: 'due', text, tone: due.tone === 'overdue' ? 'danger' : due.tone === 'today' ? 'accent' : undefined })
  }
  // The deadline, as the desktop row says it: the countdown, or the date with deadlines as dates (phone-row-deadline D1).
  const deadline = task.completed_at || hides('deadline') ? null : describeDeadline(task.deadline, of.today, task.due ? localDueOf(task.due, of.zone).date : null)
  if (deadline) {
    const text = of.deadlineDates ? formatDate(task.deadline!, 'compact', of.dateTime, of.today) : deadline.label
    facts.push({ id: 'deadline', text, icon: 'hourglass', label: t('Deadline {date}, {label}', { date: formatDate(task.deadline!, 'long', of.dateTime, of.today), label: deadline.label }), tone: deadline.tone === 'overdue' ? 'danger' : undefined })
  }
  // Someone outside the app it waits on, and how long (people-outside-the-app D3); native rows read the same fact.
  const waiting = task.completed_at || hides('assignee') ? null : waitingWords(task, of.today)
  if (waiting) facts.push({ id: 'waiting', text: of.waitingOnThem ? waitingFor(task, of.today) : waiting, icon: of.waitingOnThem ? 'hourglass' : 'user-round', label: waitingLabel(task, of.today) ?? waiting })
  const sub = of.progress
  if (sub && sub.total > 0) facts.push({ id: 'subtasks', text: `${sub.done}/${sub.total}`, icon: 'list-checks' })
  // The rule in the interface language, as the task's details write it (#1541); the stored rule stays English.
  if (task.recurrence) facts.push({ id: 'repeat', text: ruleWords(task.recurrence, true), icon: 'repeat' })
  if (of.project && !implied?.project && !hides('project')) facts.push({ id: 'project', text: of.project.name, mark: <ProjectMark project={of.project} /> })
  if (of.workspace) facts.push({ id: 'workspace', text: workspaceLabel(of.workspace.name, of.workspace.default), mark: <WorkspaceMark workspace={of.workspace} size={16} /> })
  const names = hides('labels') ? [] : (of.labels ?? []).filter((l) => l.id !== of.omitLabel && !l.deleted_at).map((l) => l.name)
  if (names.length) facts.push({ id: 'labels', text: names.join(', '), icon: 'tag' })
  return of.all ? facts : facts.slice(0, MAX_ROW_FACTS)
}

/** A task as the phone row draws it. */
export function rowOf(task: Task, implied: ListRow['implied'], of: FactsOf): PhoneRowModel {
  // A web address in the title reads short, as on the desktop row (inbox-row-polish D3).
  const shown = shownTitle(task)
  const short = shown === task.title ? shortAddresses(shown) : { text: shown, shortened: false }
  return { id: task.id, title: short.text, ...(short.shortened ? { fullTitle: task.title } : {}), done: !!task.completed_at, ...(task.completed_at && task.skipped ? { wontDo: true } : {}), priority: (task.priority >= 1 && task.priority <= 4 ? task.priority : 4) as 1 | 2 | 3 | 4, facts: factsOf(task, implied, of) }
}
