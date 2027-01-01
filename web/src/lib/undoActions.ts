// Single-action undo (OpenSpec change ux-overhaul, task-list-presentation
// "Completion feedback" and "Single-action undo"): completing, deleting, moving,
// rescheduling and parking one task are applied as one undoable batch, the same
// way bulk actions are (bulk-edit D5). The inverse is stored with the clocks each
// field got; undo writes ordinary ops, locally first, so it works offline and
// every device converges by last-writer-wins.
import { bulkLabel, planComplete, planLabels, planMove, planPriority, planReopen, planTrash, readTicked, repeatingStays, staysScheduled, staysScheduledLabel, toProposed, unschedulePatch } from './bulk'
import { db, type AssistantUndo } from './db'
import { describeDue, formatDate, logicalToday } from './dates'
import { planSkip, seriesRule } from './recurring'
import { duePatch, refusedSeries, seriesDateRefusal, withNotMoved } from './seriesDates'
import { lineageRows } from './lineageRows'
import { editRedirected, getDeviceId, keepsSubtasksNow, liveSubtree, parkTask, planParentsCompleted, pastScopeActive, planProject, planRecurrence, planReminders, planTask, planTaskEdit, planTaskParent, setRecurrence, trackingStops, updateTask, withStartTime, type Change } from './ops'
import type { ReminderPhrase } from './nlp'
import { assignableIn, currentUserId, memberName, membershipMap, scopeOf } from './sharing'
import type { FilterContext } from './filter'
import { planRule, ruleParts, type RuleNames } from './rules'
import type { Due, Membership, Project, Task, View } from './types'
import { applyBatch } from './undo'
import type { ProposedChange } from './assistantTypes'
import { compileView, overdueInToday } from './views'
import { currentLanguage, t } from './i18n'
import { uuid } from './ids'
import { linkChanges } from './linkAttachment'
import { originOf } from './taskOrigin'
import { labelKey } from './labels'
import { descendants } from './tree'
import { dayPartFields, dayPartName, dayPartOf, doOnPatch, partDropPatch, type DayPart, type DoOnChoice } from './dayParts'
import { energyName, type Energy } from './energy'
import { isRequest, isRequestStatus, requestStatusName, type RequestStatus } from './requests'
import { sectorPatch } from './sectorWrites'
import { dayDropPatch, planDayDrop } from './dayDrop'
import { planSortProjects, planTaskMove, planTaskStep, planTasksMove, type Step, type TaskTarget } from './move'
import { planDeleteSection, planMoveSection, planTaskToSection } from './sections'
import { planDeleteLabel, planMergeLabels } from './labels'
import { replanChanges, type ReplanProposal, type UnfitChoice } from './replan'
import { keepWorkspaceFor, Partition, readWorkspaceState, workspaceIdFor } from './workspaces'
import { resettable } from './moduleState'
import type { NextChoice } from './method/rules'
import { shortAddresses } from './shortAddress'
import { taskPeople, waitingOn, WAITING_NAME_MAX } from './people'

export interface UndoableResult {
  /** The undo entry (null when nothing changed). */
  entry: AssistantUndo | null
  /** What the toast says. */
  label: string
}

/** A title or name inside a step's name: cut to 50 characters, ending in "…", as the assistant names the same change. */
const clip = (s: string) => (s.length > 50 ? s.slice(0, 49) + '…' : s)

/**
 * The step of one task's tick, named after the task (toast-names-task): its title as its row
 * shows it, cut so the verb stays in sight; a title this device cannot decrypt is never shown.
 */
function tickLabel(task: Task, completed: boolean): string {
  const title = (!task._e2ee?.raw?.title && clip(shortAddresses(task.title.trim()).text)) || t('Untitled')
  return completed ? t('“{title}” completed', { title }) : t('“{title}” reopened', { title })
}

/** Apply changes as one step of undo history, labelled for the toast. */
export async function apply(changes: Change[], label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch(await toProposed(changes, await membershipMap()), { source: 'action', label })
  return { entry, label }
}

/**
 * Apply date changes without those that would put a series on one of its own records
 * (series-move-onto-exception, #1971): the label counts them as not moved, and a single
 * refused change says why.
 */
async function applyDates(changes: Change[], all: Task[], label: (n: number) => string): Promise<UndoableResult & { refused?: true }> {
  const kept = refusedSeries(changes, all)
  if (!kept.refused) return apply(changes, label(changes.length))
  if (kept.changes.length) return apply(kept.changes, withNotMoved(label(kept.changes.length), kept.refused))
  const only = changes.length === 1 ? await seriesDateRefusal(changes[0].entityId, changes[0].patch.due as Due) : null
  return { entry: null, label: only ?? withNotMoved('', kept.refused), refused: true }
}

/**
 * Choose an open task as its project's next action (OpenSpec change choose-next-action):
 * one undoable edit that clears a Someday or later start and, when the next action comes
 * before it, puts it just above that task in that task's section.
 */
export async function chooseNextActionUndoable(choice: NextChoice, label: string): Promise<UndoableResult> {
  const patch: Partial<Task> = {}
  if (choice.clearStart) patch.start = null
  if (choice.moveTo) {
    patch.position = choice.moveTo.position
    if (choice.toSection !== null) patch.section_id = choice.moveTo.section_id
  }
  if (!Object.keys(patch).length) return { entry: null, label }
  return apply([{ entity: 'task', entityId: choice.id, patch }], label)
}

/** Complete (subtree, or a series rolling forward) or reopen one task. */
/**
 * The completion toast of a repeating task that moved on (start-view-key-next-date D3): the label
 * with the series' new due in a row's words; undefined when the batch moved no series.
 */
function nextDateToast(task: Task, changes: readonly Change[], label: string, today: string): string | undefined {
  if (!seriesRule(task)) return undefined
  const due = changes.find((c) => c.entity === 'task' && c.entityId === task.id && c.patch.due)?.patch.due as Due | undefined
  const when = due ? describeDue(due, today)?.label : undefined
  return when ? t('{done}. Next: {when}', { done: label, when }) : undefined
}

export async function completeUndoable(id: string, completed: boolean, opts: { now?: number; today?: string } = {}): Promise<UndoableResult & { completed?: boolean; toast?: string }> {
  // A plain task needs only its subtree; a series plans its roll over every task
  // (its occurrence records). Reading all 10,000 tasks of a large account for every
  // tick queued the next writes behind it (list-rendering-at-scale).
  const own = await db.tasks.get(id)
  const { tasks, all } = own && !own.deleted_at && !seriesRule(own)
    ? await liveSubtree(id).then((rows) => ({ tasks: [own], all: rows }))
    : await readTicked([id])
  const task = tasks[0]
  if (!task) return { entry: null, label: '' }
  const now = opts.now ?? Date.now()
  // Completing an overdue habit from a list, the panel or a key is its check-in (#3564):
  // today gets the record, not the day it fell behind on. Loaded only for a habit.
  if (completed && task.habit && !task.completed_at) {
    const { isOverdueToday, planOverdueCheckIn } = await import('./habitActions')
    const today = opts.today ?? logicalToday()
    const overdue = isOverdueToday(task, today) ? planOverdueCheckIn(task, await lineageRows(id), false, now, today) : null
    if (overdue) {
      const result = await apply([...overdue, ...await trackingStops(id, now)], tickLabel(task, completed))
      return { ...result, completed: !!result.entry }
    }
  }
  const changes = completed ? planComplete([task], all, now, opts.today ?? logicalToday(), await membershipMap(), await keepsSubtasksNow()) : planReopen([task])
  // Completing ends the person's running entry on the task in the same step (time-tracking "Complete stops tracking").
  if (completed && !task.completed_at) changes.push(...await planParentsCompleted(changes, now), ...await trackingStops(id, now))
  const result = await apply(changes, tickLabel(task, completed))
  const done = completed && !task.completed_at && !!result.entry
  const toast = done ? nextDateToast(task, changes, result.label, opts.today ?? logicalToday()) : undefined
  return { ...result, completed: done, ...(toast ? { toast } : {}) }
}

