// Trash on the client (OpenSpec change `trash-and-history`). The Trash is a view
// over local tombstones (design D1); restoring is an ordinary op (ops.ts). Tasks of
// a deleted project keep their project reference and are hidden everywhere but the
// Trash (design D2), so every task list goes through `isTaskVisible`.
//
// Purge is not an op (design D5): the server removes the data and every device
// learns about it from the `purged` list of the next sync. A purge is only sent
// while online; offline it is queued in `meta` and shown as pending, and nothing
// is deleted locally before the server confirms.
import { forgetEntities } from './activity'
import { api, ApiError, isNetworkError } from './api'
import { db, entityTables, getMeta, setMeta } from './db'
import type { Entity, Note, Project, Task } from './types'
import { t } from './i18n'
import { isOccurrenceRecord } from './recurring'
import { readWorkspaceState, tasksIn } from './workspaces'
import { platform } from './platform'
import { keptIds } from './subtasks'
import { resettable } from './moduleState'

/** Ids of every deleted project in a list. */
export function deletedProjectIds(projects: Iterable<Pick<Project, 'id' | 'deleted_at'>>): Set<string> {
  const out = new Set<string>()
  for (const p of projects) if (p.deleted_at) out.add(p.id)
  return out
}

/** A task shows up in views unless it is deleted or its project is in the Trash. */
export function isTaskVisible(task: Pick<Task, 'deleted_at' | 'project_id'>, deletedProjects: Set<string>): boolean {
  return !task.deleted_at && !(task.project_id && deletedProjects.has(task.project_id))
}

/** The visible tasks among every stored row: not deleted, project not in the Trash, not kept (keep-open-subtasks D3). */
function visibleOf(rows: Task[], gone: Set<string>): Task[] {
  const kept = keptIds(rows)
  return rows.filter((task) => isTaskVisible(task, gone) && !kept.has(task.id))
}

/** The visible tasks of every workspace and of the device's current one, from one read of each table (OpenSpec change workspaces). */
export async function visibleTaskSets(): Promise<{ every: Task[]; here: Task[] }> {
  const [state, projects] = await Promise.all([readWorkspaceState(), db.projects.toArray()])
  const gone = new Set(projects.filter((p) => !!p.deleted_at).map((p) => p.id))
  const every = visibleOf(await db.tasks.toArray(), gone)
  return { every, here: tasksIn(state, projects, every) }
}

export interface TrashItem {
  entity: 'task' | 'project' | 'note'
  id: string
  title: string
  deletedAt: number
  /** For tasks: the name of their project ("Inbox" when none); for notes: their project's, if any. */
  projectName?: string
  project?: Pick<Project, 'color' | 'icon'>
}

/** Deleted tasks, projects and standalone notes (notes-overview D10), newest deletion first. */
/**
 * An occurrence record an Undo put back (undo.ts applyBatch): trashed, open and skipped, a state no
 * deletion leaves, so it is not a trashed item and the Trash leaves it out.
 */
export function undoneRecord(task: Task): boolean {
  return !!task.deleted_at && !task.completed_at && task.skipped === true && isOccurrenceRecord(task)
}

export function trashItems(tasks: Iterable<Task>, projects: Iterable<Project>, notes: Iterable<Note> = []): TrashItem[] {
  const byId = new Map<string, Project>()
  const out: TrashItem[] = []
  for (const p of projects) {
    byId.set(p.id, p)
    if (p.deleted_at) out.push({ entity: 'project', id: p.id, title: p.name || t('Untitled project'), deletedAt: p.deleted_at, project: p })
  }
  for (const task of tasks) {
    if (!task.deleted_at || undoneRecord(task)) continue
    const project = task.project_id ? byId.get(task.project_id) : undefined
    out.push({ entity: 'task', id: task.id, title: task.title || t('Untitled'), deletedAt: task.deleted_at, projectName: project ? project.name : t('Inbox') })
  }
  for (const n of notes) {
    if (!n.deleted_at) continue
    const project = n.project_id ? byId.get(n.project_id) : undefined
    out.push({ entity: 'note', id: n.id, title: n.title || t('Untitled note'), deletedAt: n.deleted_at, ...(project ? { projectName: project.name } : {}) })
  }
  return out.sort((a, b) => b.deletedAt - a.deletedAt || (a.id < b.id ? -1 : 1))
}

const DAY_MS = 86_400_000

/** Whole days until the server purges an item, or null when retention is off (0). */
export function remainingDays(deletedAt: number, retentionDays: number, now = Date.now()): number | null {
  if (!retentionDays || retentionDays <= 0) return null
  return Math.max(0, Math.ceil((deletedAt + retentionDays * DAY_MS - now) / DAY_MS))
}

export const RETENTION_KEY = 'trashRetentionDays'

// ---- purge ----

