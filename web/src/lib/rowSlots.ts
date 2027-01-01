// The slots of a list's property column (OpenSpec change sidebar-brand-and-row-grid,
// design D2; task-list-presentation "One row anatomy"). From 40 rem of row width every
// row of a list stands its properties in the same tracks: project, labels, estimate,
// date, assignee. A slot that is empty on a row keeps its width, so the columns never
// drift; a slot that no row of the list uses takes none. Which slots are unused is one
// fact of the whole list, decided here from its rows (never from the rows in view, so
// scrolling never moves a column), the same way the time column is. The answer errs
// towards keeping a slot: a hole is better than a value cut away.
import { useMemo } from 'react'
import { useAnyTracked } from './timeEntries'
import { originOf, rowOrigin } from './taskOrigin'
import type { RowProperty, Task } from './types'

/** The column's slots, then the row's end: `origin` is the trailing group, which takes no width when no row has an origin (list-alignment D4). */
export type RowSlot = 'project' | 'labels' | 'estimate' | 'date' | 'assignee' | 'origin'

type SlotFields = Pick<Task, 'id' | 'project_id' | 'labels' | 'estimate_minutes' | 'due' | 'sector' | 'start' | 'evening' | 'day_part' | 'assignee_id'> & Partial<Pick<Task, 'origin' | 'co_assignees'>>

export interface SlotOptions {
  /** The label whose view is open: its chip is left out of every row. */
  omitLabel?: string
  /** The properties the view's display options hide. */
  hidden?: readonly RowProperty[]
  /** Whether a dated task's row shows date words: false where its group heading names the day (Upcoming). */
  dateShown?: (task: SlotFields) => boolean
  /** The tasks with a link attachment the row shows in the trailing group when it has no origin (row-link). */
  links?: ReadonlyMap<string, unknown>
}

/** The slots a task's row fills, by its own fields (tracked time aside: see `useUnusedSlots`). */
function filled(task: SlotFields, omitLabel: string | undefined, dateShown?: (task: SlotFields) => boolean): RowSlot[] {
  const out: RowSlot[] = []
  if (task.project_id) out.push('project')
  if (task.labels?.some((l) => l !== omitLabel)) out.push('labels')
  if (task.estimate_minutes) out.push('estimate')
  // A due time stands in the date slot from 40 rem (calm-precise-desktop D2), also under a heading that names the day.
  if (task.due?.time || ((task.due || task.sector || task.start || task.evening || task.day_part) && (!dateShown || dateShown(task)))) out.push('date')
  if (task.assignee_id) out.push('assignee')
  if (rowOrigin(originOf(task))) out.push('origin')
  return out
}

const ALL: readonly RowSlot[] = ['project', 'labels', 'estimate', 'date', 'assignee', 'origin']

/**
 * The list's unused slots as the row's `slotsOff` value, space separated ("" when every
 * slot is used). `tracked` says whether some row shows tracked time in its estimate slot.
 * The value also carries `others` when a row has more than one person: the assignee slot
 * then widens for the whole list, so "MP +1" never runs into the date beside it.
 */
export function unusedSlots(tasks: Iterable<SlotFields>, opts: SlotOptions & { tracked?: boolean } = {}): string {
  const used = new Set<RowSlot>()
  if (opts.tracked) used.add('estimate')
  let others = false
  for (const task of tasks) {
    for (const slot of filled(task, opts.omitLabel, opts.dateShown)) used.add(slot)
    if (opts.links?.has(task.id)) used.add('origin')
    others ||= !!task.assignee_id && !!task.co_assignees?.some((id) => id && id !== task.assignee_id)
    if (used.size === ALL.length && others) break
  }
  const off = ALL.filter((s) => !used.has(s) || opts.hidden?.includes(s))
  return (others && !off.includes('assignee') ? [...off, 'others'] : off).join(' ')
}

/** `unusedSlots` for a smaller list that does not follow tracked time: its estimate slot always stays. */
export function listSlotsOff(tasks: Iterable<SlotFields>, omitLabel?: string, links?: ReadonlyMap<string, unknown>): string {
  return unusedSlots(tasks, { omitLabel, tracked: true, links })
}

/**
 * `unusedSlots` for a list, live: it changes only when a slot's use changes, so the rows
 * (memoized) keep their props. When a row shows tracked time the value also carries
 * `tracked`, which widens the estimate slot for the whole list so `22m / 5m` is never
 * cut (time-tracking "Tracked time over the estimate").
 */
export function useUnusedSlots(tasks: readonly SlotFields[] | undefined, opts: SlotOptions = {}): string {
  const { omitLabel, hidden, dateShown, links } = opts
  const base = useMemo(() => unusedSlots(tasks ?? [], { omitLabel, hidden, dateShown, links }), [tasks, omitLabel, hidden, dateShown, links])
  const ids = useMemo(() => (tasks && !hidden?.includes('estimate') ? tasks.map((t) => t.id) : null), [tasks, hidden])
  const tracked = useAnyTracked(ids)
  return tracked ? [...base.split(' ').filter((s) => s && s !== 'estimate'), 'tracked'].join(' ') : base
}