/** Whether two field values are the same: an object (a due, a location) compared with its keys in one order. */
function sameValue(a: unknown, b: unknown): boolean {
  const key = (v: unknown) => JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y))) : v ?? null)
  return key(a) === key(b)
}

/** The fields of `patch` that differ from `task`. */
function changedFields<T extends Partial<Task>>(task: Task, patch: T): T {
  return Object.fromEntries(Object.entries(patch).filter(([k, v]) => !sameValue((task as unknown as Record<string, unknown>)[k], v))) as T
}

/** Whether the series edit `patch` (as updateTask writes it) also writes past records under Also past ones. */
async function reachesPast(task: Task, patch: Record<string, unknown>): Promise<boolean> {
  if (!pastScopeActive(task.id)) return false
  const [{ planPast }, { lineageRows }] = await Promise.all([import('./seriesPast'), import('./lineageRows')])
  return planPast(task, patch, await lineageRows(task.id)).length > 0
}

/**
 * A repeating task's edit of all its occurrences as one step (OpenSpec change undo-series-edits):
 * the changes updateTask plans, the series and the open records still holding the previous value,
 * applied as one batch, so Undo takes them all back and leaves every other record alone. A field
 * already at that value is left out, and nothing at all records nothing. This and following (which
 * splits the series and has no Undo) and an Also past ones edit that writes past records (which
 * records its own step) go through updateTask as before.
 */
async function seriesEditUndoable(id: string, patch: Partial<Task>, label: string, also: Change[] = []): Promise<UndoableResult> {
  const none = { entry: null, label: '' }
  const task = await db.tasks.get(id)
  const planned = task && !editRedirected(id) ? await planTaskEdit(id, patch) : null
  if (!task || !planned || await reachesPast(task, planned[0].patch)) {
    await updateTask(id, patch)
    return also.length ? apply(also, label) : none
  }
  const changed = changedFields(task, patch)
  if (!Object.keys(changed).length) return also.length ? apply(also, label) : none
  const changes = await planTaskEdit(id, changed)
  return changes ? apply([...changes, ...also], label) : none
}

/**
 * Set a task's repeat rule, or with null stop it, as one step named "Task updated" (undo-series-edits):
 * the patch setRecurrence plans. Undo restores the previous rule (and no date when the change set
 * the first one); the records the old rule made are left as they are. This and following, and a new
 * rule that Also past ones writes to past records, go through setRecurrence as before.
 */
export async function recurrenceUndoable(id: string, input: string | null, opts: { today?: string } = {}): Promise<Awaited<ReturnType<typeof setRecurrence>> | { ok: true; rule: string | null; entry: UndoableResult['entry']; label: string }> {
  const task = await db.tasks.get(id)
  if (!task || editRedirected(id)) return setRecurrence(id, input, opts)
  const plan = planRecurrence(task, input, opts)
  if (!plan.ok) return plan
  if (plan.patch && plan.rule !== null && await reachesPast(task, plan.patch)) return setRecurrence(id, input, opts)
  // The step's entry and label: the native task page's toast offers its Undo (native-repeat D2).
  if (plan.patch) {
    const r = await apply([{ entity: 'task', entityId: id, patch: plan.patch }], t('Task updated'))
    return { ok: true, rule: plan.rule, entry: r.entry, label: r.label }
  }
  return { ok: true, rule: plan.rule }
}

/**
 * One task's fields that updateTask writes as they are (no date, start or project rules), as
 * one step of undo history (OpenSpec change undo-estimate). Planned from the one row; a field
 * already at that value is left out and nothing at all records nothing. A repeating task's edit
 * carries to its series as one step (seriesEditUndoable). `also` holds other entities' changes of
 * the same step (a person's link, people D2).
 */
export async function plainEditUndoable(id: string, patch: Partial<Task>, label: string, also: Change[] = []): Promise<UndoableResult> {
  const task = await db.tasks.get(id)
  if (!task) {
    await updateTask(id, patch)
    return { entry: null, label: '' }
  }
  if (task.recurrence) return seriesEditUndoable(id, patch, label, also)
  const changed = changedFields(task, patch)
  const own: Change[] = Object.keys(changed).length ? [{ entity: 'task', entityId: id, patch: changed }] : []
  return own.length || also.length ? apply([...own, ...also], label) : { entry: null, label: '' }
}

/** Set or with null clear one task's location, as one step of undo history (OpenSpec change undo-panel-extras). */
export function locationUndoable(id: string, location: Task['location'] | null): Promise<UndoableResult> {
  return plainEditUndoable(id, { location }, location ? t('Task updated') : t('Location removed'))
}

/** Remove one task's origin (the task panel's Remove origin), as one step of undo history (undo-panel-extras). */
export function originRemovedUndoable(id: string): Promise<UndoableResult> {
  return plainEditUndoable(id, { origin: null }, t('Task updated'))
}

/** Remove the origin of every ticked task that has one (import-origin-quiet D2): one batch, one Undo. */
export async function originsRemovedUndoable(ids: readonly string[]): Promise<UndoableResult> {
  const { tasks } = await readTicked(ids)
  const changes: Change[] = tasks.filter((task) => task.origin).map((task) => ({ entity: 'task', entityId: task.id, patch: { origin: null } }))
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, t('{n, plural, one {# task changed} other {# tasks changed}}', { n: changes.length }))
}

/**
 * A date move from the keyboard (Month, Plan, Day and Week, a span's ends), in the timeline
 * (keys and drags), the phone's Schedule sheet or the task panel's Start, Multi-day and zone
 * controls, as one step of undo history named "Rescheduled", or for a length key that changes
 * only the estimate "Estimate {to} min" (OpenSpec changes undo-calendar-moves, undo-row-schedule,
 * undo-start-zone). The patch is already in the task's own zone. A field already at that value
 * is left out, and nothing at all records nothing. A date on a parked task takes it out of Someday
 * in the same step, as updateTask does. A repeating task's move carries to its series as one step
 * (seriesEditUndoable).
 */
export async function calendarEditUndoable(id: string, patch: Partial<Task>): Promise<UndoableResult> {
  const task = await db.tasks.get(id)
  if (!task) {
    await updateTask(id, patch)
    return { entry: null, label: '' }
  }
  const changed = changedFields(task, patch)
  // The Day and Week length keys change only the estimate: named as the panel's estimate step.
  const minutes = changed.estimate_minutes
  const label = Object.keys(changed).length === 1 && minutes !== undefined
    ? (minutes ? t('Estimate {to} min', { to: String(minutes) }) : t('Estimate removed'))
    : t('Rescheduled')
  if (task.recurrence) return seriesEditUndoable(id, patch, label)
  if (!Object.keys(changed).length) return { entry: null, label: '' }
  if (changed.due && !('start' in patch) && task.start === 'someday') changed.start = null
  return apply([{ entity: 'task', entityId: id, patch: withStartTime(task, changed) }], label)
}

/** Rename one task, as one step of undo history named with both titles (OpenSpec change undo-rename). */
export async function titleUndoable(id: string, title: string): Promise<UndoableResult> {
  const from = (await db.tasks.get(id))?.title ?? ''
  return plainEditUndoable(id, { title }, t('Renamed “{from}” → “{to}”', { from: clip(from), to: clip(title) }))
}

