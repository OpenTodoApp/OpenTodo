// The sidebar's counts over the open tasks (OpenSpec change incremental-list-updates D2):
// Inbox, Today, Assigned to me and each project's own open tasks, worked out in one pass,
// and after a write from the rows it changed. The same numbers as the Inbox and Today
// lists and the app badge (inbox-means-unplaced, app-icon-badge). The Inbox and a project
// nest subtasks under their task, so there a task counts once with its subtasks: only the
// rows at the top of the list count (count-top-level-tasks). Today and Assigned to me list
// every task on its own row, so every task counts there.
import { assignedToSomeoneElse, listed } from './dayLists'
import { isInboxTask, isPlaced } from './inbox'
import { taskIndexOf } from './liveTasks'
import { liveProgress } from './subtasks'
import type { TaskChange } from './taskDelta'
import type { Task } from './types'
import { inToday, openCount } from './views'
import { isAssignedTo } from './people'

export interface SidebarCounts {
  /** The top-level open tasks in the Inbox (its subtasks are under them). */
  inbox: ReadonlySet<string>
  today: number
  assigned: number
  /** Open, active top-level tasks of each project (deferred and parked ones are not counted). */
  own: ReadonlyMap<string, number>
}

/**
 * What the counts read beyond each task: its parents and whether it has subtasks (the
 * Inbox walks parents, and a subtask counts only without its parent in the same list),
 * and the archived projects, whose tasks only their own list shows.
 */
export interface CountLookups {
  parentOf: (id: string) => Task | undefined
  hasChildren: (id: string) => boolean
  archived: ReadonlySet<string>
}

/** The lookups over a snapshot of the visible tasks. */
export const countLookups = (tasks: readonly Task[], archived: ReadonlySet<string>): CountLookups =>
  ({ parentOf: (id) => taskIndexOf(tasks).get(id), hasChildren: (id) => liveProgress(tasks).has(id), archived })

/** An open, listed task: one a list can show. */
const shown = (task: Task, archived: ReadonlySet<string>): boolean => !task.completed_at && !task.deleted_at && listed(task, archived)

/** The task's parent as a list shows it: open and listed, else undefined (the task is then a top-level row). */
function shownParent(task: Task, look: CountLookups): Task | undefined {
  const p = task.parent_id ? look.parentOf(task.parent_id) : undefined
  return p && p.id !== task.id && shown(p, look.archived) ? p : undefined
}

/** A top-level row of the Inbox: an Inbox task whose parent is not in the Inbox. */
export function inboxRow(task: Task, look: CountLookups): boolean {
  if (!shown(task, look.archived) || !isInboxTask(task, look.parentOf)) return false
  const p = shownParent(task, look)
  return !p || !isInboxTask(p, look.parentOf)
}

/** A top-level row of its project's list, counted while active: its parent is not an open task of the same project. */
function projectRow(task: Task, today: string, look: CountLookups): boolean {
  if (!task.project_id || !openCount(task, today)) return false
  return shownParent(task, look)?.project_id !== task.project_id
}

/** The counts over the open tasks of `live` (every visible task: the Inbox walks parents that are done too). */
export function sidebarCounts(live: readonly Task[], today: string, userId: string, look: CountLookups): SidebarCounts {
  const inbox = new Set<string>()
  let todayN = 0
  let assigned = 0
  const own = new Map<string, number>()
  for (const task of live) {
    if (task.completed_at || !listed(task, look.archived)) continue
    if (inboxRow(task, look)) inbox.add(task.id)
    if (inToday(task, today) && !assignedToSomeoneElse(task, userId)) todayN++
    if (!openCount(task, today)) continue
    if (isAssignedTo(task, userId)) assigned++
    if (projectRow(task, today, look)) own.set(task.project_id!, (own.get(task.project_id!) ?? 0) + 1)
  }
  return { inbox, today: todayN, assigned, own }
}

/** What a task's subtasks read of it: whether they are top-level rows depends on these. */
const asParent = (task: Task | undefined, archived: ReadonlySet<string>) =>
  task ? `${isPlaced(task)}|${task.parent_id ?? ''}|${task.project_id ?? ''}|${shown(task, archived)}` : ''

/**
 * sidebarCounts after `changes` to the visible tasks: plus and minus per changed open row.
 * Null (worked out in full) when a task with subtasks, open or done, changed what its
 * subtasks read of it (placement, parent, project, open or listed), or came or went: its
 * subtasks may enter or leave the Inbox or the top of a list; and when a task and its
 * parent changed together, as the parent is only known as it is now.
 */
export function patchSidebarCounts(prev: SidebarCounts, changes: readonly TaskChange[], _live: readonly Task[], today: string, userId: string, look: CountLookups): SidebarCounts | null {
  const changed = new Set(changes.map((c) => c.id))
  for (const c of changes) {
    if (look.hasChildren(c.id) && asParent(c.before, look.archived) !== asParent(c.after, look.archived)) return null
    const parents = [c.before?.parent_id, c.after?.parent_id]
    if (parents.some((id) => id && changed.has(id))) return null
  }
  const inbox = new Set(prev.inbox)
  let todayN = prev.today
  let assigned = prev.assigned
  const own = new Map(prev.own)
  const count = (task: Task | undefined, n: number) => {
    if (!task || task.completed_at || !listed(task, look.archived)) return
    if (inToday(task, today) && !assignedToSomeoneElse(task, userId)) todayN += n
    if (!openCount(task, today)) return
    if (isAssignedTo(task, userId)) assigned += n
    if (projectRow(task, today, look)) {
      const v = (own.get(task.project_id!) ?? 0) + n
      if (v > 0) own.set(task.project_id!, v)
      else own.delete(task.project_id!)
    }
  }
  for (const c of changes) {
    count(c.before, -1)
    count(c.after, 1)
    inbox.delete(c.id)
    if (c.after && inboxRow(c.after, look)) inbox.add(c.id)
  }
  return { inbox, today: todayN, assigned, own }
}

/** Open tasks of each label (the sidebar and the Labels page), tasks of archived projects left out. */
export function labelCounts(open: readonly Task[], archived: ReadonlySet<string>): Map<string, number> {
  const counts = new Map<string, number>()
  for (const task of open) {
    if (task.deleted_at || task.completed_at || (task.project_id && archived.has(task.project_id))) continue
    for (const id of new Set(task.labels)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/** labelCounts after `changes`: plus and minus per changed row. */
export function patchLabelCounts(prev: Map<string, number>, changes: readonly TaskChange[], _open: readonly Task[], archived: ReadonlySet<string>): Map<string, number> {
  const next = new Map(prev)
  const count = (task: Task | undefined, n: number) => {
    if (!task || task.deleted_at || task.completed_at || (task.project_id && archived.has(task.project_id))) return
    for (const id of new Set(task.labels)) {
      const v = (next.get(id) ?? 0) + n
      if (v > 0) next.set(id, v)
      else next.delete(id)
    }
  }
  for (const c of changes) { count(c.before, -1); count(c.after, 1) }
  return next
}