export interface PurgeRequest {
  entity: 'task' | 'project' | 'note'
  id: string
}

export const PENDING_PURGES_KEY = 'pendingPurges'

export function pendingPurges(): Promise<PurgeRequest[]> {
  return getMeta<PurgeRequest[]>(PENDING_PURGES_KEY, [])
}

async function setPendingPurges(list: PurgeRequest[]): Promise<void> {
  await setMeta(PENDING_PURGES_KEY, list)
}

function isOffline(): boolean {
  return !platform.network.online()
}

/**
 * Ask the server to purge trashed items. Returns 'done' when the server confirmed
 * (the local rows are removed right away) or 'pending' when offline (queued and
 * retried by the sync loop). Server refusals other than "already gone" are thrown.
 */
export async function purgeItems(items: PurgeRequest[]): Promise<'done' | 'pending'> {
  if (items.length === 0) return 'done'
  if (isOffline()) {
    await queue(items)
    return 'pending'
  }
  const done: PurgeRequest[] = []
  try {
    for (const it of items) if (await purgeOne(it)) done.push(it)
  } catch (err) {
    if (isNetworkError(err)) {
      await queue(items)
      return 'pending'
    }
    throw err
  } finally {
    await removePurged(done)
  }
  return 'done'
}

/** Every item in the local Trash, as purge requests: projects first. */
async function trashedRequests(): Promise<PurgeRequest[]> {
  const tasks = await db.tasks.filter((task) => !!task.deleted_at).primaryKeys()
  const projects = await db.projects.filter((p) => !!p.deleted_at).primaryKeys()
  const notes = await db.notes.filter((n) => !!n.deleted_at).primaryKeys()
  return [
    ...projects.map((id) => ({ entity: 'project' as const, id: id as string })),
    ...tasks.map((id) => ({ entity: 'task' as const, id: id as string })),
    ...notes.map((id) => ({ entity: 'note' as const, id: id as string })),
  ]
}

/** Empty the whole Trash (server side: every item the user may delete). */
export async function emptyTrash(): Promise<'done' | 'pending'> {
  const items = await trashedRequests()
  if (isOffline()) {
    await queue(items)
    return 'pending'
  }
  try {
    await api.emptyTrash()
  } catch (err) {
    if (isNetworkError(err)) {
      await queue(items)
      return 'pending'
    }
    throw err
  }
  pullPurged()
  return 'done'
}

let pullHook: (() => void) | null = null
resettable('trashPurgePull', () => { pullHook = null })
/**
 * The sync loop registers how to pull soon. After Empty Trash the next pull's
 * `purged` list removes what the server purged: items of shared projects the
 * role cannot delete stay on the server, so they stay here too.
 */
export function onPurgePull(fn: (() => void) | null): void {
  pullHook = fn
}
function pullPurged(): void {
  pullHook?.()
}

async function queue(items: PurgeRequest[]): Promise<void> {
  const list = await pendingPurges()
  const key = (p: PurgeRequest) => `${p.entity}:${p.id}`
  const have = new Set(list.map(key))
  for (const it of items) if (!have.has(key(it))) list.push(it)
  await setPendingPurges(list)
}

/** Purge one item on the server: true when it is gone, false when it was restored meanwhile. */
async function purgeOne(it: PurgeRequest): Promise<boolean> {
  try {
    await api.purge(it.entity, it.id)
  } catch (err) {
    // Already purged elsewhere: the goal is reached. Restored meanwhile: keep it.
    if (err instanceof ApiError && err.status === 404) return true
    if (err instanceof ApiError && err.code === 'not_deleted') return false
    throw err
  }
  return true
}

/** Remove purged items locally in one pass: each pass reads every task, so never one per item. */
function removePurged(items: PurgeRequest[]): Promise<void> {
  return removeLocally(items.map((i) => ({ entity: i.entity, entityId: i.id })), true)
}

/**
 * Send queued purges; called by the sync loop after a successful exchange. When
 * every item in the local Trash is queued (Empty Trash while offline, or after
 * its request failed), one Empty Trash request goes instead of one per item.
 */
export async function flushPendingPurges(): Promise<void> {
  const list = await pendingPurges()
  if (list.length === 0 || isOffline()) return
  // Restored while queued: the user changed their mind, drop the request.
  const trashed = await trashedRequests()
  const inTrash = new Set(trashed.map((p) => `${p.entity}:${p.id}`))
  const wanted = list.filter((p) => inTrash.has(`${p.entity}:${p.id}`))
  if (wanted.length > 1 && wanted.length === trashed.length) {
    try {
      await api.emptyTrash()
      await setPendingPurges([])
      pullPurged()
    } catch (err) {
      // Other refusals are dropped: retrying cannot succeed.
      if (!isNetworkError(err)) await setPendingPurges([])
    }
    return
  }
  const left: PurgeRequest[] = []
  const done: PurgeRequest[] = []
  for (const it of wanted) {
    try {
      if (await purgeOne(it)) done.push(it)
    } catch (err) {
      if (isNetworkError(err)) left.push(it)
      // Other refusals (forbidden) are dropped: retrying cannot succeed.
    }
  }
  await removePurged(done)
  await setPendingPurges(left)
}