/**
 * Make one task a subtask of another, or with null a top-level task (Tab and Shift-Tab in a list,
 * the task panel's Parent task), as one step of undo history named "Subtask of “{task}”" or, at the
 * top level, "Task updated" (OpenSpec change undo-indent). The same parent records nothing; a parent
 * that is the task, one of its subtasks or in another project throws (planTaskParent). A
 * repeating task records its step too: its parent is its own and is not carried to the series.
 */
export async function parentUndoable(id: string, parentId: string | null): Promise<UndoableResult> {
  const change = await planTaskParent(id, parentId)
  if (!change) return { entry: null, label: '' }
  const parent = parentId ? await db.tasks.get(parentId) : null
  const title = parent?.title ?? ''
  return apply([change], parent ? t('Subtask of “{task}”', { task: clip(title) }) : t('Task updated'))
}

/**
 * One project's name, colour or icon, as one step of undo history named `label` (OpenSpec change
 * undo-project-appearance). A field already at that value is left out; nothing at all records nothing.
 */
export async function projectEditUndoable(id: string, patch: Partial<Pick<Project, 'name' | 'color' | 'icon'>>, label: string): Promise<UndoableResult> {
  const project = await db.projects.get(id)
  if (!project || project.deleted_at) return { entry: null, label: '' }
  const changed = Object.fromEntries(Object.entries(patch).filter(([k, v]) => !sameValue((project as unknown as Record<string, unknown>)[k], v)))
  if (!Object.keys(changed).length) return { entry: null, label: '' }
  return apply([{ entity: 'project', entityId: id, patch: changed }], label)
}

/** Rename one project, as one step named with both names, as a task's rename is (undo-project-appearance). */
export async function projectRenameUndoable(id: string, name: string): Promise<UndoableResult> {
  const from = (await db.projects.get(id))?.name ?? ''
  return projectEditUndoable(id, { name }, t('Renamed “{from}” → “{to}”', { from: clip(from), to: clip(name) }))
}

/**
 * Skip a repeating task's current occurrence: the series moves to the next date, and a habit also
 * gets its occurrence record marked skipped. One step of undo history named "Occurrence skipped",
 * or "Day skipped" for a habit as the calendar's skip is (OpenSpec change undo-skip). Undo never
 * trashes the habit's record: it writes back the untouched open occurrence on its date, as
 * actOnOccurrenceUndoable does (series-exceptions D3). Skips run one after the other, so a key
 * held down plans each from the last one's result. False, with nothing written, when there is no
 * occurrence to skip.
 */
export function skipOccurrence(id: string, opts: { now?: number; today?: string } = {}): Promise<boolean> {
  const run = () => skipNow(id, opts)
  const next = skipQueue.then(run, run)
  skipQueue = next.catch(() => undefined)
  return next
}
let skipQueue: Promise<unknown> = Promise.resolve()
resettable('undoActions', () => { skipQueue = Promise.resolve() })

async function skipNow(id: string, opts: { now?: number; today?: string }): Promise<boolean> {
  const series = await db.tasks.get(id)
  const rule = seriesRule(series)
  const changes = series && rule ? planSkip(series, rule, opts.now ?? Date.now(), opts.today ?? logicalToday(), await lineageRows(id)) : null
  if (!series || !changes) return false
  await getDeviceId()
  const proposed: ProposedChange[] = []
  for (const c of changes) {
    const local = (await db.tasks.get(c.entityId)) as unknown as Record<string, unknown> | undefined
    // A new record's undo state is the open occurrence: its own fields, not completed, not skipped.
    const from = local ?? { ...c.patch, completed_at: null, skipped: false }
    proposed.push({ entity: c.entity, entityId: c.entityId, patch: c.patch, base: Object.fromEntries(Object.keys(c.patch).map((f) => [f, from[f] ?? null])) })
  }
  await applyBatch(proposed, { source: 'action', label: series.habit ? t('Day skipped') : t('Occurrence skipped') })
  return true
}

/** Set (or with null remove) one task's estimate in minutes, as one step of undo history. */
export function estimateUndoable(id: string, minutes: number | null): Promise<UndoableResult> {
  return plainEditUndoable(id, { estimate_minutes: minutes }, minutes ? t('Estimate {to} min', { to: String(minutes) }) : t('Estimate removed'))
}

/**
 * Set one task's priority as one step of undo history (OpenSpec change undo-priority): the bulk
 * action's plan and words for one task, no toast. A task already at that priority records nothing.
 * A repeating task is written as before, through updateTask.
 */
export async function priorityUndoable(id: string, priority: Task['priority']): Promise<void> {
  const task = await db.tasks.get(id)
  if (!task) return
  // A series' edit carries to its open records and follows the panel's scope (undo-series-edits).
  if (task.recurrence) {
    await seriesEditUndoable(id, { priority }, bulkLabel({ kind: 'priority', priority }, 1))
    return
  }
  // The one row, not readTicked's whole table: a key press stays cheap on a large account.
  const changes = planPriority([task], priority)
  if (changes.length) await apply(changes, bulkLabel({ kind: 'priority', priority }, 1))
}

/** Set (or with null remove) one task's deadline, as one step of undo history (OpenSpec change undo-deadline). */
export function deadlineUndoable(id: string, deadline: string | null): Promise<UndoableResult> {
  return plainEditUndoable(id, { deadline }, deadline ? t('Deadline {date}', { date: formatDate(deadline, 'long') }) : t('Deadline removed'))
}

/**
 * Assign one task to a member, or with null unassign it, as one step of undo history (OpenSpec
 * change undo-assignee). The step is named with the member's name, or "you" for the person.
 */
export async function assigneeUndoable(id: string, assignee: string | null): Promise<UndoableResult> {
  return plainEditUndoable(id, { assignee_id: assignee, ...NOT_WAITING }, await assigneeLabel(assignee, await membershipMap()))
}

/** Writing a task's people ends waiting on someone outside the app (people-outside-the-app D2); unchanged fields are dropped. */
export const NOT_WAITING = { waiting_on: '', waiting_since: null } as const

/**
 * Wait on someone outside the app (OpenSpec change people-outside-the-app, design D2):
 * the name, today as the day it started, and no members, in one step of undo history;
 * null stops waiting. The name is trimmed and cut to WAITING_NAME_MAX characters. A saved
 * person picked for it brings their link, in the same step (`also`, people D2).
 */
export async function waitingOnUndoable(id: string, name: string | null, today = logicalToday(), also: Change[] = []): Promise<UndoableResult> {
  const shown = (name ?? '').trim().slice(0, WAITING_NAME_MAX)
  if (!shown) return plainEditUndoable(id, NOT_WAITING, t('Not waiting on anyone'))
  const task = await db.tasks.get(id)
  const same = task && waitingOn(task)?.toLocaleLowerCase() === shown.toLocaleLowerCase()
  return plainEditUndoable(id, { assignee_id: null, co_assignees: [], waiting_on: shown, waiting_since: same ? task.waiting_since ?? today : today }, t('Waiting on {name}', { name: shown }), also)
}

/**
 * Set a task's people (OpenSpec change multiple-assignees): the first is the assignee,
 * the rest the co-assignees, both written in one step of undo history, named with
 * everyone's names ("you" for the person).
 */
