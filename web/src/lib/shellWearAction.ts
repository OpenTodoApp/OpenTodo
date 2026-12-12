import { logicalToday } from './dates'
import { db, getMeta, localEpoch, setMeta } from './db'
import { loadRichText } from './docfields'
import { encryptionSnapshot } from './e2ee'
import { planAmount } from './habitAmounts'
import { planLog, planPastDay, planUncheck } from './habitLog'
import { habitDays, habitGoal, isOpenHabit } from './habits'
import { lineageOf } from './lineage'
import { lineageRows } from './lineageRows'
import { fromISO, isValidDate } from './nlp/dates'
import { getDeviceId, mutateMany, mutationTables, setTaskCompleted, updateTask } from './ops'
import { canEditTask, membershipMap } from './sharing'
import { has, shell, type ShellWearResult } from './shell'
import type { Task } from './types'

const receiptsKey = 'wear-action-receipts'
const receiptLimit = 128
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

type TaskEdit = Partial<Pick<Task, 'title' | 'priority' | 'due' | 'project_id' | 'workspace_id' | 'labels'>>

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function json(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'string' || value.length > 10_000) return null
  try { return object(JSON.parse(value)) } catch { return null }
}

function day(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && isValidDate(...fromISO(value))
}

function taskEdit(a: Record<string, unknown>): TaskEdit | null {
  const legacy = a.kind === 'legacyEdit'
  const fields = legacy ? object(a.patch) : {
    title: a.title, priority: a.priority, due: a.dueDate == null ? null : { date: a.dueDate, time: a.dueTime },
    project_id: a.projectId ?? null, workspace_id: a.workspaceId, labels: a.labels ?? [],
  }
  if (!fields) return null
  const selected = Array.isArray(a.fields) ? new Set(a.fields) : new Set(Object.keys(fields))
  const edit: TaskEdit = {}
  if (selected.has('title')) {
    if (typeof fields.title !== 'string' || !fields.title.trim() || fields.title.length > 200) return null
    edit.title = fields.title.trim()
  }
  if (selected.has('priority')) {
    const p = fields.priority
    if (p !== 1 && p !== 2 && p !== 3 && p !== 4) return null
    edit.priority = p
  }
  if (selected.has('due')) {
    const due = object(fields.due)
    if (fields.due === null) edit.due = null
    else if (!due || !day(due.date) || (due.time != null && (typeof due.time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(due.time)))) return null
    else edit.due = { date: due.date, ...(typeof due.time === 'string' ? { time: due.time } : {}) }
  }
  if (selected.has('project_id')) {
    if (fields.project_id !== null && (typeof fields.project_id !== 'string' || !fields.project_id)) return null
    edit.project_id = fields.project_id
  }
  // With a project the engine derives the scope from the project. An Inbox
  // destination can carry its workspace independently.
  if (edit.project_id == null && selected.has('workspace_id') && typeof fields.workspace_id === 'string' && fields.workspace_id) {
    edit.workspace_id = fields.workspace_id
  }
  if (selected.has('labels')) {
    if (!Array.isArray(fields.labels) || fields.labels.length > 20 || !fields.labels.every((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 100)) return null
    edit.labels = [...new Set(fields.labels)]
  }
  return edit
}

async function applyHabit(task: Task, a: Record<string, unknown>, now: number, receivedAt: number): Promise<boolean> {
  if (!isOpenHabit(task)) return false
  const old = a.kind === 'legacyHabit' ? object(a.patch) : null
  if (a.kind === 'legacyHabit' && !old) return false
  const today = logicalToday(undefined, now)
  const date = (old ? old.date : a.date) ?? logicalToday(undefined, receivedAt)
  if (!day(date) || date > today) return false
  const amount = old ? old.set_amount : a.amount
  if (amount != null && (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0)) return false
  const rows = await lineageRows(task.id)
  const state = habitDays(task, rows, date, date, today)[0]?.state
  const checked = old ? old.state === 'done' : typeof a.checked === 'boolean' ? a.checked : state !== 'done' && state !== 'tiny'
  const goal = habitGoal(task)
  if (goal > 0) {
    const ids = lineageOf(task, rows).map((piece) => piece.task.id)
    const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
    const plan = planAmount(task, rows, tallies, date, { exact: typeof amount === 'number' ? amount : checked ? goal : 0 }, await getDeviceId(), now, today)
    if (!plan) return false
    await mutateMany(plan.changes)
    return true
  }
  if (amount != null) return false
  if (checked && state === 'done') return true
  const changes = checked ? planLog(task, rows, date, 'done', '', now, today) :
    date === today ? planUncheck(task, rows, date, now) : planPastDay(task, rows, date, 'clear', now, today)
  if (typeof changes === 'string') return false
  if (changes) await mutateMany(changes)
  return true
}

async function apply(a: Record<string, unknown>, now: number, receivedAt: number): Promise<boolean> {
  if (typeof a.id !== 'string' || !a.id || a.id.length > 200) return false
  const task = await db.tasks.get(a.id)
  if (!task || task.deleted_at) return false
  const memberships = await membershipMap()
  if (!canEditTask(task, memberships)) return false
  if (a.kind === 'habit' || a.kind === 'legacyHabit') return applyHabit(task, a, now, receivedAt)
  if (a.kind === 'uncomplete' || (a.kind === 'legacyEdit' && object(a.patch)?.completed_at === null)) {
    if (task.completed_at != null) await setTaskCompleted(task.id, false)
    return true
  }
  // One old message fallback stored completion as a REST patch.
  if (a.kind === 'legacyEdit' && typeof object(a.patch)?.completed_at === 'number') {
    if (!task.completed_at) await setTaskCompleted(task.id, true)
    return true
  }
  if (a.kind !== 'edit' && a.kind !== 'legacyEdit') return false
  const edit = taskEdit(a)
  if (!edit) return false
  if (edit.project_id) {
    const project = await db.projects.get(edit.project_id)
    if (!project || project.deleted_at || project.archived || !canEditTask({ project_id: project.id }, memberships)) return false
  }
  if (edit.workspace_id && !(await db.workspaces.get(edit.workspace_id))) return false
  if (Object.keys(edit).length) await updateTask(task.id, edit)
  return true
}

/** Reads the command only from the background bridge after the signed-in shell mounts. */
export async function applyPendingWearAction(stopped: () => boolean): Promise<ShellWearResult | undefined> {
  if (!has('background') || !has('wear-action')) return undefined
  const epoch = localEpoch()
  const pending = json(await shell()?.wearAction?.())
  const id = pending?.id
  if (typeof id !== 'string' || !uuid.test(id)) return undefined
  const action = json(pending?.action)
  if (!action) return { id, status: 'rejected' }
  const locked = () => {
    const enc = encryptionSnapshot()
    return enc.enabled && !enc.unlocked
  }
  if (stopped() || localEpoch() !== epoch || locked()) return undefined
  // Project moves may copy a note document. Warm async dependencies before
  // starting the transaction that commits both the outbox and the receipt.
  await getDeviceId()
  if (action.projectId || object(action.patch)?.project_id) await loadRichText()
  const status = await db.transaction('rw', [...mutationTables(), db.memberships, db.workspaces, db.workspaceMembers, db.groups], async () => {
    if (stopped() || localEpoch() !== epoch || locked()) return undefined
    const receipts = await getMeta<string[]>(receiptsKey, [])
    if (receipts.includes(id)) return 'applied'
    const now = Date.now()
    const received = pending?.receivedAt
    const receivedAt = typeof received === 'number' && received > 0 && received <= now ? received : now
    if (!(await apply(action, now, receivedAt))) return 'rejected'
    await setMeta(receiptsKey, [...receipts.slice(1 - receiptLimit), id])
    return 'applied'
  })
  return status ? { id, status } : undefined
}
