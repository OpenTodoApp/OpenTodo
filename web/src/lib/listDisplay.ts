// Display options of a project's list, a label's page and the built-in Today,
// Upcoming, Inbox, Anytime, Someday and Assigned to me (OpenSpec changes
// list-display-options, builtin-view-options, nest-subtasks-more-views): the grouping,
// the order and its direction, the same choices a saved view offers, stored per project
// (in the user's personal project_prefs row), per label (on the label, which is
// personal) and per built-in view (in the user's user_prefs row), so the choice follows
// the user to every device and never reaches other members of a shared project.
// Anytime, Someday and Assigned to me offer Completed tasks and Nest subtasks, a place
// Completed tasks: their grouping and order are fixed. Read-time fallback like a view's: "" or a value this build does not know,
// or one the page does not offer, reads as the page's default and is never rewritten.
import { useMemo } from 'react'
import { db, setMeta } from './db'
import { useMeta } from './localData'
import { mutate } from './ops'
import { rowLayoutOf, type RowLayout } from './rowLayout'
import { USER_PREFS_ID } from './userPrefs'
import { readSortBy, ROW_PROPERTIES, type GroupBy, type RowProperty, type SortBy, type SortDir } from './types'

/** A list page's grouping: a view's choices plus the project's sections and Today's time of day. */
export type ListGroupBy = GroupBy | 'section' | 'day'

export interface ListDisplay {
  groupBy: ListGroupBy
  sortBy: SortBy
  sortDir: SortDir
  /** The rows' layout (row-layouts): the page's own choice, else the account's. */
  rowLayout: RowLayout
  /** Today and Upcoming (builtin-view-options D5): subtasks under their parent in the same group; absent where not offered. */
  subtasks?: boolean
  /** Upcoming's Later days (sidebar-brand-and-row-grid D8): every day in full; summarised otherwise; absent where not offered. */
  laterInFull?: boolean
  /** The list's completed tasks at its end (completed-everywhere D1), Done today on Today; absent where not offered. */
  showCompleted?: boolean
  /** A project's List: shown completed tasks stay under their parent and in their section (completed-in-place); absent where not offered. */
  completedInPlace?: boolean
  /** Show on rows (GitHub issue #2263): the row properties the page leaves out, as a saved view's hidden_props. */
  hidden?: readonly RowProperty[]
  /** A project's List (project-include-subprojects D1): the open tasks of every sub-project too; absent where not offered. */
  subProjects?: boolean
  /** Tasks without a date first under a date order or grouping (GitHub issue #3264); absent where not offered. */
  undatedFirst?: boolean
  /** A project's List grouped by section (hide-empty-sections): its empty sections are hidden; absent where not offered. */
  hideEmptySections?: boolean
}

/** Today's tiles on a phone (phone-today-tiles-option D1): a device meta key, true while they are hidden. */
export const TODAY_TILES_HIDDEN_KEY = 'today.tilesHidden'

/** Whether Today's tiles show on this device, and (`offered`: a phone's Today) the display panel's Cards choice. */
export function useTodayTiles(offered: boolean): { shown: boolean; option?: { shown: boolean; onChange: (on: boolean) => void } } {
  const shown = useMeta<unknown>(TODAY_TILES_HIDDEN_KEY, false) !== true
  const option = useMemo(() => offered ? { shown, onChange: (on: boolean) => { void setMeta(TODAY_TILES_HIDDEN_KEY, !on) } } : undefined, [offered, shown])
  return { shown, option }
}

/** The built-in lists with display options (builtin-view-options, nest-subtasks-more-views). */
export type BuiltinDisplayKind = 'today' | 'upcoming' | 'inbox' | 'anytime' | 'someday' | 'assigned' | 'place'

/** Which page the options belong to. */
export type DisplayScope = { kind: 'project' | 'label'; id: string } | { kind: BuiltinDisplayKind }

/** Order by, as the panel lists them on a project or label page: manual first. */
export const LIST_SORT_OPTIONS: readonly SortBy[] = ['position', 'priority', 'due', 'created', 'deadline', 'title', 'urgency']
/** The date views' common orders; Today and Upcoming add their shared day order (listSortOptions). */
export const DAY_SORT_OPTIONS: readonly SortBy[] = ['due', 'priority', 'created', 'deadline', 'title']
/** A project groups by its sections by default; Project only while it includes its sub-projects (GitHub issue #4064, offeredGroups). */
export const PROJECT_GROUP_OPTIONS: readonly ListGroupBy[] = ['section', 'none', 'due', 'deadline', 'priority', 'label', 'project']