export async function peopleUndoable(id: string, people: readonly string[]): Promise<UndoableResult> {
  const memberships = await membershipMap()
  const me = await currentUserId()
  const label = people.length < 2 ? await assigneeLabel(people[0] ?? null, memberships)
    : t('Assigned to {name}', { name: people.map((p) => (p === me ? t('You') : memberName(p, memberships) ?? t('Former member'))).join(', ') })
  return plainEditUndoable(id, { assignee_id: people[0] ?? null, co_assignees: people.slice(1), ...NOT_WAITING }, label)
}

/**
 * Add a person to a task's people, or take them off when they are one (multiple-assignees,
 * A · Checks); null clears everyone. Reads the stored row, so quick picks build on each other.
 */
export async function togglePersonUndoable(id: string, person: string | null): Promise<UndoableResult | null> {
  const task = await db.tasks.get(id)
  if (!task) return null
  const now = taskPeople(task)
  const next = person === null ? [] : now.includes(person) ? now.filter((x) => x !== person) : [...now, person]
  return next.join() === now.join() ? null : peopleUndoable(id, next)
}

async function assigneeLabel(assignee: string | null, memberships: Map<string, Membership>): Promise<string> {
  const name = assignee && assignee !== await currentUserId() ? memberName(assignee, memberships) ?? t('Former member') : null
  return !assignee ? t('Unassigned') : name ? t('Assigned to {name}', { name }) : t('Assigned to you')
}

/**
 * Tasks dropped on a shared board's assignee column (board-by-assignee): assigned to that
 * member, or with null unassigned, as one step with Undo. A task in a project the member
 * may not be assigned in, or already theirs, is left as it is.
 */
export async function assignManyUndoable(ids: readonly string[], assignee: string | null): Promise<UndoableResult> {
  const [{ tasks }, memberships, me] = await Promise.all([readTicked(ids), membershipMap(), currentUserId()])
  const changes: Change[] = tasks.filter((task) => (task.assignee_id ?? null) !== assignee && (!assignee || assignableIn(task.project_id, memberships, me).has(assignee)))
    .map((task) => ({ entity: 'task', entityId: task.id, patch: { assignee_id: assignee } }))
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, await assigneeLabel(assignee, memberships))
}

/** Move one task and its subtasks to the Trash. */
export async function trashUndoable(id: string, now = Date.now()): Promise<UndoableResult> {
  const { tasks, all } = await readTicked([id])
  if (!tasks[0]) return { entry: null, label: '' }
  return apply(planTrash(tasks, all, now), t('Moved to Trash'))
}

/**
 * The toast of a move to the Inbox (inbox-drop-unplaces D2): a repeating task keeps
 * its date, so it is not in the Inbox, and the toast says why.
 */
function inboxLabel(target: string, repeating: readonly Task[], wrote: boolean): string {
  const n = repeating.length
  const title = repeating[0]?.title ?? ''
  if (!wrote) return staysScheduledLabel(repeating)
  if (!n) return t('Moved to {target}', { target })
  return t('{n, plural, =1 {Moved to {target}; “{title}” repeats, so it stays scheduled} one {Moved to {target}; # repeating task stays scheduled} other {Moved to {target}; # repeating tasks stay scheduled}}', { n, target, title })
}

/**
 * Move one task (with its subtree) to a project; across sharing scopes it becomes
 * a copy, whose id is returned so the panel can follow it. To the Inbox
 * (`projectId` null) it also loses its schedule (inbox-drop-unplaces).
 */
export async function moveUndoable(id: string, projectId: string | null, targetName: string, now = Date.now(), toWorkspace?: string): Promise<UndoableResult & { newId: string }> {
  const { tasks, all } = await readTicked([id])
  const task = tasks[0]
  // "No project" of another workspace (workspaces, "Move an Inbox task"): the task lands
  // in that workspace's Inbox. A subtask follows its parent's workspace, so it leaves it.
  const target = projectId === null && toWorkspace !== undefined ? workspaceIdFor(toWorkspace, (await readWorkspaceState()).list) : undefined
  // Its schedule is left as it is: a move between workspaces is not a move to the Inbox.
  if (task && target !== undefined && task.project_id == null) {
    if ((task.workspace_id ?? null) === target && !task.parent_id) return { entry: null, label: '', newId: id }
    const patch = task.parent_id ? { workspace_id: target, parent_id: null } : { workspace_id: target }
    return { ...(await apply([{ entity: 'task', entityId: id, patch }], t('Moved to {target}', { target: targetName }))), newId: id }
  }
  if (!task) return { entry: null, label: '', newId: id }
  const memberships = await membershipMap()
  const keep = target !== undefined ? () => target : await keepWorkspaceFor()
  // To another workspace's "No project" only the workspace changes, the schedule stays (inbox-drop-unplaces).
  const toInbox = projectId === null && target === undefined
  const repeating = toInbox && staysScheduled(task) ? [task] : []
  const changes = planMove([task], all, { projectId, inbox: toInbox }, memberships, await currentUserId(), now, keep)
  if (!changes.length) return { entry: null, label: inboxLabel(targetName, repeating, false), newId: id }
  const copy = changes.find((c) => c.entity === 'task' && c.entityId !== id && c.patch.title !== undefined && !c.patch.deleted_at && c.patch.parent_id === (task.parent_id ?? null))
  const r = await apply(changes, inboxLabel(targetName, repeating, true))
  return { ...r, newId: copy?.entityId ?? id }
}

/**
 * Move tasks dropped on a sidebar project or the Inbox (OpenSpec change
 * ux-feedback-2, project-organization "Drop a task on a project"): as the Move
 * action does, as one batch; tasks already in that project are left alone, and
 * tasks dropped on the Inbox lose their schedule (inbox-drop-unplaces). With
 * `toWorkspace` and no project, they go to that workspace's Inbox and only their
 * workspace changes, as one task's move does (move-menu-every-workspace).
 */
export async function moveManyUndoable(ids: readonly string[], projectId: string | null, targetName: string, now = Date.now(), sectionId?: string | null, toWorkspace?: string): Promise<UndoableResult> {
  const { tasks, all } = await readTicked(ids)
  const workspace = projectId === null && toWorkspace !== undefined ? workspaceIdFor(toWorkspace, (await readWorkspaceState()).list) : undefined
  const repeating = projectId === null && workspace === undefined ? repeatingStays(tasks, all) : []
  const moving = projectId === null ? tasks : tasks.filter((task) => (task.project_id ?? null) !== projectId)
  const target = workspace !== undefined ? { projectId: null, workspace } : { projectId, inbox: true, ...(sectionId !== undefined ? { sectionId } : {}) }
  const changes = planMove(moving, all, target, await membershipMap(), await currentUserId(), now, await keepWorkspaceFor())
  if (!changes.length) return { entry: null, label: inboxLabel(targetName, repeating, false) }
  return apply(changes, inboxLabel(targetName, repeating, true))
}

/**
 * Move tasks to a new project named as typed in the Move picker (move-to-new-project):
 * the project, top-level in the current workspace, and the moves in one batch, so one
 * Undo removes the project and puts the tasks back.
 */
export async function moveToNewProjectUndoable(ids: readonly string[], name: string, now = Date.now()): Promise<UndoableResult & { projectId?: string }> {
  const trimmed = name.trim()
  const { tasks, all } = await readTicked(ids)
  if (!trimmed || !tasks.length) return { entry: null, label: '' }
  const project = await planProject({ name: trimmed })
  const moves = planMove(tasks, all, { projectId: project.id, inbox: true }, await membershipMap(), await currentUserId(), now, await keepWorkspaceFor())
  return { ...(await apply([project.change, ...moves], t('Moved to {target}', { target: trimmed }))), projectId: project.id }
}

/**
 * Add a label to tasks dropped on it (labels "Drop a task on a label"): one batch,
 * the other labels kept; when every task already has it, nothing is written and
 * the label says so.
 */
