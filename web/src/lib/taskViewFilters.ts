// The Unfinished and In Progress views' query conditions (OpenSpec change
// unfinished-inprogress-filters): the same idea as the Completed view's own options
// (completedDisplay), kept per view on this device and never synced. Pure filtering
// and ordering over local data, offline included. Multi-select within one condition
// is OR; the conditions themselves are AND.
import { createPersistedStore } from './deviceStorage'
import { foldSearch } from './completedDisplay'
import { addDaysISO, daysInMonth, pad } from './dateParts'
import { compareDueThenPriority } from './ordering'
import type { Label, Task } from './types'

export type TaskViewKind = 'unfinished' | 'in-progress'
export type OverdueBucket = '1-7' | '8-30' | 'over-30'
export type DeadlineWindow = 'today' | 'week' | 'month' | 'later' | 'none'

export const OVERDUE_BUCKETS: readonly OverdueBucket[] = ['1-7', '8-30', 'over-30']
export const DEADLINE_WINDOWS: readonly DeadlineWindow[] = ['today', 'week', 'month', 'later', 'none']

/** The fixed label groups the bar offers, even when the library has no such labels yet. */
export const TYPE_VALUES = ['需求', '优化', '缺陷'] as const
export const SIDE_VALUES = ['大屏', '后台', 'APP'] as const
export type TypeValue = (typeof TYPE_VALUES)[number]
export type SideValue = (typeof SIDE_VALUES)[number]

export interface TaskViewFilterState {
  query: string
  /** Project ids; '' is the task without a project (未归项目). */
  projects: string[]
  /** Section ids; '' is a task in no section. */
  sections: string[]
  /** Assignee account ids; '' is an unassigned task. */
  assignees: string[]
  /** Fixed 类型 label values (需求 / 优化 / 缺陷). */
  labelTypes: TypeValue[]
  /** Fixed 端 label values (大屏 / 后台 / APP). */
  labelSides: SideValue[]
  /** Other live label ids, matched by id or name. */
  labels: string[]
  /** Required completion date range, YYYY-MM-DD; '' is open-ended. */
  deadlineFrom: string
  deadlineTo: string
  /** Unfinished only: how many days past the deadline. */
  overdue: OverdueBucket[]
  /** In Progress only: which deadline window the task falls in. */
  deadlineWindows: DeadlineWindow[]
}

export const EMPTY_TASK_VIEW_FILTER: TaskViewFilterState = {
  query: '', projects: [], sections: [], assignees: [],
  labelTypes: [], labelSides: [], labels: [],
  deadlineFrom: '', deadlineTo: '', overdue: [], deadlineWindows: [],
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [])
const dateOnly = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T[] => strings(v).filter((x): x is T => (allowed as readonly string[]).includes(x))

/** A stored value, or the empty filter when absent or not understood. */
export function parseTaskViewFilter(raw: string | null): TaskViewFilterState {
  if (!raw) return EMPTY_TASK_VIEW_FILTER
  try {
    const v = JSON.parse(raw) as Partial<TaskViewFilterState>
    return {
      query: typeof v.query === 'string' ? v.query : '',
      projects: strings(v.projects),
      sections: strings(v.sections),
      assignees: strings(v.assignees),
      labelTypes: pick(v.labelTypes, TYPE_VALUES),
      labelSides: pick(v.labelSides, SIDE_VALUES),
      labels: strings(v.labels),
      deadlineFrom: dateOnly(v.deadlineFrom),
      deadlineTo: dateOnly(v.deadlineTo),
      overdue: pick(v.overdue, OVERDUE_BUCKETS),
      deadlineWindows: pick(v.deadlineWindows, DEADLINE_WINDOWS),
    }
  } catch {
    return EMPTY_TASK_VIEW_FILTER
  }
}

/** Is any condition active for this view? The other view's own buckets are ignored. */
export function isTaskViewFilterActive(f: TaskViewFilterState, view: TaskViewKind): boolean {
  return f.query.trim() !== '' || f.projects.length > 0 || f.sections.length > 0 || f.assignees.length > 0
    || f.labelTypes.length > 0 || f.labelSides.length > 0 || f.labels.length > 0
    || f.deadlineFrom !== '' || f.deadlineTo !== ''
    || (view === 'unfinished' ? f.overdue.length > 0 : f.deadlineWindows.length > 0)
}

