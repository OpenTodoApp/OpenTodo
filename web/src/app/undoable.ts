// One task's actions with an Undo offer (OpenSpec change ux-overhaul,
// task-list-presentation "Completion feedback", "Single-action undo"): the list,
// the panel and the calendar call these instead of the plain ops, so every
// complete, delete, move, date change and park shows the same toast.
import { assigneeUndoable, peopleUndoable, togglePersonUndoable, waitingOnUndoable, calendarEditUndoable, completeUndoable, deadlineUndoable, doOnUndoable, dueUndoable, estimateUndoable, moveTaskByUndoable, moveTaskUndoable, moveToNewProjectUndoable, moveUndoable, parkUndoable, unparkUndoable, rescheduleUndoable, sectionMoveUndoable, spanUndoable, trashUndoable, type UndoableResult } from '../lib/undoActions'
import { navigate } from './router'
import { addDaysISO, logicalToday, quickChoices } from '../lib/dates'
import type { Step, TaskTarget } from '../lib/move'
import type { DoOnChoice } from '../lib/dayParts'
import type { Person, Task } from '../lib/types'
import type { PersonRole } from '../lib/persons'
import { hideBulkToast, showActionToast, showBulkToast, showUndoToast, TIP_TOAST_MS } from './bulk/toastStore'
import { habitsChoice } from '../lib/habits'
import { peopleEnabled } from '../lib/peoplePrefs'
import { trackAsHabit } from '../lib/habitPrefs'
import { currentUserPrefsRow } from '../lib/localData'
import { habitTipFor, markTipOffered } from '../lib/tips'
import { t } from '../lib/i18n'
import { act } from './actionError'
import { markCompleted, withListTransition, success } from './motion'
import { prepareCompletionSound } from './completionSound'

/**
 * Completes or reopens a task. A completion is written at once; just before, the list
 * learns that the row departs (motion-v2 D2) and the device ticks (D6).
 */
export async function completeWithUndo(id: string, completed: boolean): Promise<void> {
  const cue = prepareCompletionSound(completed)
  if (completed) {
    markCompleted(id)
    success()
  }
  const r = await completeUndoable(id, completed)
  if (r.completed) cue?.()
  if (!r.entry) return
  // A third run of a repeating task offers Track as a habit once (start-guide-discovery D3); Undo stays.
  const series = r.completed ? await habitTipFor(id).catch(() => null) : null
  // A repeating task that moved on names its next date (start-view-key-next-date D3); the history keeps the plain name.
  const label = r.toast ?? r.label
  // A task done with one person offers to say the user was in touch with them today (people-circle-task-extras D1).
  const person = !series && r.completed && peopleEnabled(currentUserPrefsRow()) ? await import('../lib/personActions').then((m) => m.personToHearFrom(id)).catch(() => null) : null
  if (person) return showBulkToast(label, r.entry.id, { ttl: TIP_TOAST_MS, action: { label: t('In touch today'), run: () => act(heardFromTip(person)) } })
  if (!series) return showUndoToast(label, r.entry.id)
  showBulkToast(label, r.entry.id, { ttl: TIP_TOAST_MS, action: { label: t('Track as a habit'), run: () => act(trackHabitFromTip(series)) } })
  void markTipOffered('habit').catch(() => undefined)
}