export async function addLabelUndoable(ids: readonly string[], labelId: string, labelName: string): Promise<UndoableResult> {
  const { tasks } = await readTicked(ids)
  const changes = planLabels(tasks, labelId, true)
  if (!changes.length) return { entry: null, label: tasks.length === 1 ? t('Already has {label}', { label: labelName }) : t('These tasks already have {label}', { label: labelName }) }
  return apply(changes, t('Added {label}', { label: labelName }))
}

/**
 * A drop on a sidebar target (ux-feedback-2 D4): `project:<id>` and `inbox` move,
 * `label:<id>` adds the label. Null when the target no longer exists.
 */
export async function dropUndoable(target: string, ids: readonly string[]): Promise<UndoableResult | null> {
  if (target === 'inbox') return moveManyUndoable(ids, null, t('Inbox'))
  // The sidebar's Today (drop-on-today): planned for today as a drop on today's day group is.
  if (target === 'today') return todayDropUndoable(ids)
  // The sidebar's Anytime (anytime-drop): the schedule is cleared, the deadline stays.
  if (target === 'anytime') return anytimeDropUndoable(ids)
  if (target.startsWith('project:')) {
    // `project:<id>#<section>`: a section header of the project on screen (subproject-inline D5; '' = No section).
    const [id, section] = target.slice('project:'.length).split('#')
    const project = await db.projects.get(id)
    return project && !project.deleted_at ? moveManyUndoable(ids, project.id, project.name, undefined, section === undefined ? undefined : section || null) : null
  }
  if (target.startsWith('label:')) {
    const label = await db.labels.get(target.slice('label:'.length))
    return label && !label.deleted_at ? addLabelUndoable(ids, label.id, label.name) : null
  }
  // Today's part headings (day-parts D4).
  if (target.startsWith('part:')) {
    const part = target.slice('part:'.length)
    if (part === 'none') return partDropUndoable(ids, null)
    return part === 'morning' || part === 'afternoon' || part === 'evening' ? partDropUndoable(ids, part) : null
  }
  // A desk board's status columns (desk-forms D2).
  if (target.startsWith('request:')) {
    const status = target.slice('request:'.length)
    return isRequestStatus(status) ? requestStatusUndoable(ids, status) : null
  }
  // A shared board's assignee columns (board-by-assignee); `assignee:` is Unassigned.
  if (target.startsWith('assignee:')) return assignManyUndoable(ids, target.slice('assignee:'.length) || null)
  // Upcoming's day groups (upcoming-drag).
  if (target.startsWith('day:')) {
    const date = target.slice('day:'.length)
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? dayDropUndoable(ids, date) : null
  }
  return null
}

/** Several ticked tasks dropped together among a list's rows (drag-ticked-together D3): one batch with Undo. */
export async function moveTasksUndoable(ids: readonly string[], target: TaskTarget): Promise<UndoableResult | null> {
  const changes = await planTasksMove(ids, target)
  if (!changes) return null
  return apply(changes, t('{n, plural, one {# task moved} other {# tasks moved}}', { n: ids.length }))
}

/** One row dragged among a list's rows (undo-coverage): one batch with Undo, named like a drag of ticked rows unless `label` names it. */
export async function moveTaskUndoable(id: string, target: TaskTarget, label?: string): Promise<UndoableResult | null> {
  const changes = await planTaskMove(id, target)
  return changes ? apply(changes, label ?? t('{n, plural, one {# task moved} other {# tasks moved}}', { n: 1 })) : null
}

/** A keyboard move of one row in its list (Alt+arrows, the row menu's Move items, Vim): one step with Undo, "Order changed" as in a view's own order. */
export async function moveTaskByUndoable(id: string, step: Step): Promise<UndoableResult | null> {
  const changes = await planTaskStep(id, step)
  return changes ? apply(changes, t('Order changed')) : null
}

/** A task moved to a section, or with null to No section (board columns, the section picker): one step with Undo named after the section. */
export async function sectionMoveUndoable(id: string, sectionId: string | null, sectionName: string): Promise<UndoableResult> {
  return apply([await planTaskToSection(id, sectionId)], t('Moved to {target}', { target: sectionName }))
}

/** Delete a section and take its open tasks out of it, as one step with Undo (undo-coverage). */
export async function deleteSectionUndoable(id: string): Promise<UndoableResult> {
  return apply(await planDeleteSection(id), t('Section deleted'))
}

/**
 * Archive a section, or bring it back (archive-sections D1): one `archived_at` change with Undo.
 * Its tasks are not touched. Nothing for an unknown or deleted section, or one already so.
 */
export async function archiveSectionUndoable(id: string, archived: boolean, now = Date.now()): Promise<UndoableResult> {
  const section = await db.sections.get(id)
  if (!section || section.deleted_at || !!section.archived_at === archived) return { entry: null, label: '' }
  return apply([{ entity: 'section', entityId: id, patch: { archived_at: archived ? now : null } }], archived ? t('Section archived') : t('Section unarchived'))
}

/**
 * Move a section, with its tasks and their subtasks, to another project (move-section-to-project),
 * as one step with Undo, which puts the section and every task back where they were.
 */
export async function sectionToProjectUndoable(id: string, projectId: string, targetName: string): Promise<UndoableResult> {
  const changes = await planMoveSection(id, projectId)
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, t('Moved to {target}', { target: targetName }))
}

/**
 * Turn a section with no open task into a task of the same name where it was, in its
 * project or the Inbox (section-to-task): the section is deleted and the task created
 * in one step with Undo. A section with open tasks, or without a name, changes nothing.
 */
export async function sectionToTaskUndoable(id: string): Promise<UndoableResult & { taskId?: string }> {
  const section = await db.sections.get(id)
  const changes = await planDeleteSection(id)
  if (!section || !section.name.trim() || changes.length !== 1) return { entry: null, label: '' }
  const task = await planTask({ title: section.name, project_id: section.project_id || null })
  return { ...(await apply([...changes, task.change], t('Turned into a task'))), taskId: task.id }
}

/** Whether a task can become a project (GitHub issue #1499): it has subtasks, and it is the person's own, outside a shared project. */
export function canTurnIntoProject(task: Task, children: readonly Task[], memberships: Map<string, Membership>): boolean {
  return !task.deleted_at && !task.series_id && !task.habit && children.some((c) => !c.deleted_at) && scopeOf(task.project_id, memberships) === 'personal'
}

/**
 * Turn a task with subtasks into a project (GitHub issue #1499): a project named as the
 * task, below the task's project (at the top from the Inbox) and with its notes as the
 * description; its subtasks become the project's tasks, their own subtasks staying under
 * them; the task goes to the Trash. One step with Undo.
 */
export async function taskToProjectUndoable(id: string, now = Date.now()): Promise<UndoableResult & { projectId?: string }> {
  const { tasks: [task], all } = await readTicked([id])
  const children = all.filter((tk) => tk.parent_id === id)
  if (!task || !task.title.trim() || !canTurnIntoProject(task, children, await membershipMap())) return { entry: null, label: '' }
  const project = await planProject({ name: task.title, parent_id: task.project_id, description: task.description?.trim() || undefined, ...(task.project_id ? {} : { workspaceId: task.workspace_id ?? null }) })
  const changes: Change[] = [project.change]
  for (const d of descendants(id, all)) {
    const tk = all.find((x) => x.id === d)
    if (tk) changes.push({ entity: 'task', entityId: d, patch: { project_id: project.id, ...(tk.section_id ? { section_id: null } : {}), ...(tk.parent_id === id ? { parent_id: null } : {}) } })
  }
  changes.push({ entity: 'task', entityId: id, patch: { deleted_at: now } })
  return { ...(await apply(changes, t('Turned into a project'))), projectId: project.id }
}