const storeOf = (view: TaskViewKind) => createPersistedStore<TaskViewFilterState>(`${view}-filters`, `${view}.filters`, {
  parse: parseTaskViewFilter,
  serialize: (v) => (isTaskViewFilterActive(v, view) || v.query !== '' ? JSON.stringify(v) : null),
})

const unfinishedStore = storeOf('unfinished')
const inProgressStore = storeOf('in-progress')

/** The view's stored conditions; a view without its own filter reads the empty one. */
export function useTaskViewFilter(view: TaskViewKind | null): TaskViewFilterState {
  const unfinished = unfinishedStore.use()
  const inProgress = inProgressStore.use()
  return view === 'unfinished' ? unfinished : view === 'in-progress' ? inProgress : EMPTY_TASK_VIEW_FILTER
}

export function getTaskViewFilter(view: TaskViewKind): TaskViewFilterState {
  return (view === 'unfinished' ? unfinishedStore : inProgressStore).get()
}

export function setTaskViewFilter(view: TaskViewKind, patch: Partial<TaskViewFilterState>): void {
  (view === 'unfinished' ? unfinishedStore : inProgressStore).update((d) => ({ ...d, ...patch }))
}

export function clearTaskViewFilter(view: TaskViewKind): void {
  (view === 'unfinished' ? unfinishedStore : inProgressStore).set(EMPTY_TASK_VIEW_FILTER)
}

// ---- labels ----

/** A label name as the fixed groups read it: `类型:需求`, `类型/需求`, `类型需求` or plain `需求`. */
export function parseLabelName(name: string): { group: 'type' | 'side'; value: string } | null {
  const n = name.trim().replace(/\s+/g, ' ')
  const prefixed = /^(类型|端)\s*[:：/\-]\s*(.+)$/.exec(n)
  if (prefixed) {
    const group = prefixed[1] === '类型' ? 'type' : 'side'
    const value = matchValue(group, prefixed[2])
    return value ? { group, value } : null
  }
  for (const group of ['type', 'side'] as const) {
    const value = matchValue(group, n)
    if (value) return { group, value }
  }
  // A separator-less prefix (`类型需求`, `端大屏`).
  if (n.startsWith('类型')) {
    const value = matchValue('type', n.slice(2).replace(/^[:：/\-\s]+/, ''))
    if (value) return { group: 'type', value }
  }
  if (n.startsWith('端')) {
    const value = matchValue('side', n.slice(2).replace(/^[:：/\-\s]+/, ''))
    if (value) return { group: 'side', value }
  }
  return null
}

function matchValue(group: 'type' | 'side', raw: string): string | null {
  const v = raw.trim().toLowerCase()
  const values = group === 'type' ? TYPE_VALUES : SIDE_VALUES
  return values.find((x) => x.toLowerCase() === v) ?? null
}

/** Whether a label belongs to one of the fixed groups (it is not offered again under other labels). */
export function isFixedGroupLabel(name: string): boolean {
  return parseLabelName(name) !== null
}

// ---- dates ----

function utcMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number | null {
  const a = utcMs(from)
  const b = utcMs(to)
  return a === null || b === null ? null : Math.round((b - a) / 86_400_000)
}

/** Days past the required completion date; null without a deadline. */
export function overdueDays(task: Pick<Task, 'deadline'>, today: string): number | null {
  if (!task.deadline) return null
  return daysBetween(task.deadline, today)
}