/** The Group by choices a page's panel shows: a project's Project only while it includes its sub-projects, or while chosen. */
export function offeredGroups(kind: DisplayScope['kind'], display: Pick<ListDisplay, 'groupBy' | 'subProjects'>): readonly ListGroupBy[] {
  const groups = DISPLAY_KINDS[kind].groups
  return kind === 'project' && !display.subProjects && display.groupBy !== 'project' ? groups.filter((g) => g !== 'project') : groups
}
/** A label page groups by project by default; its own label would be the only group. */
export const LABEL_GROUP_OPTIONS: readonly ListGroupBy[] = ['project', 'none', 'due', 'deadline', 'priority']

const SORT_DIRS: readonly SortDir[] = ['asc', 'desc']

interface DisplayKind {
  groups: readonly ListGroupBy[]
  sorts: readonly SortBy[]
  groupBy: ListGroupBy
  sortBy: SortBy
  /** Offers Nest subtasks. */
  nest?: true
  /** The view's grouping and order are fixed: it offers neither, nor Rows (Anytime, Someday, Assigned to me and a place). */
  fixed?: true
  /** Offers Later days (Upcoming). */
  later?: true
  /** Offers Keep completed tasks in place (a project's List). */
  inPlace?: true
  /** Offers Include sub-projects (a project's List). */
  subs?: true
  /** Offers No date first or last under More options (GitHub issue #3264): the pages whose undated tasks are listed. */
  undated?: true
  /** Offers Empty sections (hide-empty-sections): a project's List. */
  empty?: true
  /** Custom-field orders are offered (not in the Inbox, whose tasks have no project). */
  fields: boolean
}

/** What each page offers and shows by default (list-display-options D2, builtin-view-options D2). */
export const DISPLAY_KINDS: Record<DisplayScope['kind'], DisplayKind> = {
  project: { groups: PROJECT_GROUP_OPTIONS, sorts: LIST_SORT_OPTIONS, groupBy: 'section', sortBy: 'position', inPlace: true, subs: true, undated: true, empty: true, fields: true },
  label: { groups: LABEL_GROUP_OPTIONS, sorts: LIST_SORT_OPTIONS, groupBy: 'project', sortBy: 'position', undated: true, fields: true },
  today: { groups: ['day', 'project', 'deadline', 'priority', 'label', 'assignee', 'none'], sorts: DAY_SORT_OPTIONS, groupBy: 'day', sortBy: 'due', nest: true, fields: true },
  // Upcoming is its days: no Group by.
  upcoming: { groups: [], sorts: DAY_SORT_OPTIONS, groupBy: 'none', sortBy: 'due', nest: true, later: true, fields: true },
  // The Inbox's own sections first (inbox-sections D2); without any it reads as None.
  inbox: { groups: ['section', 'none', 'due', 'deadline', 'priority', 'label'], sorts: LIST_SORT_OPTIONS, groupBy: 'section', sortBy: 'position', undated: true, fields: false },
  // Anytime, Someday and Assigned to me keep their project grouping and fixed orders; their Display options offer Completed tasks and Nest subtasks, a place's Completed tasks.
  anytime: { groups: [], sorts: [], groupBy: 'project', sortBy: 'position', nest: true, fixed: true, fields: false },
  someday: { groups: [], sorts: [], groupBy: 'project', sortBy: 'position', nest: true, fixed: true, fields: false },
  assigned: { groups: [], sorts: [], groupBy: 'project', sortBy: 'due', nest: true, fixed: true, fields: false },
  // One choice for every place (completed-everywhere D1).
  place: { groups: [], sorts: [], groupBy: 'project', sortBy: 'position', fixed: true, fields: false },
}

const isBuiltin = (kind: DisplayScope['kind']): kind is BuiltinDisplayKind =>
  kind === 'today' || kind === 'upcoming' || kind === 'inbox' || kind === 'anytime' || kind === 'someday' || kind === 'assigned' || kind === 'place'