/** Delete a label and take it off every task, as one step with Undo (undo-coverage). */
export async function deleteLabelUndoable(id: string): Promise<UndoableResult> {
  return apply(await planDeleteLabel(id), t('Label deleted'))
}

/** Merge one label into another, as one step with Undo: Undo brings the label back on the tasks that carried it. */
export async function mergeLabelsUndoable(sourceId: string, targetId: string, targetName: string): Promise<UndoableResult> {
  return apply(await planMergeLabels(sourceId, targetId), t('Merged into {label}', { label: targetName }))
}

/** Delete a custom field (its tombstone; the values stay in the tasks, hidden) as one step with Undo, which shows the field and its values again. */
export async function deleteFieldUndoable(id: string): Promise<UndoableResult> {
  const def = await db.fields.get(id)
  if (!def || def.deleted_at) return { entry: null, label: '' }
  return apply([{ entity: 'field', entityId: id, patch: { deleted_at: Date.now() } }], t('Field deleted'))
}

/** Put tasks on a day as a drop on the calendar does (upcoming-drag): one batch with Undo; tasks already there write nothing. */
export async function dayDropUndoable(ids: readonly string[], date: string, today = logicalToday()): Promise<UndoableResult & { refused?: true }> {
  const { tasks, all } = await readTicked(ids)
  const changes = planDayDrop(tasks, date, today)
  // Already on that day: Upcoming keeps its date order, so the drop says why nothing moved (#1507).
  if (!changes.length) return { entry: null, label: t('Lists sorted by date or priority keep their order.') }
  return applyDates(changes, all, (n) => (n === 1 ? t('Date changed') : t('{n, plural, one {# task moved} other {# tasks moved}}', { n })))
}

/** Plan tasks for today, dropped on the sidebar's Today (drop-on-today): the rule of a day drop, one batch with Undo. */
export async function todayDropUndoable(ids: readonly string[], today = logicalToday()): Promise<UndoableResult & { refused?: true }> {
  const { tasks, all } = await readTicked(ids)
  const changes = planDayDrop(tasks, today, today)
  if (!changes.length) return { entry: null, label: '' }
  return applyDates(changes, all, (n) => (n === 1 ? t('Scheduled for today') : t('{n, plural, one {# task scheduled for today} other {# tasks scheduled for today}}', { n })))
}

/**
 * Clear the schedule of tasks dropped on the sidebar's Anytime (anytime-drop): the
 * do-on date, start and time of a move to the Inbox, keeping the project and the
 * deadline; a repeating task keeps its schedule and the toast says why. One batch with Undo.
 */
export async function anytimeDropUndoable(ids: readonly string[]): Promise<UndoableResult> {
  const { tasks, all } = await readTicked(ids)
  const repeating = repeatingStays(tasks, all)
  const changes = tasks.flatMap((task): Change[] => {
    if (task.completed_at) return []
    const patch = unschedulePatch(task)
    return Object.keys(patch).length ? [{ entity: 'task', entityId: task.id, patch }] : []
  })
  const note = staysScheduledLabel(repeating)
  if (!changes.length) return { entry: null, label: note }
  const label = bulkLabel({ kind: 'due', pick: null }, changes.length)
  return apply(changes, note ? `${label} · ${note}` : label)
}

/** Set a project's or a section's flow (project-flow-modes): one op, with Undo. */
export async function flowUndoable(entity: 'project' | 'section' | 'task', id: string, flow: string, label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch([{ entity, entityId: id, patch: { flow_mode: flow }, base: { flow_mode: '' } }], { source: 'action', label })
  return { entry, label }
}

/** Set this user's review interval for a project (project-review-cadence): one personal op, with Undo. */
export async function reviewEveryUndoable(projectId: string, every: string, label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch([{ entity: 'project_prefs', entityId: projectId, patch: { review_every: every }, base: { review_every: '' } }], { source: 'action', label })
  return { entry, label }
}

/**
 * Archive several projects at once (archive-several-projects, GitHub issue 1661): each
 * project and its live sub-projects, as archiving one does, in one batch with one Undo.
 * A project already archived, or listed twice through its parent, is written once.
 */
export async function archiveProjectsUndoable(ids: readonly string[]): Promise<UndoableResult> {
  const all = (await db.projects.toArray()).filter((p) => !p.deleted_at)
  const seen = new Set<string>()
  const changes: Change[] = []
  for (const id of ids) {
    for (const pid of [id, ...descendants(id, all)]) {
      const p = all.find((x) => x.id === pid)
      if (!p || p.archived || seen.has(pid)) continue
      seen.add(pid)
      changes.push({ entity: 'project', entityId: pid, patch: { archived: true } })
    }
  }
  if (changes.length === 0) return { entry: null, label: '' }
  return apply(changes, t('Archived {projects}', { projects: t('{n, plural, one {# project} other {# projects}}', { n: ids.length }) }))
}

/** Sort the projects under `parent` (null = the top level) by name, as one step with Undo (sort-projects-by-name). */
export async function sortProjectsUndoable(parent: string | null, locale = currentLanguage()): Promise<UndoableResult> {
  const changes = await planSortProjects(parent, locale)
  if (changes.length === 0) return { entry: null, label: '' }
  return apply(changes, t('Sorted by name'))
}

/** Put a project in maintenance or end it (project-review-cadence): one shared op, with Undo. */
export async function projectStatusUndoable(projectId: string, status: 'active' | 'maintenance', label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch([{ entity: 'project', entityId: projectId, patch: { status }, base: { status: '' } }], { source: 'action', label })
  return { entry, label }
}

/** Set whether a project needs a next action (loop-next-structure D3): one op on the shared project, with Undo. */
export async function noNextActionUndoable(projectId: string, noNext: boolean, label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch([{ entity: 'project', entityId: projectId, patch: { no_next_action: noNext }, base: { no_next_action: false } }], { source: 'action', label })
  return { entry, label }
}

/** Show a project in Anytime or keep it out (keep-project-out-of-anytime D1): one op on the shared project, with Undo. */
export async function outOfAnytimeUndoable(projectId: string, out: boolean, label: string): Promise<UndoableResult> {
  await getDeviceId()
  const entry = await applyBatch([{ entity: 'project', entityId: projectId, patch: { out_of_anytime: out }, base: { out_of_anytime: false } }], { source: 'action', label })
  return { entry, label }
}

/**
 * Apply a re-plan (replan-the-day D4): every move, and with "Move to tomorrow" every
 * unfit task, as one batch of `due` edits with one Undo. Each task is checked again
 * right before writing; those that changed meanwhile are skipped and the label says how many.
 */
export async function replanUndoable(proposal: ReplanProposal, opts: { today: string; choice: UnfitChoice; stored: ReadonlyMap<string, Task['due']>; zone?: string }): Promise<UndoableResult> {
  const ids = [...proposal.moves, ...(opts.choice === 'tomorrow' ? proposal.unfit : [])].map((m) => m.id)
  const { tasks, all } = await readTicked(ids)
  const planned = replanChanges(proposal, { ...opts, live: new Map(tasks.map((tk) => [tk.id, tk])), memberships: await membershipMap() })
  const { skipped } = planned
  const { changes, refused } = refusedSeries(planned.changes, all)
  const moved = skipped > 0
    ? t('{moved} moved · {skipped} changed meanwhile', { moved: changes.length, skipped })
    : t('{n, plural, one {# task moved} other {# tasks moved}}', { n: changes.length })
  const label = withNotMoved(moved, refused)
  return changes.length ? apply(changes, label) : { entry: null, label }
}

