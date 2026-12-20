// Copy subtasks to a project (OpenSpec change copy-subtasks, GitHub issue #2738):
// the open subtasks of the chosen tasks become top-level tasks of another
// project, a new one or the Inbox, one task per title. The sources stay as they
// are, so a list of recipes makes a shopping list again and again. One undoable
// batch of ordinary ops, so it works offline and converges like any created task.
// Loaded only when the action is picked (bundle-budget).
import { readTicked, toProposed } from './bulk'
import { t } from './i18n'
import { planNewTasks, planProject, type Change } from './ops'
import { membershipMap } from './sharing'
import type { Task } from './types'
import { applyBatch } from './undo'
import type { UndoableResult } from './undoActions'

/** Where the copies go: a project (null: the Inbox), or a new project with this name. */
export type CopyTarget = { projectId: string | null; name: string } | { newProject: string }

/** The title two tasks share when they are the same item ("Cheese" and " cheese "). */
const titleKey = (title: string) => title.trim().toLocaleLowerCase()

/**
 * The open direct subtasks of `tasks`, in the tasks' order and then each one's
 * own order, one per title, leaving out titles in `taken` (the open top-level
 * tasks already in the destination).
 */
export function subtasksToCopy(tasks: readonly Task[], all: readonly Task[], taken: ReadonlySet<string> = new Set()): Task[] {
  const seen = new Set(taken)
  const out: Task[] = []
  for (const parent of tasks) {
    const children = all.filter((c) => c.parent_id === parent.id && !c.completed_at && !c.deleted_at).sort((a, b) => a.position - b.position)
    for (const c of children) {
      const key = titleKey(c.title)
      if (!key || seen.has(key)) continue
      seen.add(key)
      out.push(c)
    }
  }
  return out
}

/**
 * Copies the open subtasks of `ids` to `target` as one undoable batch (a new
 * project is created in the same batch). Each copy keeps its title, notes,
 * priority, labels and estimate; dates, repeats and assignees stay behind.
 */
export async function copySubtasks(ids: readonly string[], target: CopyTarget): Promise<UndoableResult & { projectId: string | null; count: number }> {
  const { tasks, all } = await readTicked(ids)
  const changes: Change[] = []
  let projectId: string | null
  let name: string
  if ('newProject' in target) {
    const planned = await planProject({ name: target.newProject })
    changes.push(planned.change)
    projectId = planned.id
    name = target.newProject.trim()
  } else {
    projectId = target.projectId
    name = target.name
  }
  const inTarget = all.filter((tk) => (tk.project_id ?? null) === projectId && !tk.parent_id && !tk.completed_at)
  const copies = subtasksToCopy(tasks, all, new Set(inTarget.map((tk) => titleKey(tk.title))))
  const planned = await planNewTasks(copies.map((c) => ({
    title: c.title, description: c.description ?? '', project_id: projectId, priority: c.priority, labels: c.labels ?? [], estimate_minutes: c.estimate_minutes ?? null,
  })))
  changes.push(...planned.changes)
  const label = t('Copied {subtasks} to {target}', { subtasks: t('{n, plural, one {# subtask} other {# subtasks}}', { n: copies.length }), target: projectId ? name : t('Inbox') })
  const entry = changes.length ? await applyBatch(await toProposed(changes, await membershipMap()), { source: 'action', label }) : null
  return { entry, label, projectId, count: copies.length }
}
