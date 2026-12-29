// "Add a subtask" under a row (`a`, the row menu, the line under a parent's subtasks),
// loaded with the first one that opens (TaskListRow's SubtaskInput).
import { t } from '../../lib/i18n'
import { createSubtask } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { AddLine } from './AddLine'

/** Inline "Add subtask" line under a row; each entry is the parent's last subtask. */
export default function SubtaskInput({ parent, depth, timeColumn, onClose }: { parent: Task; depth: number; timeColumn?: boolean; onClose: (escape: boolean) => void }) {
  return <AddLine depth={depth} timeColumn={timeColumn} onClose={onClose} label={t('Add a subtask')} projectId={parent.project_id} projectFixed={t('A subtask stays in its parent’s project')} add={(input) => createSubtask(parent.id, input)}
    placeholder={parent.title ? t('Add a subtask to {title}…', { title: parent.title }) : t('Add a subtask to this task…')} />
}
