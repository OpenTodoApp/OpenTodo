// Task rows of the Loop home's moves (loop-guided-dashboard D4): ordinary rows that
// complete in place and open the task beside the page, as in the method views.
import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { resolveLabels } from '../../../lib/labels'
import { useAllLabels, useAllProjects } from '../../../lib/localData'
import { hasTimeColumn } from '../../../lib/rowTime'
import { listSlotsOff } from '../../../lib/rowSlots'
import { completeWithUndo } from '../../undoable'
import type { Task } from '../../../lib/types'
import { act } from '../../actionError'
import { openFromRow } from '../../sidePanel'
import { openTaskPage } from '../../taskTrail'
import { TaskRow } from '../../TaskRow'
import { Icon } from '../../../ui'
import { navigate, routePath, type Route } from '../../router'

/** The rows of a short list, with the project shown on each. */
export function Rows({ tasks, label }: { tasks: readonly Task[]; label?: string }) {
  const labels = useAllLabels()
  const projects = useAllProjects()
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  // The time column (rows-v2 D2): one fact of the list.
  const timeColumn = hasTimeColumn(tasks)
  const slotsOff = listSlotsOff(tasks)
  return (
    <ul aria-label={label}>
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} project={task.project_id ? projectMap.get(task.project_id) : undefined} labels={resolveLabels(task.labels, labelMap)}
          showProject selected={false} timeColumn={timeColumn} slotsOff={slotsOff}
          onToggle={() => act(completeWithUndo(task.id, !task.completed_at))}
          onOpen={(e) => openFromRow(task.id, e)} onOpenPage={() => openTaskPage(task.id)} />
      ))}
    </ul>
  )
}

/** A small group heading inside a move, with its count beside it when given. */
export function GroupHeading({ id, children, count, end }: { id: string; children: ReactNode; count?: number; end?: ReactNode }) {
  return (
    <div className="mb-1 flex min-h-6 items-center gap-2 px-2">
      <h3 id={id} className="text-meta font-semibold text-muted">{children}</h3>
      {count !== undefined && <span className="text-meta tabular-nums text-faint" data-loop-group-count>{count}</span>}
      {end && <span className="ms-auto">{end}</span>}
    </div>
  )
}

/** One group of a move's card (loop-next-structure D4): groups are separated by the card's hairlines. */
export function MoveGroup({ id, title, count, end, children, ...rest }: { id: string; title: ReactNode; count?: number; end?: ReactNode; children: ReactNode } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <section aria-labelledby={id} className="px-2 py-3 sm:px-3" {...rest}>
      <GroupHeading id={id} count={count} end={end}>{title}</GroupHeading>
      {children}
    </section>
  )
}

/** The move's way out as the card's footer row (loop-next-structure D4): a link that opens its screen. */
export function MoveFooter({ route, children, ...rest }: { route: Route; children: ReactNode } & Record<`data-${string}`, string | undefined>) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(route)
  }
  return (
    <a href={routePath(route)} onClick={go} data-loop-footer {...rest}
      className="flex min-h-11 items-center gap-2 rounded-b-card border-t border-soft px-4 text-body font-medium text-accent outline-none hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-focus sm:px-5">
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <Icon name="arrow-right" className="shrink-0" />
    </a>
  )
}