/** Today (every grouping) and Upcoming also offer the day order they share (day-manual-order D1). */
const DAY_MANUAL_SORTS: readonly SortBy[] = [...DAY_SORT_OPTIONS, 'position']

export function listSortOptions(kind: DisplayScope['kind']): readonly SortBy[] {
  return kind === 'today' || kind === 'upcoming' ? DAY_MANUAL_SORTS : DISPLAY_KINDS[kind].sorts
}

/** A built-in view's options live in the user's preferences and can be reset. */
export const isBuiltinScope = (scope: DisplayScope): scope is { kind: BuiltinDisplayKind } => isBuiltin(scope.kind)

/** The stored field of each option: `group_by` on a project's prefs or a label, `today_group_by` in user_prefs. */
function fieldsOf(kind: DisplayScope['kind']): Partial<Record<keyof ListDisplay, string>> {
  const pre = isBuiltin(kind) ? `${kind}_` : ''
  const showCompleted = isBuiltin(kind) ? `${pre}done` : 'completed'
  if (DISPLAY_KINDS[kind].fixed) return { showCompleted, ...(DISPLAY_KINDS[kind].nest ? { subtasks: `${pre}subtasks` } : {}) }
  return {
    groupBy: `${pre}group_by`, sortBy: `${pre}sort_by`, sortDir: `${pre}sort_dir`, rowLayout: `${pre}row_layout`, hidden: `${pre}hidden_props`, showCompleted,
    ...(DISPLAY_KINDS[kind].nest ? { subtasks: `${pre}subtasks` } : {}),
    ...(DISPLAY_KINDS[kind].later ? { laterInFull: `${pre}later` } : {}),
    ...(DISPLAY_KINDS[kind].inPlace ? { completedInPlace: 'completed_in_place' } : {}),
    ...(DISPLAY_KINDS[kind].subs ? { subProjects: 'sub_projects' } : {}),
    ...(DISPLAY_KINDS[kind].undated ? { undatedFirst: `${pre}undated` } : {}),
    ...(DISPLAY_KINDS[kind].empty ? { hideEmptySections: 'empty_sections' } : {}),
  }
}

