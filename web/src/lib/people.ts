// The people of a task (OpenSpec change multiple-assignees, design D1): its
// assignee and its co-assignees, each once, the assignee first. Every question
// "is this task assigned to X" asks this, never assignee_id alone, so a
// co-assignee counts everywhere. The Go twin is internal/sync/people.go; both
// read people.vectors.json.

type WithPeople = { assignee_id?: string | null; co_assignees?: readonly string[] | null }

/** The account ids a task is assigned to, the assignee first, each once. */
export function taskPeople(task: WithPeople): string[] {
  const out: string[] = []
  if (task.assignee_id) out.push(task.assignee_id)
  for (const id of task.co_assignees ?? []) if (id && !out.includes(id)) out.push(id)
  return out
}

/** Whether `user` is one of the task's people. */
export function isAssignedTo(task: WithPeople, user: string | null | undefined): boolean {
  return !!user && taskPeople(task).includes(user)
}

/** Whether the task has people and `me` is not one of them: the personal views leave it out. */
export function assignedToOthersOnly(task: WithPeople, me: string | null | undefined): boolean {
  const people = taskPeople(task)
  return people.length > 0 && !(!!me && people.includes(me))
}

/** Whether the task is assigned to anyone. */
export const hasPeople = (task: WithPeople): boolean => taskPeople(task).length > 0

// People outside the app (OpenSpec change people-outside-the-app, design D1): a name
// typed on the task, never a member, never contacted. It counts as "waiting on
// someone": Waiting lists it under the name, and it is not a next action.

type WithWaiting = { waiting_on?: string | null; waiting_since?: string | null; _e2ee?: { raw?: Record<string, unknown> } }

/** The name of the person outside the app the task waits on, trimmed; null for none or an unreadable encrypted name. */
export function waitingOn(task: WithWaiting): string | null {
  if (task._e2ee?.raw?.waiting_on) return null
  const name = (task.waiting_on ?? '').trim()
  return name || null
}

/** Whole days since the task started waiting, 0 on the day (and for a date in the future or none). */
export function waitingDays(task: WithWaiting, today: string): number {
  const since = task.waiting_since
  if (!since || !/^\d{4}-\d{2}-\d{2}$/.test(since) || since >= today) return 0
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / 86_400_000)
}

/** The names already used on tasks, most used first, each once whatever its case: what the picker suggests. */
export function outsideNames(tasks: Iterable<WithWaiting & { deleted_at?: number | null }>): string[] {
  const seen = new Map<string, { name: string; n: number }>()
  for (const task of tasks) {
    if (task.deleted_at) continue
    const name = waitingOn(task)
    if (!name) continue
    const key = name.toLocaleLowerCase()
    const hit = seen.get(key)
    if (hit) hit.n++
    else seen.set(key, { name, n: 1 })
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((x) => x.name)
}

/** The longest name kept, in characters: a name, not a note. */
export const WAITING_NAME_MAX = 80
