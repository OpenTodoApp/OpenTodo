// Copy tasks as text (GitHub issue #3472): the ticked tasks as a plain list, one per
// line, their open subtasks indented under them, in the order they were ticked in, the
// way pasting several lines makes several tasks. Read from the device, so it works offline.
import { readTicked } from './bulk'
import { t } from './i18n'
import type { Task } from './types'

/** The lines for `tasks` and their open subtasks, `- ` before each title, two spaces per level. */
export function tasksAsText(tasks: readonly Task[], all: readonly Task[]): string {
  const children = new Map<string, Task[]>()
  for (const task of all) {
    if (!task.parent_id || task.deleted_at || task.completed_at) continue
    const list = children.get(task.parent_id) ?? []
    list.push(task)
    children.set(task.parent_id, list)
  }
  const picked = new Set(tasks.map((task) => task.id))
  const lines: string[] = []
  const seen = new Set<string>()
  const walk = (task: Task, depth: number) => {
    if (seen.has(task.id)) return
    seen.add(task.id)
    lines.push(`${'  '.repeat(depth)}- ${task.title.trim() || t('Untitled')}`)
    for (const child of [...(children.get(task.id) ?? [])].sort((a, b) => a.position - b.position)) walk(child, depth + 1)
  }
  // A ticked subtask whose parent is ticked too comes with its parent.
  const byId = new Map(all.map((task) => [task.id, task]))
  const under = (task: Task) => {
    for (let p = task.parent_id ? byId.get(task.parent_id) : undefined; p; p = p.parent_id ? byId.get(p.parent_id) : undefined) if (picked.has(p.id)) return true
    return false
  }
  for (const task of tasks) if (!under(task)) walk(task, 0)
  return lines.join('\n')
}

/** The text for the ticked tasks `ids`, read from the device. */
export async function tickedAsText(ids: readonly string[]): Promise<string> {
  const { tasks, all } = await readTicked(ids)
  return tasksAsText(tasks, all)
}