/** The defaults: what the page showed before it had options. */
export function defaultListDisplay(kind: DisplayScope['kind'], rowLayout: RowLayout = 'line'): ListDisplay {
  const k = DISPLAY_KINDS[kind]
  return { groupBy: k.groupBy, sortBy: k.sortBy, sortDir: 'asc', rowLayout, hidden: [], showCompleted: true, ...(k.inPlace ? { completedInPlace: false } : {}), ...(k.nest ? { subtasks: false } : {}), ...(k.later ? { laterInFull: false } : {}), ...(k.subs ? { subProjects: false } : {}), ...(k.undated ? { undatedFirst: false } : {}), ...(k.empty ? { hideEmptySections: false } : {}) }
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

/**
 * The options of a project's prefs row, a label row or (built-in views) the user's
 * prefs row; missing, unknown or not-offered values read as the default.
 */
export function listDisplayOf(kind: DisplayScope['kind'], row: object | null | undefined, account: RowLayout = 'line'): ListDisplay {
  const k = DISPLAY_KINDS[kind]
  const f = fieldsOf(kind)
  const r = (row ?? {}) as Record<string, unknown>
  const groupBy = f.groupBy ? pick(r[f.groupBy], k.groups, k.groupBy) : k.groupBy
  const sortBy = f.sortBy ? readSortBy(r[f.sortBy], listSortOptions(kind), k.sortBy) : k.sortBy
  const hidden = f.hidden && Array.isArray(r[f.hidden]) ? (r[f.hidden] as unknown[]) : []
  return {
    rowLayout: rowLayoutOf(f.rowLayout ? r[f.rowLayout] : undefined, account),
    // Properties this build does not know are left out of the list, never rewritten.
    hidden: ROW_PROPERTIES.filter((p) => hidden.includes(p)),
    groupBy,
    sortBy: !k.fields && sortBy.startsWith('field:') ? k.sortBy : sortBy,
    sortDir: f.sortDir ? pick(r[f.sortDir], SORT_DIRS, 'asc') : 'asc',
    ...(k.nest ? { subtasks: !!(f.subtasks && r[f.subtasks] === 'nested') } : {}),
    // An empty or unknown value reads as Summarised.
    ...(k.later ? { laterInFull: !!(f.laterInFull && r[f.laterInFull] === 'full') } : {}),
    // Shown unless hidden: an empty or unknown value reads as shown (completed-everywhere D2).
    showCompleted: r[f.showCompleted!] !== 'hidden',
    ...(k.inPlace ? { completedInPlace: r[f.completedInPlace!] === 'on' } : {}),
    // A boolean; anything else reads as off.
    ...(k.subs ? { subProjects: !!(f.subProjects && r[f.subProjects] === true) } : {}),
    // Only the exact value puts undated tasks first (#3264).
    ...(k.undated ? { undatedFirst: !!(f.undatedFirst && r[f.undatedFirst] === 'first') } : {}),
    // Only the exact value hides them; empty or unknown reads as Show (hide-empty-sections).
    ...(k.empty ? { hideEmptySections: !!(f.hideEmptySections && r[f.hideEmptySections] === 'hidden') } : {}),
  }
}

/**
 * The page shows what it showed before options existed: its own grouping, in its own
 * order. With `account`, the row layout, Completed tasks and Nest subtasks count too (Reset, builtin-view-options D7).
 */
export function isDefaultDisplay(kind: DisplayScope['kind'], d: ListDisplay, account?: RowLayout): boolean {
  if (DISPLAY_KINDS[kind].fixed) return !d.subtasks && d.showCompleted !== false
  const def = defaultListDisplay(kind)
  const same = d.groupBy === def.groupBy && d.sortBy === def.sortBy && d.sortDir === 'asc'
  return account === undefined ? same : same && d.rowLayout === account && d.showCompleted !== false && !d.subtasks && !d.laterInFull && !d.hidden?.length && !d.undatedFirst
}

/** The stored value of an option. */
function stored(key: keyof ListDisplay, value: ListDisplay[keyof ListDisplay]): string | string[] | boolean {
  if (key === 'subProjects') return value === true
  if (key === 'hidden') return [...(value as readonly RowProperty[])]
  if (key === 'laterInFull') return value ? 'full' : 'summary'
  if (key === 'showCompleted') return value ? 'shown' : 'hidden'
  if (key === 'completedInPlace') return value ? 'on' : 'off'
  if (key === 'undatedFirst') return value ? 'first' : ''
  if (key === 'hideEmptySections') return value ? 'hidden' : 'shown'
  return key === 'subtasks' ? (value ? 'nested' : '') : String(value)
}

function write(scope: DisplayScope, out: Record<string, string | string[] | boolean>): Promise<void> {
  if (scope.kind === 'project') return mutate('project_prefs', scope.id, out)
  if (scope.kind === 'label') return mutate('label', scope.id, out)
  return mutate('user_prefs', USER_PREFS_ID, out)
}

/**
 * Writes the changed options as ops (one per field, so a grouping changed on one
 * device and an order on another both survive). Works offline.
 */
export async function setListDisplay(scope: DisplayScope, patch: Partial<ListDisplay>): Promise<void> {
  const f = fieldsOf(scope.kind)
  const out: Record<string, string | string[] | boolean> = {}
  for (const key of Object.keys(patch) as (keyof ListDisplay)[]) {
    const field = f[key]
    if (patch[key] !== undefined && field) out[field] = stored(key, patch[key])
  }
  if (Object.keys(out).length === 0) return
  await write(scope, out)
}

/** Reset (builtin-view-options D7): "" to every option of a built-in view that is not already empty, one op each. */
export async function resetListDisplay(scope: { kind: BuiltinDisplayKind }): Promise<void> {
  const row = (await db.userPrefs.get(USER_PREFS_ID)) as unknown as Record<string, unknown> | undefined
  const out: Record<string, unknown> = {}
  // A list field (Show on rows) resets to [], a text field to "".
  for (const field of Object.values(fieldsOf(scope.kind))) {
    if (!field) continue
    const v = row?.[field]
    if (Array.isArray(v) ? v.length : v) out[field] = Array.isArray(v) ? [] : ''
  }
  if (scope.kind === 'today' && Array.isArray(row?.today_manual_order) && row.today_manual_order.length) out.today_manual_order = []
  if (Object.keys(out).length === 0) return
  await mutate('user_prefs', USER_PREFS_ID, out)
}
