import { type ComponentProps, memo, Suspense, use, useEffect, useMemo, useRef } from 'react'
import { t } from '../../lib/i18n'
import { preloadable } from '../../lib/lazy'
import { resolveLabels } from '../../lib/labels'
import type { Label, Task } from '../../lib/types'
import { Icon } from '../../ui'
import { isGhost, useDeparture } from '../motion'
import { rowIndent, TaskRow, type RowMotion, type TaskRowProps } from '../TaskRow'
import type { RowClickIntent } from '../rowClick'
import { UrgencyChip, UrgencyContext } from '../useUrgency'
import { useHeldRow } from '../../lib/inboxHold'

/** The list's row handlers, stable for the life of the list (large-list-performance D1). */
export interface RowActions {
  toggle: (task: Task) => void
  toggleCollapse: (id: string) => void
  /** Selects, edits, or opens the task according to the row's activation. */
  open: (id: string, e?: React.MouseEvent, intent?: RowClickIntent) => void
  /** A double-click: the task's page (row-click-modes D2). */
  openPage: (id: string) => void
  editTitle: (id: string) => void
  tick: (id: string, range: boolean) => void
  drag: (e: React.PointerEvent, task: Task) => void
  /** A press on the row's touch grip: hold selects, hold then move drags (bulk-actions on touch). */
  grip: (e: React.PointerEvent, task: Task) => void
  /** A tap on the grip: tick the row and enter Select mode. */
  gripTap: (task: Task) => void
  /** Opens the row menu for the task, as `.` does (rows-v2: the revealed More action). */
  more: (id: string, from: HTMLElement) => void
  /** Shows or hides the task's details under its row (row-expand D4). */
  expand: (id: string) => void
  /** A right-click on this row: the actions menu at the pointer (task-row-context-menu). */
  context: (e: React.MouseEvent, task: Task) => void
  /** A touch hold's release: the same menu at the finger, with no event to guard (task-row-context-menu). */
  contextAt: (task: Task, x: number, y: number, row: HTMLElement) => void
}

type TaskListRowProps = Omit<TaskRowProps, 'motion' | 'labels' | 'onToggle' | 'onOpen' | 'onOpenPage' | 'onEditTitle' | 'onEdit' | 'onTick' | 'onToggleCollapse' | 'onPointerDown' | 'onGripDown' | 'onGripClick' | 'dropKey' | 'actions' | 'onMore' | 'onExpand'> & {
  labelMap: Map<string, Label>
  /** The row can be picked up (to a sidebar project or label, ux-feedback-2 D4). */
  draggable: boolean
  /** Other rows can be dropped on it (a manually ordered list). */
  reorderable: boolean
  /** Tree list: rows with children get the collapse chevron. */
  collapsible: boolean
  /** The row can show its details under it (row-expand): list rows, not cards or departing rows. */
  expandable: boolean
  swipeEditTitle?: boolean
  /** The list edits rows in place: the revealed Edit action (row-edit-action D1). */
  editInPlace?: boolean
  handlers: RowActions
}

/**
 * The sequence a row plays: a ghost departs, a completed row that stayed rolled forward,
 * Undo restores (motion-v2 D2, D3).
 */
export function rowMotion(task: Task, departure: ReturnType<typeof useDeparture>): RowMotion | undefined {
  if (isGhost(task)) return 'leave'
  if (departure === 'restored') return 'restored'
  if (departure === 'leave' && !task.completed_at) return 'rolled'
  return undefined
}

/**
 * One list row, memoized: every prop is a primitive, a stable object from the
 * list's maps, or the stable `handlers`, so moving the cursor re-renders only the
 * rows whose `selected` changed. The row follows its own task's completion sequence,
 * so a click on its checkbox draws this row only (list-rendering-at-scale D7).
 */