export function endOfMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`
}

/** Which In Progress deadline window a task falls in. */
export function deadlineWindowOf(task: Pick<Task, 'deadline'>, today: string): DeadlineWindow | 'overdue' {
  const deadline = task.deadline ?? null
  if (!deadline) return 'none'
  if (deadline < today) return 'overdue'
  if (deadline === today) return 'today'
  if (deadline <= addDaysISO(today, 7)) return 'week'
  return deadline <= endOfMonth(today) ? 'month' : 'later'
}

/** Which overdue bucket a past deadline falls in. */
export function overdueBucketOf(days: number): OverdueBucket {
  return days <= 7 ? '1-7' : days <= 30 ? '8-30' : 'over-30'
}

// ---- default order ----

/**
 * Unfinished's default: the most overdue first (earliest deadline first), then due,
 * priority and position as every date-sorted view breaks ties.
 */
export function compareUnfinished(a: Task, b: Task): number {
  const da = a.deadline ?? null
  const db = b.deadline ?? null
  if (da && db && da !== db) return da < db ? -1 : 1
  if (da && !db) return -1
  if (!da && db) return 1
  return compareDueThenPriority(a, b)
}

/**
 * In Progress's default: the soonest deadline first, tasks with no required completion
 * date last; ties follow due, priority and position.
 */
export function compareInProgress(a: Task, b: Task): number {
  return compareUnfinished(a, b)
}

// ---- filtering ----

/**
 * The tasks that pass every active condition for `view`. Within one condition the
 * selected values are OR'ed, across conditions AND'ed; order is kept.
 */
export function filterTaskView(tasks: readonly Task[], f: TaskViewFilterState, view: TaskViewKind, labels: readonly Label[], today: string): Task[] {
  if (!isTaskViewFilterActive(f, view)) return tasks as Task[]
  const labelMap = new Map(labels.map((l) => [l.id, l]))
  const types = new Set<string>(f.labelTypes.map((x) => x.toLowerCase()))
  const sides = new Set<string>(f.labelSides.map((x) => x.toLowerCase()))
  const otherIds = new Set(f.labels)
  const otherNames = new Set(f.labels.map((id) => labelMap.get(id)?.name).filter((x): x is string => !!x).map((x) => x.trim().toLowerCase()))
  const projects = f.projects.length ? new Set(f.projects) : null
  const sections = f.sections.length ? new Set(f.sections) : null
  const assignees = f.assignees.length ? new Set(f.assignees) : null
  const overdue = new Set(f.overdue)
  const windows = new Set(f.deadlineWindows)
  const words = foldSearch(f.query).split(/\s+/).filter(Boolean)
  const from = f.deadlineFrom || null
  const to = f.deadlineTo || null
  return tasks.filter((task) => {
    if (projects && !projects.has(task.project_id ?? '')) return false
    if (sections && !sections.has(task.section_id ?? '')) return false
    if (assignees && !assignees.has(task.assignee_id ?? '')) return false
    const names = task.labels.map((id) => labelMap.get(id)?.name).filter((x): x is string => !!x)
    if (types.size > 0) {
      const hit = names.some((name) => {
        const parsed = parseLabelName(name)
        return parsed?.group === 'type' && types.has(parsed.value.toLowerCase())
      })
      if (!hit) return false
    }
    if (sides.size > 0) {
      const hit = names.some((name) => {
        const parsed = parseLabelName(name)
        return parsed?.group === 'side' && sides.has(parsed.value.toLowerCase())
      })
      if (!hit) return false
    }
    if (otherIds.size > 0) {
      const hit = task.labels.some((id) => otherIds.has(id)) || names.some((name) => otherNames.has(name.trim().toLowerCase()))
      if (!hit) return false
    }
    if (from || to) {
      const deadline = task.deadline ?? null
      if (!deadline) return false
      if (from && deadline < from) return false
      if (to && deadline > to) return false
    }
    if (view === 'unfinished' && overdue.size > 0) {
      const days = overdueDays(task, today)
      if (days === null || days <= 0 || !overdue.has(overdueBucketOf(days))) return false
    }
    if (view === 'in-progress' && windows.size > 0) {
      const window = deadlineWindowOf(task, today)
      if (window === 'overdue' || !windows.has(window)) return false
    }
    if (words.length > 0) {
      const text = foldSearch(`${task.title ?? ''}\n${task.description ?? ''}`)
      if (!words.every((w) => text.includes(w))) return false
    }
    return true
  })
}

/** The tasks a view holds by its base rule (mirrors lib/listGroups tasksForView for the two views). */
export function isInTaskView(task: Pick<Task, 'completed_at' | 'deadline' | 'deleted_at'>, view: TaskViewKind, today: string): boolean {
  if (task.deleted_at || task.completed_at) return false
  const deadline = task.deadline ?? null
  return view === 'unfinished' ? !!deadline && deadline < today && !task.completed_at : !deadline || deadline >= today
}