/**
 * Delete purged entities from the local store together with any queued ops and
 * pending purge requests for them. `cascade` also removes what the server purges
 * with them (tasks of a project, deleted descendants of a task, their reminders);
 * the sync response's `purged` list already names every cascaded entity.
 */
export async function removeLocally(list: { entity: Entity; entityId: string }[], cascade = false): Promise<void> {
  if (list.length === 0) return
  await db.transaction('rw', [...entityTables(), db.attachmentBlobs, db.outbox, db.meta], async () => {
    const gone = new Map<string, Entity>()
    // project_prefs share their project's id (activity-feed): they go with a purged
    // project and are tracked apart so they never shadow the project in `gone`.
    const prefs = new Set<string>()
    for (const p of list) {
      if (p.entity === 'project_prefs' || p.entity === 'project') prefs.add(p.entityId)
      if (p.entity !== 'project_prefs') gone.set(p.entityId, p.entity)
    }
    if (prefs.size) {
      await db.prefs.bulkDelete([...prefs])
      const queuedPrefs = await db.outbox.filter((o) => o.entity === 'project_prefs' && prefs.has(o.entityId)).primaryKeys()
      await db.outbox.bulkDelete(queuedPrefs as number[])
    }
    if (cascade) {
      const tasks = await db.tasks.toArray()
      const taskIds = new Set<string>()
      for (const p of list) {
        if (p.entity === 'project') for (const tk of tasks) if (tk.project_id === p.entityId) taskIds.add(tk.id)
        if (p.entity === 'task') taskIds.add(p.entityId)
      }
      // Deleted descendants of purged tasks.
      let grew = true
      while (grew) {
        grew = false
        for (const item of tasks) {
          if (!taskIds.has(item.id) && item.parent_id && taskIds.has(item.parent_id) && item.deleted_at) {
            taskIds.add(item.id)
            grew = true
          }
        }
      }
      for (const id of taskIds) gone.set(id, 'task')
      for (const r of await db.reminders.toArray()) if (taskIds.has(r.task_id)) gone.set(r.id, 'reminder')
      // Sections of purged projects (board-view), and their notes (notes-overview D10).
      for (const p of list) {
        if (p.entity !== 'project') continue
        for (const s of await db.sections.where('project_id').equals(p.entityId).primaryKeys()) gone.set(s as string, 'section')
        for (const n of await db.notes.where('project_id').equals(p.entityId).primaryKeys()) gone.set(n as string, 'note')
      }
      // Comments go with their task (comments-and-activity).
      for (const id of await db.comments.where('task_id').anyOf([...taskIds]).primaryKeys()) gone.set(id as string, 'comment')
      // Attachments too (attachments D13).
      for (const id of await db.attachments.where('task_id').anyOf([...taskIds]).primaryKeys()) gone.set(id as string, 'attachment')
    }
    const byEntity: Record<string, string[]> = {}
    for (const [id, entity] of gone) (byEntity[entity] ??= []).push(id)
    if (byEntity.task) await db.tasks.bulkDelete(byEntity.task)
    if (byEntity.project) await db.projects.bulkDelete(byEntity.project)
    if (byEntity.reminder) await db.reminders.bulkDelete(byEntity.reminder)
    if (byEntity.label) await db.labels.bulkDelete(byEntity.label)
    if (byEntity.view) await db.views.bulkDelete(byEntity.view)
    if (byEntity.section) await db.sections.bulkDelete(byEntity.section)
    if (byEntity.note) await db.notes.bulkDelete(byEntity.note)
    if (byEntity.comment) await db.comments.bulkDelete(byEntity.comment)
    if (byEntity.attachment) {
      await db.attachments.bulkDelete(byEntity.attachment)
      await db.attachmentBlobs.bulkDelete(byEntity.attachment)
    }
    // Purged history is gone from the server's log; drop the local activity too.
    await forgetEntities(gone.keys())
    const queued = await db.outbox.filter((o) => gone.get(o.entityId) === o.entity).primaryKeys()
    await db.outbox.bulkDelete(queued as number[])
    const pending = ((await db.meta.get(PENDING_PURGES_KEY))?.value as PurgeRequest[] | undefined) ?? []
    const left = pending.filter((p) => gone.get(p.id) !== p.entity)
    if (left.length !== pending.length) await db.meta.put({ key: PENDING_PURGES_KEY, value: left })
  })
}
