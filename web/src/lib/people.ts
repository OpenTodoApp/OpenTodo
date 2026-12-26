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