/** Set or clear the due of one task (the value is already in the task's own zone); a series is never moved onto one of its records. */
export async function dueUndoable(id: string, due: Task['due']): Promise<UndoableResult & { refused?: true }> {
  const refused = await seriesDateRefusal(id, due)
  if (refused) return { entry: null, label: refused, refused: true }
  // A series' start and deadline move with its due, as when it moves on (#1971).
  return apply([{ entity: 'task', entityId: id, patch: duePatch(await db.tasks.get(id), due) }], due ? t('Date changed') : t('Date removed'))
}

/** A new start that keeps the end: the due and the estimate in one change (the calendar block's upper edge, GitHub issue 355). */
export async function rescheduleUndoable(id: string, due: NonNullable<Task['due']>, estimate: number): Promise<UndoableResult & { refused?: true }> {
  const refused = await seriesDateRefusal(id, due)
  if (refused) return { entry: null, label: refused, refused: true }
  return apply([{ entity: 'task', entityId: id, patch: { due, estimate_minutes: estimate } }], t('Rescheduled'))
}

/** A span moved or resized, or a task made a span (multi-day-tasks D4): start, due and the flag in one change. */
export async function spanUndoable(id: string, patch: Pick<Partial<Task>, 'start' | 'due' | 'span'>): Promise<UndoableResult & { refused?: true }> {
  const refused = await seriesDateRefusal(id, patch.due)
  if (refused) return { entry: null, label: refused, refused: true }
  return apply([{ entity: 'task', entityId: id, patch }], t('Rescheduled'))
}

/** Park one task in Someday: no date, not an evening task. */
export async function parkUndoable(id: string): Promise<UndoableResult> {
  const { tasks } = await readTicked([id])
  const task = tasks[0]
  if (!task) return { entry: null, label: '' }
  // A repeating task: clearing its date ends the repetition, which updateTask plans; it is parked
  // as before, without a step (undo-row-schedule).
  if (task.recurrence) {
    await parkTask(id)
    return { entry: null, label: '' }
  }
  const patch: Partial<Task> = { start: 'someday' }
  if (task.due) patch.due = null
  if (task.evening) patch.evening = false
  return apply([{ entity: 'task', entityId: id, patch: withStartTime(task, patch) }], t('Moved to Someday'))
}

/**
 * Bring a parked task back from Someday (#3503): the start cleared, as N and the palette
 * do, as one step with Undo. A task that is not parked writes nothing.
 */
export async function unparkUndoable(id: string): Promise<UndoableResult> {
  const { tasks } = await readTicked([id])
  const task = tasks[0]
  if (!task || task.start !== 'someday') return { entry: null, label: '' }
  // A repeating task is written through updateTask, so the change carries to its series, as parking it is.
  if (task.recurrence) {
    await updateTask(id, { start: null })
    return { entry: null, label: '' }
  }
  return apply([{ entity: 'task', entityId: id, patch: withStartTime(task, { start: null }) }], t('Back from Someday'))
}

/** The toast after a part is set: "Moved to Morning", "Moved to Any time". */
const movedTo = (part: DayPart | null) => (part ? t('Moved to {part}', { part: dayPartName(part) }) : t('Moved to Any time'))

/**
 * Set the part of the day of tasks (day-parts D2): both fields in one batch per
 * task, with Undo; a task already in that part writes nothing.
 */
export async function dayPartUndoable(ids: readonly string[], part: DayPart | null): Promise<UndoableResult> {
  const { tasks } = await readTicked(ids)
  const fields = dayPartFields(part)
  const changes: Change[] = tasks
    .filter((task) => dayPartOf(task) !== part || (task.day_part ?? null) !== fields.day_part)
    .map((task) => ({ entity: 'task', entityId: task.id, patch: { ...fields } }))
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, movedTo(part))
}

/**
 * A drop on a heading of Today's day groups (day-parts D4): the part, and for a late
 * task also today's date, as a drop on today's day group plans it (#3487). One batch with
 * Undo; a series whose today is already taken by one of its records is refused as a day drop is.
 */
export async function partDropUndoable(ids: readonly string[], part: DayPart | null, today = logicalToday()): Promise<UndoableResult> {
  const { tasks, all } = await readTicked(ids)
  let dated = false
  const changes = tasks.flatMap((task): Change[] => {
    if (task.completed_at) return []
    const patch: Partial<Task> = {}
    const late = overdueInToday(task, today) ? dayDropPatch(task, today, today) : null
    if (late) { Object.assign(patch, late); dated = true }
    Object.assign(patch, partDropPatch(task, part, patch.due ?? task.due))
    return Object.keys(patch).length ? [{ entity: 'task', entityId: task.id, patch }] : []
  })
  if (!changes.length) return { entry: null, label: '' }
  const label = part === null && dated ? t('Scheduled for today') : movedTo(part)
  return dated ? applyDates(changes, all, () => label) : apply(changes, label)
}

/** Set the status of the requests among `ids` (a board column, the status menu): one step with Undo, named after the status. */
export async function requestStatusUndoable(ids: readonly string[], status: RequestStatus): Promise<UndoableResult> {
  const { tasks } = await readTicked(ids)
  const changes: Change[] = tasks.filter((task) => isRequest(task) && task.request_status !== status)
    .map((task) => ({ entity: 'task', entityId: task.id, patch: { request_status: status } }))
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, t('Moved to {target}', { target: requestStatusName(status) }))
}

/**
 * Mark one task for This Evening, or take it out (OpenSpec change undo-evening): the same two
 * fields as before, as one step of undo history, no toast; planned from the one row. A task
 * already there records nothing. A repeating task is written as before, through updateTask,
 * so the change carries to its series and follows the panel's scope.
 */
export async function eveningUndoable(id: string, evening: boolean): Promise<void> {
  const part: DayPart | null = evening ? 'evening' : null
  const fields = dayPartFields(part)
  const task = await db.tasks.get(id)
  if (!task) return
  const same = dayPartOf(task) === part && (task.day_part ?? null) === fields.day_part
  if (task.recurrence) {
    await seriesEditUndoable(id, fields, movedTo(part))
    return
  }
  if (same) return
  await apply([{ entity: 'task', entityId: id, patch: { ...fields } }], movedTo(part))
}

/**
 * A choice of the Do on segment's time of day row, or a typed date with a time
 * (when-picker D2, D4): the part or the time with what it clears, one batch with Undo.
 */
export async function doOnUndoable(id: string, choice: DoOnChoice, zone?: string): Promise<UndoableResult & { refused?: true }> {
  const task = await db.tasks.get(id)
  const patch = task && doOnPatch(task, choice, zone)
  if (!patch) return { entry: null, label: '' }
  const refused = await seriesDateRefusal(id, patch.due)
  if (refused) return { entry: null, label: refused, refused: true }
  const label = 'part' in choice ? movedTo(choice.part) : t('Date changed')
  return apply([{ entity: 'task', entityId: id, patch: patch.due ? { ...patch, ...duePatch(task, patch.due) } : patch }], label)
}

/** Set (or with null clear) the energy of the ticked tasks (task-energy D6): one batch, with Undo. */
export async function energyUndoable(ids: readonly string[], energy: Energy | null): Promise<UndoableResult> {
  const { tasks } = await readTicked(ids)
  const changes: Change[] = tasks
    .filter((task) => (task.energy ?? '') !== (energy ?? ''))
    .map((task) => ({ entity: 'task', entityId: task.id, patch: { energy: energy ?? '' } }))
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, energy ? t('Energy set to {level}', { level: energyName(energy) }) : t('Energy cleared'))
}

