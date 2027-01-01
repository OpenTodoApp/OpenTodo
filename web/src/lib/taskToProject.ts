// Turning a task into a project (GitHub issue #1499), loaded with its first use.
import { readTicked } from './bulk'
import { planProject, type Change } from './ops'
import { membershipMap } from './sharing'
import { descendants } from './tree'
import { t } from './i18n'
import { apply, canTurnIntoProject, type UndoableResult } from './undoActions'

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