/** The completion's In touch today: a day in their history, with its own Undo. */
async function heardFromTip(person: Person): Promise<void> {
  hideBulkToast()
  const r = await (await import('../lib/personActions')).heardFrom(person)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** The habit tip's action: the flag, and Habits on while undecided, as the repeat editor's switch writes them. */
async function trackHabitFromTip(series: Task): Promise<void> {
  await trackAsHabit(series, true, habitsChoice(currentUserPrefsRow()))
  hideBulkToast()
  showActionToast(t('Tracked as a habit'))
}

// The rest move one row out of a list or to another place in it: the rows that stay
// slide to their new places (task-list-presentation "List reflow", motion-v2 D4).
export async function deleteWithUndo(id: string): Promise<void> {
  const r = await withListTransition(1, () => trashUndoable(id))
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Returns the id to follow (a copy when the move crosses sharing scopes). */
export async function moveWithUndo(id: string, projectId: string | null, targetName: string, toWorkspace?: string): Promise<string> {
  const r = await withListTransition(1, () => moveUndoable(id, projectId, targetName, Date.now(), toWorkspace))
  if (r.entry) showUndoToast(r.label, r.entry.id)
  // A repeating task already without a project keeps its date; the toast says so (inbox-drop-unplaces D2).
  else if (r.label) showActionToast(r.label)
  return r.newId
}

/** Tasks into a new project named as typed (move-to-new-project): one step with Undo, which removes the project too. */
export async function moveToNewProjectWithUndo(ids: readonly string[], name: string): Promise<string | undefined> {
  const r = await withListTransition(ids.length, () => moveToNewProjectUndoable(ids, name))
  if (r.entry) showUndoToast(r.label, r.entry.id)
  return r.projectId
}

/** A date the change could not keep (a series onto its own record, #1971): the reason replaces the last offer, with no Undo. */
function refuse(label: string): void {
  hideBulkToast()
  showActionToast(label)
}

async function moveLateOccurrence(task: Pick<Task, 'id' | 'recurrence' | 'completed_at' | 'deleted_at' | 'due'>, due: NonNullable<Task['due']>, today: string) {
  if (!task.recurrence || task.completed_at || task.deleted_at || !task.due || task.due.date >= today) return null
  const [{ seriesRule }, { actsOnFuture }, { actOnOccurrenceUndoable }] = await Promise.all([import('../lib/recurring'), import('../lib/seriesPlan'), import('../lib/occurrenceActions')])
  if (!actsOnFuture(seriesRule(task as Task))) return null
  return actOnOccurrenceUndoable(task.id, null, { kind: 'move', due }, { today })
}

/** A date picked from the row keeps the time and brings back a parked task. */
export async function scheduleRowUndoable(task: Task, date: string): Promise<UndoableResult> {
  const due = { ...task.due, date }
  if (task.start === 'someday') return calendarEditUndoable(task.id, { due, start: null })
  return await moveLateOccurrence(task, due, logicalToday()) ?? calendarEditUndoable(task.id, { due })
}

export function quickScheduleUndoable(task: Task, choice: 'today' | 'tomorrow' | 'next-week') {
  const today = logicalToday()
  const date = choice === 'today' ? today : choice === 'tomorrow' ? addDaysISO(today, 1)
    : quickChoices('start', today).find((c) => c.id === 'next-week')?.date ?? addDaysISO(today, 7)
  return scheduleRowUndoable(task, date)
}

/**
 * A new day for a series that repeats on calendar dates and is overdue (GitHub issue 3650):
 * only the late occurrence moves, so the series keeps its dates. False when the task is not
 * such a series, or its occurrence cannot move; the caller then writes the due as usual.
 */
export async function moveLateOccurrenceWithUndo(task: Pick<Task, 'id' | 'recurrence' | 'completed_at' | 'deleted_at' | 'due'>, due: NonNullable<Task['due']>, today: string): Promise<boolean> {
  const r = await moveLateOccurrence(task, due, today)
  if (!r) return false
  if (r.entry) showUndoToast(r.label, r.entry.id)
  return true
}

export async function setDueWithUndo(id: string, due: Task['due']): Promise<void> {
  const r = await withListTransition(1, () => dueUndoable(id, due))
  if (r.refused) refuse(r.label)
  else if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A choice of the Do on time of day row, or a typed date with a time (when-picker D2): one batch with Undo. */
export async function doOnWithUndo(id: string, choice: DoOnChoice, zone?: string): Promise<void> {
  const r = await withListTransition(1, () => doOnUndoable(id, choice, zone))
  if (r.refused) refuse(r.label)
  else if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A calendar block's new start with the estimate that keeps its end, as one change. */
export async function rescheduleWithUndo(id: string, due: NonNullable<Task['due']>, estimate: number): Promise<void> {
  const r = await rescheduleUndoable(id, due, estimate)
  if (r.refused) refuse(r.label)
  else if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Set or remove one task's deadline in the When editor, with Undo, like its due date beside it. */
export async function deadlineWithUndo(id: string, deadline: string | null): Promise<void> {
  const r = await deadlineUndoable(id, deadline)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Assign one task, or with null unassign it, with Undo: in Assigned to me the row leaves the list. */
export async function assigneeWithUndo(id: string, assignee: string | null): Promise<void> {
  const r = await assigneeUndoable(id, assignee)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A task's people (multiple-assignees): the assignee and the co-assignees as one change with Undo. */
export async function peopleWithUndo(id: string, people: readonly string[]): Promise<void> {
  const r = await peopleUndoable(id, people)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Wait on someone outside the app (people-outside-the-app D2), or with null stop, as one change with Undo. */
export async function waitingOnWithUndo(id: string, name: string | null): Promise<void> {
  const r = await waitingOnUndoable(id, name)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** The task waits on somebody new, who is saved in People too (#3911); the code loads on use. */
export async function waitOnNewPersonWithUndo(id: string, name: string): Promise<void> {
  const { waitOnNewPerson } = await import('../lib/personActions')
  const r = await waitOnNewPerson(id, name)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** The task waits on a person the user keeps (OpenSpec change people): the name, and the link that says which one. */
export async function waitingOnPersonWithUndo(id: string, person: Person): Promise<void> {
  await personRoleWithUndo(id, person, 'waiting')
}

/** Links a task to a person of People, or with null takes it off them; the code loads on use. */
export async function personRoleWithUndo(id: string, person: Person, role: PersonRole | null): Promise<void> {
  const { setPersonRole } = await import('../lib/personActions')
  const r = await setPersonRole(id, person, role)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A person picked in the people picker (multiple-assignees): added, or taken off; null clears everyone. */
export async function togglePersonWithUndo(id: string, person: string | null): Promise<void> {
  const r = await togglePersonUndoable(id, person)
  if (r?.entry) showUndoToast(r.label, r.entry.id)
}

/** A calendar block's new length (its lower edge), as one change with Undo, like the block's other edits. */
export async function estimateWithUndo(id: string, minutes: number): Promise<void> {
  const r = await estimateUndoable(id, minutes)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A span's new range, or a task made a span (multi-day-tasks D4), as one change with Undo. */
export async function spanWithUndo(id: string, patch: Pick<Partial<Task>, 'start' | 'due' | 'span'>): Promise<void> {
  const r = await spanUndoable(id, patch)
  if (r.refused) refuse(r.label)
  else if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A bar dragged in the timeline: its new dates as one change with Undo, like a drop on a calendar day. */
export async function calendarEditWithUndo(id: string, patch: Partial<Task>): Promise<void> {
  const r = await calendarEditUndoable(id, patch)
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

export async function parkWithUndo(id: string): Promise<void> {
  const r = await withListTransition(1, () => parkUndoable(id))
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Bring a parked task back from Someday, with Undo (#3503). */
export async function unparkWithUndo(id: string): Promise<void> {
  const r = await withListTransition(1, () => unparkUndoable(id))
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** One row dragged among rows or onto a section heading (undo-coverage): the row travels, then the toast offers Undo. */
export async function moveRowWithUndo(id: string, target: TaskTarget, label?: string): Promise<boolean> {
  const r = await withListTransition(1, () => moveTaskUndoable(id, target, label))
  if (r?.entry) showUndoToast(r.label, r.entry.id)
  return r !== null
}

/** A keyboard move of one row (Alt+arrows, the row menu's Move items, Vim); false at the list's edge. */
export async function stepRowWithUndo(id: string, step: Step): Promise<boolean> {
  const r = await withListTransition(1, () => moveTaskByUndoable(id, step))
  if (r?.entry) showUndoToast(r.label, r.entry.id)
  return r !== null
}

/** A task moved to a section, or with null to No section (a board column, the section picker), with Undo. */
export async function sectionMoveWithUndo(id: string, sectionId: string | null, sectionName: string): Promise<void> {
  const r = await withListTransition(1, () => sectionMoveUndoable(id, sectionId, sectionName))
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** Deleting a section, a label or a custom field, or merging labels, after its confirmation: one step with Undo. */
export async function withUndoToast(run: Promise<UndoableResult>): Promise<void> {
  const r = await run
  if (r.entry) showUndoToast(r.label, r.entry.id)
}

/** A task with subtasks turned into a project (#1499), with Undo; the project opens. */
export async function taskToProjectWithUndo(id: string): Promise<void> {
  // Loaded with the first use: the menu item itself is on first load (web/bundle-budget.json).
  const r = await (await import('../lib/taskToProject')).taskToProjectUndoable(id)
  if (!r.entry || !r.projectId) return
  showUndoToast(r.label, r.entry.id)
  navigate({ view: 'project', id: r.projectId })
}
