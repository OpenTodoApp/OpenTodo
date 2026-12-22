// The Completed view's own display options (OpenSpec changes completed-view-review,
// completed-view-options): the projects it is narrowed to, its grouping (day, week,
// month, project or none), its order (newest or oldest first) and Show on rows, kept on
// this device and never synced, like the Calendar's filter. The search text is the
// view's own state and is not kept. Pure filtering over local data, offline included.
import { createPersistedStore } from './deviceStorage'
import { ROW_PROPERTIES, type RowProperty, type Task } from './types'
import { COMPLETION_METHODS, completionMethodOf } from './completion'

export type CompletedGroupBy = 'day' | 'week' | 'month' | 'project' | 'none'
export type CompletedOrder = 'newest' | 'oldest'
export type CompletedReleaseFilter = 'any' | 'yes' | 'no'
export const COMPLETED_GROUPS: readonly CompletedGroupBy[] = ['day', 'week', 'month', 'project', 'none']

export interface CompletedDisplay {
  groupBy: CompletedGroupBy
  /** Project ids the logbook is narrowed to; '' is the Inbox (no project); empty shows every task. */
  projects: string[]
  /** Newest completion first (the default) or oldest first, in every grouping. */
  order: CompletedOrder
  /** Show on rows: the row properties turned off, as on every other list. */
  hidden: RowProperty[]
  /** Completion methods the logbook is narrowed to; empty shows every method. */
  methods: string[]
  /** Release filter: any, released only (yes) or not released (no). */
  release: CompletedReleaseFilter
  /** Whether the completed list shows its Release column. */
  showRelease: boolean
}

export const COMPLETED_DISPLAY_KEY = 'completed.display'
const DEFAULT: CompletedDisplay = { groupBy: 'day', projects: [], order: 'newest', hidden: [], methods: [], release: 'any', showRelease: true }

const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((p): p is string => typeof p === 'string'))] : [])

/** A stored value, or the default when absent or not understood. */
export function parseCompletedDisplay(raw: string | null): CompletedDisplay {
  if (!raw) return DEFAULT
  try {
    const v = JSON.parse(raw) as Partial<CompletedDisplay>
    return {
      groupBy: COMPLETED_GROUPS.includes(v.groupBy as CompletedGroupBy) ? v.groupBy as CompletedGroupBy : 'day',
      projects: strings(v.projects),
      order: v.order === 'oldest' ? 'oldest' : 'newest',
      hidden: strings(v.hidden).filter((p): p is RowProperty => ROW_PROPERTIES.includes(p as RowProperty)),
      methods: strings(v.methods).filter((m) => (COMPLETION_METHODS as readonly string[]).includes(m)),
      release: v.release === 'yes' || v.release === 'no' ? v.release : 'any',
      showRelease: v.showRelease !== false,
    }
  } catch {
    return DEFAULT
  }
}

const store = createPersistedStore<CompletedDisplay>('completed-display', COMPLETED_DISPLAY_KEY, {
  parse: parseCompletedDisplay,
  serialize: (v) => (isDefault(v) ? null : JSON.stringify(v)),
})

export const useCompletedDisplay = store.use
/** @internal */
export const completedDisplay = store.get

export function setCompletedDisplay(patch: Partial<CompletedDisplay>): void {
  store.update((d) => ({ ...d, ...patch }))
}

/** Every option as it starts: by day, every project, newest first, every property on rows. */
export function isDefault(d: CompletedDisplay): boolean {
  return d.groupBy === 'day' && d.projects.length === 0 && d.order === 'newest' && d.hidden.length === 0 && d.methods.length === 0 && d.release === 'any' && d.showRelease
}

/** Is the view showing anything other than every completion by day? */
export function isNarrowed(d: CompletedDisplay, query: string): boolean {
  return d.projects.length > 0 || d.methods.length > 0 || d.release !== 'any' || query.trim() !== ''
}

/** Text for comparison: decomposed, lower-cased, without combining marks. */
export function foldSearch(s: string): string {
  return s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
}

/**
 * The tasks the view lists: in one of the chosen projects (the Inbox as ''), and
 * with every word of the search in the title or the notes. Order is kept.
 */
export function filterCompleted(tasks: readonly Task[], d: CompletedDisplay, query: string): Task[] {
  const projects = d.projects.length ? new Set(d.projects) : null
  const methods = d.methods.length ? new Set(d.methods) : null
  const words = foldSearch(query).split(/\s+/).filter(Boolean)
  if (!projects && !methods && d.release === 'any' && words.length === 0) return tasks as Task[]
  return tasks.filter((task) => {
    if (projects && !projects.has(task.project_id ?? '')) return false
    if (methods && !methods.has(completionMethodOf(task))) return false
    if (d.release === 'yes' && task.release !== true) return false
    if (d.release === 'no' && task.release === true) return false
    if (words.length === 0) return true
    const text = foldSearch(`${task.title ?? ''}\n${task.description ?? ''}\n${completionMethodOf(task)}\n${task.completion_note ?? ''}`)
    return words.every((w) => text.includes(w))
  })
}