export interface SectorResult extends UndoableResult {
  /** Repeating tasks left as they are: they keep a date (time-sectors D2). */
  skipped: number
}

/**
 * Plan the tasks for a time sector, or with '' clear it (time-sectors D2, D6): one
 * batch writing the sector and clearing each task's do-on date, start and evening,
 * with one Undo. Repeating tasks keep their date and are counted, not changed.
 */
export async function sectorUndoable(ids: readonly string[], sector: string, name = ''): Promise<SectorResult> {
  const { tasks } = await readTicked(ids)
  const repeating = sector ? tasks.filter((task) => !!task.recurrence) : []
  const changes: Change[] = tasks
    .filter((task) => !repeating.includes(task))
    .map((task): Change => ({ entity: 'task', entityId: task.id, patch: sectorPatch(task, sector) }))
    .filter((c) => Object.keys(c.patch).length > 0)
  if (!changes.length) return { entry: null, label: '', skipped: repeating.length }
  const label = sector
    ? t('{n, plural, one {Planned for {name}} other {# tasks planned for {name}}}', { n: changes.length, name })
    : t('Time sector cleared')
  return { ...(await apply(changes, label)), skipped: repeating.length }
}

export interface DropResult extends UndoableResult {
  /** The task's id afterwards (a copy's id after a move across sharing scopes). */
  taskId: string
  /** Whether the task matches the column's filter once the rule has run. */
  matches: boolean
  /** False when the task already matched the rule and nothing was written. */
  changed: boolean
  /** The task's row after the drop (its clocks tell a later change apart). */
  row?: Task
}

/**
 * Drop one task on a board column (rule-boards D5): the column view's on-drop
 * rule planned by planRule and applied as one undoable batch, locally first.
 * The label names the column and the changes, and says when the task still does
 * not match the column's filter afterwards (the board then holds the card, D6).
 */
export async function dropOnPanel(taskId: string, view: Pick<View, 'name' | 'query' | 'on_drop'>,
  ctx: { filter: FilterContext; names: RuleNames; now?: number; today?: string }): Promise<DropResult> {
  const now = ctx.now ?? Date.now()
  const today = ctx.today ?? ctx.filter.today ?? logicalToday()
  const { tasks, all } = await readTicked([taskId])
  const task = tasks[0]
  if (!task) return { entry: null, label: '', taskId, matches: false, changed: false }
  const memberships = await membershipMap()
  const changes = planRule(task, all, view.on_drop, { now, today, labels: ctx.names.labels, memberships, me: await currentUserId(), keep: await keepsSubtasksNow() })
  const column = view.name
  if (changes.length === 0) {
    return { entry: null, label: t('{task} already matches {column}', { task: task.title || t('Untitled'), column }), taskId, matches: true, changed: false }
  }
  // The task after the batch: a copy created by a move across scopes, else the row patched.
  const known = new Set(all.map((x) => x.id))
  const copy = changes.find((c) => c.entity === 'task' && !known.has(c.entityId) && c.patch.title !== undefined && c.patch.parent_id === (task.parent_id ?? null))
  const own = changes.filter((c) => c.entity === 'task' && c.entityId === task.id).reduce((acc, c) => ({ ...acc, ...c.patch }), {})
  const after = (copy ? { ...task, ...copy.patch, id: copy.entityId } : { ...task, ...own }) as Task
  const compiled = compileView(view, { ...ctx.filter, today })
  const matches = compiled.ok && compiled.test(after)
  let label = t('Moved to {column}: {changes}', { column, changes: ruleParts(view.on_drop, ctx.names).join(', ') })
  if (!matches) label = `${label} ${t('It does not match the column’s filter.')}`
  const r = await apply(changes, label)
  return { ...r, taskId: after.id, matches, changed: true, row: await db.tasks.get(after.id) }
}

/**
 * A title edit with what it set (smart-title-tokens D5): the fields, the labels added
 * and any reminders, written as one undoable batch. Recurrence and project moves go
 * through their own helpers before this (they plan series and scopes).
 */
export async function titleEditUndoable(id: string, patch: Partial<Task>, reminders: ReminderPhrase[] = [], links: string[] = []): Promise<UndoableResult> {
  const task = (await readTicked([id])).tasks[0]
  if (!task) return { entry: null, label: '' }
  const due = 'due' in patch ? patch.due ?? null : task.due
  const changes: Change[] = []
  if (Object.keys(patch).length) changes.push({ entity: 'task', entityId: id, patch })
  changes.push(...planReminders(id, due, reminders))
  // Links typed in the edit become link attachments in the same change (quick-add-links D5).
  if (links.length) {
    const existing = (await db.attachments.where('task_id').equals(id).toArray()).flatMap((a) => (a.url && !a.deleted_at && !a.comment_id ? [a.url] : []))
    changes.push(...linkChanges(id, links, await currentUserId(), { origin: originOf(task)?.url, existing, id: uuid }))
  }
  if (!changes.length) return { entry: null, label: '' }
  return apply(changes, t('Task updated'))
}


/**
 * "Move to workspace…" on a project (OpenSpec change workspaces, design D7):
 * one workspace_id op on the project (its sub-projects, sections and tasks
 * follow), and the labels on its tasks re-matched by name to labels of the
 * target workspace, a missing one created there, all as one batch with Undo.
 */
export async function moveProjectToWorkspaceUndoable(projectId: string, target: string, targetName: string): Promise<UndoableResult> {
  const [state, projects, labels, tasks] = await Promise.all([readWorkspaceState(), db.projects.toArray(), db.labels.toArray(), db.tasks.toArray()])
  const project = projects.find((p) => p.id === projectId)
  if (!project) return { entry: null, label: '' }
  const part = new Partition(state.defaultId, state.list.map((w) => w.id), projects)
  const value = workspaceIdFor(target, state.list)
  // The project and every sub-project under it.
  const inTree = new Set([projectId])
  for (let grew = true; grew;) {
    grew = false
    for (const p of projects) if (p.parent_id && inTree.has(p.parent_id) && !inTree.has(p.id)) { inTree.add(p.id); grew = true }
  }
  const byId = new Map(labels.map((l) => [l.id, l]))
  const there = new Map(labels.filter((l) => !l.deleted_at && part.own(l.workspace_id) === part.own(target)).map((l) => [labelKey(l.name), l.id]))
  // A sub-project follows its root's workspace (#1660): it leaves its parent, and
  // becomes a top-level project of the target with its own sub-projects and tasks.
  const changes: Change[] = [{ entity: 'project', entityId: projectId, patch: project.parent_id ? { workspace_id: value, parent_id: null } : { workspace_id: value } }]
  const now = Date.now()
  const mapLabel = (id: string): string => {
    const l = byId.get(id)
    if (!l || part.own(l.workspace_id) === part.own(target)) return id
    const key = labelKey(l.name)
    let to = there.get(key)
    if (!to) {
      to = uuid()
      there.set(key, to)
      changes.push({ entity: 'label', entityId: to, patch: { name: l.name, color: l.color, position: now, created_at: now, deleted_at: null, workspace_id: value } })
    }
    return to
  }
  for (const task of tasks) {
    if (!task.project_id || !inTree.has(task.project_id) || !task.labels?.length) continue
    const next = task.labels.map(mapLabel)
    if (next.some((id, i) => id !== task.labels[i])) changes.push({ entity: 'task', entityId: task.id, patch: { labels: next } })
  }
  return apply(changes, t('Moved to {target}', { target: targetName }))
}
