// A task in an event's popover: one line that opens the task.
import type { Task } from '../../lib/types'
import { formatShort } from '../../lib/dates'
import { Icon } from '../../ui'
import { openTaskPanel } from '../panel'

export function EventTaskRow({ task, onDone }: { task: Task; onDone?: () => void }) {
  return (
    <button type="button" data-event-task={task.id}
      className="flex w-full min-w-0 items-center gap-2 rounded-control py-1 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
      onClick={() => { onDone?.(); openTaskPanel(task.id) }}>
      <span className="flex w-6 shrink-0 justify-center"><Icon name={task.completed_at ? 'circle-check-big' : 'circle'} size="sm" className="text-faint" /></span>
      <span className={`min-w-0 flex-1 truncate ${task.completed_at ? 'text-muted line-through' : ''}`}>{task.title}</span>
      {task.due && <span className="shrink-0 text-meta text-muted">{formatShort(task.due.date)}</span>}
    </button>
  )
}