export const TaskListRow = memo(function TaskListRow({ task, labelMap, draggable, reorderable, collapsible, expandable, swipeEditTitle, editInPlace, handlers: actions, ...rest }: TaskListRowProps) {
  const labels = useMemo(() => resolveLabels(task.labels, labelMap), [task.labels, labelMap])
  const departure = useDeparture(task.id)
  // Scheduled out of the Inbox while it is on screen: dimmed until the user leaves (inbox-scheduled-held D2).
  const held = useHeldRow(task)
  // Under the urgency order a top-level row shows its score (urgency-sort D4).
  const urgency = use(UrgencyContext)
  // A departing row leaves by itself when its moment ends (or Undo turns it into a
  // restore): the list does not draw again for it, so a completion draws the list
  // once, when the task leaves its data (incremental-list-updates D4).
  if (isGhost(task) && departure !== 'leave') return null
  const motion = rowMotion(task, departure)
  return (
    <TaskRow
      {...rest}
      motion={motion}
      held={held}
      task={task}
      labels={labels}
      onPointerDown={draggable ? (e) => actions.drag(e, task) : undefined}
      onGripDown={draggable ? (e) => actions.grip(e, task) : undefined}
      onGripClick={draggable ? () => actions.gripTap(task) : undefined}
      onContextMenu={(e) => actions.context(e, task)}
      onRowMenu={(x, y, row) => actions.contextAt(task, x, y, row)}
      dropKey={reorderable ? `task:${task.id}` : undefined}
      onToggle={() => actions.toggle(task)}
      onToggleCollapse={collapsible ? () => actions.toggleCollapse(task.id) : undefined}
      selectOnClick
      onOpen={(e, intent) => actions.open(task.id, e, intent)}
      onOpenPage={() => actions.openPage(task.id)}
      onEditTitle={swipeEditTitle ? () => actions.editTitle(task.id) : undefined}
      onEdit={editInPlace ? () => actions.editTitle(task.id) : undefined}
      onTick={rest.contextual ? undefined : (range) => actions.tick(task.id, range)}
      onMore={(from) => actions.more(task.id, from)}
      onExpand={expandable ? () => actions.expand(task.id) : undefined}
      score={urgency && !rest.depth && rest.shape !== 'card' ? <UrgencyChip of={urgency} task={task} /> : undefined}
    />
  )
})

/** The lines' parsing is loaded with the first one, and fetched ahead on idle (preloadSubtaskInput). */
const SubtaskInputPart = preloadable(() => import('./SubtaskInput'))
export const preloadSubtaskInput = SubtaskInputPart.preload

/** Inline "Add subtask" line under a row; each entry is the parent's last subtask. */
export function SubtaskInput(props: ComponentProps<typeof SubtaskInputPart>) {
  return <Suspense fallback={null}><SubtaskInputPart {...props} /></Suspense>
}

/**
 * The muted "Add a subtask" line at the end of a parent's visible subtasks
 * (quick-subtask-add): a ghost that swaps to the same input `a` opens, drawn for the
 * selected parent (index.css). Laid out like a row: the "+" in
 * the child's checkbox slot and the label at the title column, time column included.
 */
export function SubtaskAddLine({ parent, depth, timeColumn = false, selected, open, onOpen, onClose }: { parent: Task; depth: number; timeColumn?: boolean; selected: boolean; open: boolean; onOpen: () => void; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  // Escape hands the muted line back focused; a blur close leaves focus where it went.
  const returnFocus = useRef(false)
  useEffect(() => { if (!open && returnFocus.current) { returnFocus.current = false; button.current?.focus() } }, [open])
  return (
    <div data-subtask-add-line data-line-selected={selected || open || undefined}>
      {open
        ? <SubtaskInput parent={parent} depth={depth} timeColumn={timeColumn} onClose={(escape) => { if (escape) returnFocus.current = true; onClose() }} />
        : (
          <button
            ref={button}
            type="button"
            aria-label={parent.title ? t('Add a subtask to {title}', { title: parent.title }) : t('Add a subtask to this task')}
            className="row-pad flex min-h-8 w-full items-start gap-2 rounded-control px-2 text-start text-faint hover:text-default pointer-coarse:min-h-11 pointer-coarse:items-center"
            style={{ paddingInlineStart: rowIndent(depth) }}
            onClick={onOpen}
          >
            <span aria-hidden className="row-lead" />
            <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center"><Icon name="plus" size="sm" /></span>
            {timeColumn && <span aria-hidden data-row-time="" className="mt-px flex h-5 w-(--row-time-w) shrink-0 items-center" />}
            <span className="mt-0.5 flex h-5 items-center text-meta">{t('Add a subtask')}</span>
          </button>
        )}
    </div>
  )
}
