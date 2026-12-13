// When a completed task was completed, changed as one step of undo history (OpenSpec change
// completed-at-edit). Its own module so it loads with the lazy Completed editor, not the first load.
import { db } from './db'
import { t } from './i18n'
import { apply, type UndoableResult } from './undoActions'

/** Who completed it stays as it was; an open task, or the same instant, records nothing. */
export async function completedAtUndoable(id: string, at: number): Promise<UndoableResult> {
  const task = await db.tasks.get(id)
  if (!task?.completed_at || task.completed_at === at) return { entry: null, label: '' }
  return apply([{ entity: 'task', entityId: id, patch: { completed_at: at, completed_by: task.completed_by ?? null } }], t('Task updated'))
}
