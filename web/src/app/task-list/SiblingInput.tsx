// The inline "Add task below" line after a row and its subtasks (OpenSpec change
// add-below, GitHub issue 1036): each entry lands right after the previous one, a
// sibling of `anchor`, and the list moves the line under it (belowLine.ts). Loaded
// when the line first opens.
import { createTaskAfter } from '../../lib/createAfter'
import { t } from '../../lib/i18n'
import type { Task } from '../../lib/types'
import { AddLine } from './AddLine'

export default function SiblingInput({ anchor, after, depth, timeColumn, onAdded, onClose }: { anchor: Task; after: string; depth: number; timeColumn?: boolean; onAdded: (anchor: string, id: string) => void; onClose: () => void }) {
  return <AddLine depth={depth} timeColumn={timeColumn} onClose={onClose} label={t('Add task below')} projectId={anchor.project_id} projectFixed={t('Stays in the project of the task above')} add={async (input) => onAdded(anchor.id, await createTaskAfter(anchor, after, input))}
    placeholder={anchor.title ? t('Add a task below {title}…', { title: anchor.title }) : t('Add a task below this one…')} />
}
