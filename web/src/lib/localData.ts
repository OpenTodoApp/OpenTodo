// Reads of the local store for screens (OpenSpec change web-layering). Screens in
// src/app never open IndexedDB themselves (eslint.config.js enforces it): they
// read through the hooks and helpers here, so every list of projects, labels or
// memberships comes from one shared live snapshot and one visibility rule.
//
// The visibility rule for projects (one rule, three lists):
// - useProjects(): live projects, neither deleted nor in the Trash; archived ones
//   included, so their names, colours and tasks still resolve. Pickers and quick
//   add get this list and leave archived projects out themselves (entity-pickers,
//   natural-language-capture).
// - visibleProjects(useProjects()) (lib/projects.ts): what the sidebar and other
//   browsing lists show, neither deleted nor archived.
// - useAllProjects(): every row, deleted ones too, only for the Trash, history and
//   statistics, which must name or exclude what is in the Trash.
// Snapshots are shared and read-only: sort a copy, never the array itself.
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { CALENDAR_COMPLETED_META_KEY, GRID_PREFS_META_KEY, normalizeGridPrefs, type GridPrefs } from './calendar'
import { archivedIds } from './dayLists'
import { db, getMeta, localEpoch, setMeta, type AttachmentBlob } from './db'
import { rememberFieldNames } from './fieldNames'
import { applicableFieldsLookup, fieldPlace, type FieldPlacement } from './fieldTree'
import { t } from './i18n'
import { activeLabels } from './labels'
import { lineageRows } from './lineageRows'
import { derived, liveSnapshot } from './liveSnapshot'
import { compareByPosition } from './ordering'
import { REVIEW_ID } from './review'
import { USER_PREFS_ID } from './userPrefs'
import { ownIn, Partition, projectsIn, readWorkspaceState, tasksIn, type WorkspaceState } from './workspaces'
import { pinnedNoteIds } from './favourites'
import { outsideNames } from './people'
import { dropKept } from './subtasks'
import { dbReader, hasOwnDate, readSource, type OffsetKind } from './reminderSource'
import type {
  AppNotification, Attachment, CalendarConnection, Goal, GoalLink, GoalMetricEntry, Person, PersonLink, PersonTie, PersonTouch, Circle, CalendarSubscription, WorkspaceGroup, WorkspaceMember, IssueConnection, Comment, FieldDef, HabitTally, Label, Membership, Note, Project, ProjectPrefs, Reminder, Resurface, Review, Section, Task, UserPrefs, View,
} from './types'

export type { AttachmentBlob }

// ---- shared snapshots ----

/**
 * A query whose rows keep the objects of its last answer while they are the same,
 * and whose answer is the last array when nothing changed (list-rendering-at-scale):
 * a live read runs again on any write to the tables it read, mostly unchanged.
 */
export function keepRows<T extends object>(query: () => Promise<T[]>, keyOf: (row: T) => string = (row) => (row as { id: string }).id): () => Promise<T[]> {
  let last: T[] = []
  let seen = new Map<string, { row: T; json: string }>()
  return async () => {
    const rows = await query()
    const next = new Map<string, { row: T; json: string }>()
    let same = rows.length === last.length
    const out = rows.map((row, i) => {
      const json = JSON.stringify(row)
      const was = seen.get(keyOf(row))
      const kept = was?.json === json ? was.row : row
      next.set(keyOf(row), { row: kept, json })
      if (kept !== last[i]) same = false
      return kept
    })
    seen = next
    if (same) return last
    last = out
    return out
  }
}

// Projects, labels and views are those of the device's current workspace
// (OpenSpec change workspaces, design D5): the partition happens here, once,
// so every list, count and picker built on these snapshots follows it.
// They keep their row objects while a row is unchanged (keepRows): a list row shows
// its project and labels, and fresh objects after every sync drew every row again.
const projectRows = liveSnapshot('projects', keepRows(async () => projectsIn(await readWorkspaceState(), await db.projects.toArray())))
const labelRows = liveSnapshot('labels', keepRows(async () => ownIn(await readWorkspaceState(), await db.labels.toArray())))
const membershipRows = liveSnapshot('memberships', keepRows(() => db.memberships.toArray(), (m) => m.projectId))
const viewRows = liveSnapshot('views', keepRows(async () => ownIn(await readWorkspaceState(), await db.views.toArray())))
// Every workspace's rows, for what crosses workspaces: the palette, the project
// picker grouped by workspace, moving between workspaces.
const everyProjectRow = liveSnapshot('projects of every workspace', keepRows(() => db.projects.toArray()))
const everyLabelRow = liveSnapshot('labels of every workspace', keepRows(() => db.labels.toArray()))
const workspaceState = liveSnapshot('workspaces', readWorkspaceState)
const workspaceMemberRows = liveSnapshot('workspace members', () => db.workspaceMembers.toArray())
const groupRows = liveSnapshot('groups', () => db.groups.toArray())
const NO_WS_MEMBERS: WorkspaceMember[] = []
const NO_GROUPS: WorkspaceGroup[] = []

/** The cached members of every workspace of the account (workspaces D8). */
export function useWorkspaceMembers(): WorkspaceMember[] {
  return workspaceMemberRows.use() ?? NO_WS_MEMBERS
}

/** The cached groups of every workspace of the account. */
export function useWorkspaceGroups(): WorkspaceGroup[] {
  return groupRows.use() ?? NO_GROUPS
}
// The pinned notes of the current workspace (notes-home D4), for the Favourites
// group: only the rows the favourites name, so the sidebar never reads every note.
const pinnedNotes = liveSnapshot('pinned notes', keepRows(async () => {
  const ids = pinnedNoteIds((await db.userPrefs.get(USER_PREFS_ID))?.favourites)
  if (ids.length === 0) return []
  const [state, projects, rows] = await Promise.all([readWorkspaceState(), db.projects.toArray(), db.notes.bulkGet(ids)])
  return tasksIn(state, projects, rows.filter((n) => !!n))
}))
const NO_NOTES: Note[] = []

/** The rows of the pinned notes in the current workspace, deleted ones too (favouritesOf leaves them out). */
export function usePinnedNoteRows(): Note[] {
  return pinnedNotes.use() ?? NO_NOTES
}

const prefsRow = liveSnapshot('user prefs', async () => (await db.userPrefs.get(USER_PREFS_ID)) ?? null)
const reviewRow = liveSnapshot('review', async () => (await db.review.get(REVIEW_ID)) ?? null)
const projectPrefRows = liveSnapshot('project prefs', () => db.prefs.toArray())
const resurfaceRows = liveSnapshot('resurface', async () => new Map((await db.resurface.toArray()).map((r) => [r.id, r] as const)))

// Stable empty values for callers that render before the first snapshot arrives.
const NO_PROJECTS: Project[] = []
const NO_LABELS: Label[] = []
const NO_MEMBERSHIPS: Membership[] = []
const NO_VIEWS: View[] = []
const NO_MEMBER_MAP = new Map<string, Membership>()

const liveOf = derived((all: Project[]) => all.filter((p) => !p.deleted_at).sort(compareByPosition))
const allSorted = derived((all: Project[]) => all.slice().sort(compareByPosition))
const activeOf = derived((all: Label[]) => activeLabels(all))
const memberMapOf = derived((all: Membership[]) => new Map(all.map((m) => [m.projectId, m])))
const reviewedAtOf = derived((all: ProjectPrefs[]) => new Map(all.filter((p) => p.reviewed_at > 0).map((p) => [p.id, p.reviewed_at])))
const NO_STAMPS = new Map<string, number>()
const reviewEveryOf = derived((all: ProjectPrefs[]) => new Map(all.filter((p) => !!p.review_every).map((p) => [p.id, p.review_every!])))
const NO_INTERVALS = new Map<string, string>()

const NO_WORKSPACES: WorkspaceState = { current: '', defaultId: '', list: [] }

/** The device's workspaces and the current one (OpenSpec change workspaces). */
export function useWorkspaceState(): WorkspaceState {
  return workspaceState.use() ?? NO_WORKSPACES
}

/** Like useWorkspaceState, but undefined until the first read. */
export function useWorkspaceStateLoaded(): WorkspaceState | undefined {
  return workspaceState.use()
}

/** Live projects of every workspace, in position order (the palette and grouped pickers). */
export function useProjectsOfEveryWorkspace(): Project[] {
  const all = everyProjectRow.use()
  return all ? liveOf(all) : NO_PROJECTS
}

/** Every label row of every workspace (moving a project re-matches labels by name). */
export function useLabelsOfEveryWorkspace(): Label[] {
  return everyLabelRow.use() ?? NO_LABELS
}

/** Live projects in position order: not deleted, archived ones included (see the rule above). */
export function useProjects(): Project[] {
  const all = projectRows.use()
  return all ? liveOf(all) : NO_PROJECTS
}

/**
 * The ids of the archived projects, the same Set while they stay the same: the counts
 * cache on it, so renaming or recolouring a project does not count everything again.
 */
export function useArchivedIds(): ReadonlySet<string> {
  const key = [...archivedIds(useProjects())].sort().join('\n')
  return useMemo(() => new Set(key ? key.split('\n') : []), [key])
}

/** Like useProjects, but undefined until the first read (for screens that wait for it). */
export function useProjectsLoaded(): Project[] | undefined {
  const all = projectRows.use()
  return all ? liveOf(all) : undefined
}

/**
 * Whether a project is a reusable list (reusable-lists), from the shared project rows; false
 * for null. A native frame's + opens the web sheet there, the one that suggests ticked items (#3602).
 */
export function useReusableProject(id: string | null): boolean {
  const all = projectRows.use()
  return !!id && !!all?.some((p) => p.id === id && p.reusable === true)
}

/** Every project row, deleted ones too, in position order: only for the Trash, history and statistics. */
export function useAllProjects(): Project[] {
  const all = projectRows.use()
  return all ? allSorted(all) : NO_PROJECTS
}

/** Non-deleted labels in sidebar order. */
export function useLabels(): Label[] {
  const all = labelRows.use()
  return all ? activeOf(all) : NO_LABELS
}

/**
 * Every label row, deleted ones too: for parsing and wording that must still name
 * a deleted label (filters, history), and for quick add, which skips deleted ones.
 */
export function useAllLabels(): Label[] {
  return labelRows.use() ?? NO_LABELS
}

/** Whether the first read of the labels has landed (a menu that waits for its final items). */
export function useLabelsLoaded(): boolean {
  return labelRows.use() !== undefined
}

/** The cached memberships of shared projects (project-sharing). */
export function useMemberships(): Membership[] {
  return membershipRows.use() ?? NO_MEMBERSHIPS
}

/** The cached memberships by project id. */
export function useMembershipMap(): Map<string, Membership> {
  const all = membershipRows.use()
  return all ? memberMapOf(all) : NO_MEMBER_MAP
}

/** The membership map, or undefined while the first read runs. */
export function useMembershipMapOrLoading(): Map<string, Membership> | undefined {
  const all = membershipRows.use()
  return all ? memberMapOf(all) : undefined
}

/** One project's membership: null for a personal project, undefined while loading. */
export function useMembership(projectId: string): Membership | null | undefined {
  const all = membershipRows.use()
  return all ? memberMapOf(all).get(projectId) ?? null : undefined
}

/** Every saved view row, deleted ones too (lib/views.ts activeViews narrows them). */
export function useViewRows(): View[] {
  return viewRows.use() ?? NO_VIEWS
}

/** Like useViewRows, but undefined until the first read. */
export function useViewRowsLoaded(): View[] | undefined {
  return viewRows.use()
}

/** Whether projects, labels, saved views and preferences have been read once (the sidebar's groups wait for them). */
export function useSidebarRowsLoaded(): boolean {
  return [projectRows.use(), labelRows.use(), viewRows.use(), prefsRow.use()].every((rows) => rows !== undefined)
}

/** The synced user preferences row: undefined while loading, null when there is none yet. */
export function useUserPrefsRow(): UserPrefs | null | undefined {
  return prefsRow.use()
}

/** The loaded preference snapshot for actions that must start within a user gesture. */
export function currentUserPrefsRow(): UserPrefs | null | undefined {
  return prefsRow.read()
}

/** This user's review stamp per project (project_prefs.reviewed_at, open-loops-method D4); empty while loading. */
export function useReviewedAt(): ReadonlyMap<string, number> {
  const rows = projectPrefRows.use()
  return rows ? reviewedAtOf(rows) : NO_STAMPS
}

/** Whether the personal project preferences have been read once (the walk's queue waits for them). */
export function useProjectPrefsLoaded(): boolean {
  return projectPrefRows.use() !== undefined
}

/** This user's stored review interval per project (project_prefs.review_every, project-review-cadence); empty while loading. */
export function useReviewEvery(): ReadonlyMap<string, string> {
  const rows = projectPrefRows.use()
  return rows ? reviewEveryOf(rows) : NO_INTERVALS
}

/** Resurface's records by note id (notes-resurface D1): undefined while loading. */
export function useResurfaceRows(): ReadonlyMap<string, Resurface> | undefined {
  return resurfaceRows.use()
}

/** The weekly review row: undefined while loading, null when there is none yet. */
export function useReviewRow(): Review | null | undefined {
  return reviewRow.use()
}

// ---- custom field definitions ----

const fieldRows = liveSnapshot('fields', async () => {
  const all = await db.fields.toArray()
  // The names of deleted definitions stay known for history wording.
  rememberFieldNames(all)
  return all
})
const NO_FIELDS: FieldDef[] = []
const liveFieldsOf = derived((all: FieldDef[]) => all.filter((d) => !d.deleted_at))

/** Every live field definition, in no particular order (use liveFields per project). */
export function useFieldDefs(): FieldDef[] {
  const all = fieldRows.use()
  return all ? liveFieldsOf(all) : NO_FIELDS
}

type FieldLookup = (projectId: string | null | undefined) => FieldDef[]
const fieldLookups = new WeakMap<Project[], WeakMap<FieldDef[], WeakMap<FieldPlacement, FieldLookup>>>()
const placements = new WeakMap<WorkspaceState, WeakMap<Project[], WeakMap<Membership[], FieldPlacement>>>()

/**
 * Which workspace's fields apply to each project (workspace-fields D2): the
 * person's own projects in a workspace they own, one placement per snapshot of
 * the workspaces, the projects and the memberships.
 */
export function useFieldPlacement(): FieldPlacement {
  const state = useWorkspaceState()
  const all = everyProjectRow.use() ?? NO_PROJECTS
  const memberships = useMemberships()
  let byProjects = placements.get(state)
  if (!byProjects) placements.set(state, (byProjects = new WeakMap()))
  let byMembers = byProjects.get(all)
  if (!byMembers) byProjects.set(all, (byMembers = new WeakMap()))
  let place = byMembers.get(memberships)
  if (!place) byMembers.set(memberships, (place = placementOf(state, all, memberships)))
  return place
}

/** The placement of the cached workspaces, projects and memberships. */
export function placementOf(state: Pick<WorkspaceState, 'defaultId' | 'list'>, projects: readonly Project[], memberships: readonly Membership[]): FieldPlacement {
  return fieldPlace(new Partition(state.defaultId, state.list.map((w) => w.id), projects),
    state.list.filter((w) => w.role === 'owner').map((w) => w.id), memberships.filter((m) => m.role !== 'owner').map((m) => m.projectId))
}

/**
 * The fields that apply to each project, workspace and inherited ones included
 * (OpenSpec inherited-custom-fields, workspace-fields): one shared, memoizing
 * lookup per snapshot of projects, definitions and workspaces, so every row of
 * a list reuses the same chain walks.
 */
export function useApplicableFields(): FieldLookup {
  const projects = useProjects()
  const defs = useFieldDefs()
  const place = useFieldPlacement()
  let byDefs = fieldLookups.get(projects)
  if (!byDefs) fieldLookups.set(projects, (byDefs = new WeakMap()))
  let byPlace = byDefs.get(defs)
  if (!byPlace) byDefs.set(defs, (byPlace = new WeakMap()))
  let lookup = byPlace.get(place)
  if (!lookup) byPlace.set(place, (lookup = applicableFieldsLookup(projects, defs, place)))
  return lookup
}

/** Every field definition row of one project, deleted ones too (liveFields narrows them). */
export function useProjectFieldRows(projectId: string | null | undefined): FieldDef[] {
  return useLiveQuery(() => (projectId ? db.fields.where('project_id').equals(projectId).toArray() : NO_FIELDS), [projectId], NO_FIELDS)
}

const NO_TALLIES: HabitTally[] = []

// ---- goals (OpenSpec change goals) ----

const NO_GOALS: Goal[] = []
const NO_GOAL_LINKS: GoalLink[] = []
const NO_GOAL_ENTRIES: GoalMetricEntry[] = []

/** Every goal row on the device, deleted ones too (the goal screens filter them). */
export function useGoalRows(): Goal[] {
  return useLiveQuery(() => db.goals.toArray(), [], NO_GOALS)
}

/** Every goal link row on the device, deleted ones too. */
export function useGoalLinkRows(): GoalLink[] {
  return useLiveQuery(() => db.goalLinks.toArray(), [], NO_GOAL_LINKS)
}

/** Every goal metric entry on the device, deleted ones too. */
export function useGoalMetricEntryRows(): GoalMetricEntry[] {
  return useLiveQuery(() => db.goalMetricEntries.toArray(), [], NO_GOAL_ENTRIES)
}

/** Every habit tally on the device (habit-targets D2): what an amount habit's days add up from. */
export function useHabitTallies(): HabitTally[] {
  return useLiveQuery(() => db.habitTallies.toArray(), [], NO_TALLIES)
}

// ---- tasks ----

/**
 * One task row: undefined while loading (or for no id), null when there is none
 * (deleted rows included). The answer carries the id it was read for, so a
 * previous task's answer is never returned for a new id.
 */
export function useTask(id: string | null | undefined): Task | null | undefined {
  const read = useLiveQuery(async () => (id ? { id, task: (await db.tasks.get(id)) ?? null } : undefined), [id])
  return id && read?.id === id ? read.task : undefined
}

/**
 * The task whose date an offset reminder of the task counts from
 * (subtask-reminders-follow-parent): the task itself, the nearest task above with that
 * date, or null; undefined while loading.
 */
export function useReminderSource(task: Task, kind: OffsetKind): Task | null | undefined {
  const own = hasOwnDate(task, kind)
  const read = useLiveQuery(async () => (own || !task.parent_id ? null : { id: task.id, source: await readSource(task, kind, dbReader) }),
    [task.id, task.parent_id, own, kind])
  if (own) return task
  if (!task.parent_id) return null
  return read?.id === task.id ? read.source : undefined
}

/**
 * The names of people outside the app already used on tasks, most used first
 * (people-outside-the-app D2): what the assignee picker suggests. Read while the
 * picker is open, so the scan happens only then.
 */
export function useOutsideNames(): string[] {
  return useLiveQuery(() => db.tasks.filter((tk) => !!tk.waiting_on && !tk.deleted_at).toArray().then(outsideNames), [], NO_OUTSIDE_NAMES)
}
const NO_OUTSIDE_NAMES: string[] = []

/** Every person row on the device, deleted ones too (OpenSpec change people); undefined until read, or while `on` is false. */
export function usePersonRows(on = true): Person[] | undefined {
  return useLiveQuery(async () => (on ? db.people.toArray() : undefined), [on])
}

/** Every link between a person and a task, deleted ones too; undefined until read, or while `on` is false. */
export function usePersonLinkRows(on = true): PersonLink[] | undefined {
  return useLiveQuery(async () => (on ? db.personLinks.toArray() : undefined), [on])
}

/** Every tie between two people on the device, deleted ones too (OpenSpec change people-orbit); undefined until read, or while `on` is false. */
export function usePersonTieRows(on = true): PersonTie[] | undefined {
  return useLiveQuery(async () => (on ? db.personTies.toArray() : undefined), [on])
}

/** Every day in touch with a person, or without one with anybody, deleted ones too (OpenSpec change people-history); undefined until read. */
export function usePersonTouchRows(person?: string): PersonTouch[] | undefined {
  return useLiveQuery(() => (person ? db.personTouches.where('person_id').equals(person) : db.personTouches).toArray(), [person])
}

/** Every circle on the device, deleted ones too (OpenSpec change people-in-touch); undefined until read, or while `on` is false. */
export function useCircleRows(on = true): Circle[] | undefined {
  return useLiveQuery(async () => (on ? db.circles.toArray() : undefined), [on])
}

/** The live (not deleted) subtasks of a task, in position order. */
export function useSubtasks(parentId: string): Task[] {
  return useLiveQuery(() => db.tasks.where('parent_id').equals(parentId).filter((tk) => !tk.deleted_at).sortBy('position'), [parentId], NO_TASK_ROWS)
}

/** The empty list a task query returns while it is still reading (compare by identity). */
export const NO_TASK_ROWS: Task[] = []

/** Every task row of a project, deleted ones too. */
export function useProjectTaskRows(projectId: string): Task[] {
  return useLiveQuery(() => db.tasks.where('project_id').equals(projectId).toArray(), [projectId], NO_TASK_ROWS)
}

/** Every task row of the given projects, deleted ones too. */
export function useTaskRowsOfProjects(projectIds: readonly string[]): Task[] {
  const key = projectIds.join()
  return useLiveQuery(() => (projectIds.length ? db.tasks.where('project_id').anyOf(projectIds as string[]).toArray() : NO_TASK_ROWS), [key], NO_TASK_ROWS)
}

/** The task rows with these ids that exist (deleted ones included), in the given order. */
export function useTasksById(ids: readonly string[]): Task[] {
  return useLiveQuery(async () => (await db.tasks.bulkGet(ids as string[])).filter((tk): tk is Task => !!tk), [ids], NO_TASK_ROWS)
}

/** Like useTasksById, with whether the rows are the answer for these ids (a screen waits for it rather than jump). */
export function useTasksByIdRead(ids: readonly string[]): { tasks: Task[]; read: boolean } {
  const res = useLiveQuery(async () => ({ of: ids, rows: (await db.tasks.bulkGet(ids as string[])).filter((tk): tk is Task => !!tk) }), [ids])
  return { tasks: res?.rows ?? NO_TASK_ROWS, read: res?.of === ids }
}

/** The occurrence records of a recurring task and the other pieces of its lineage with theirs (series-split). */
export function useSeriesRecords(seriesId: string): Task[] {
  return useLiveQuery(() => lineageRows(seriesId), [seriesId], NO_TASK_ROWS)
}

/** Deleted tasks (the Trash). */
export function useDeletedTasks(): Task[] {
  return useLiveQuery(() => db.tasks.filter((task) => !!task.deleted_at).toArray(), [], NO_TASK_ROWS)
}

/** Every task row, deleted ones too (statistics decide themselves what counts). */
export function useAllTaskRows(): Task[] {
  return useLiveQuery(() => db.tasks.toArray(), [], NO_TASK_ROWS)
}

/**
 * Statistics' task rows, deleted ones too: those of the current workspace, or of the
 * shown workspaces in All workspaces (workspaces "The current workspace on a device",
 * #3209); `outside` holds the ids of the other workspaces' tasks, whose time entries
 * do not count either.
 */
export interface WorkspaceTaskRows { tasks: Task[]; outside: ReadonlySet<string> }
const NO_WORKSPACE_ROWS: WorkspaceTaskRows = { tasks: NO_TASK_ROWS, outside: new Set() }

export function useWorkspaceTaskRows(): WorkspaceTaskRows {
  return useLiveQuery(async () => {
    const [state, projects, tasks] = await Promise.all([readWorkspaceState(), db.projects.toArray(), db.tasks.toArray()])
    const here = tasksIn(state, projects, tasks)
    if (here.length === tasks.length) return { tasks: here, outside: new Set<string>() }
    const kept = new Set(here.map((x) => x.id))
    return { tasks: here, outside: new Set(tasks.filter((x) => !kept.has(x.id)).map((x) => x.id)) }
  }, [], NO_WORKSPACE_ROWS)
}

/** Whether any live task exists; undefined while loading. Stops at the first one. */
export function useHasTask(): boolean | undefined {
  return useLiveQuery(async () => !!(await db.tasks.filter((task) => !task.deleted_at).first()), [])
}

/** One task row, read once (deleted rows included). */
export function getTask(id: string): Promise<Task | undefined> {
  return db.tasks.get(id)
}

/** One project row, read once (deleted rows included). */
export function getProject(id: string): Promise<Project | undefined> {
  return db.projects.get(id)
}

/** Every project and label row, read once (template planning matches names against them). */
export async function projectsAndLabels(): Promise<{ projects: Project[]; labels: Label[] }> {
  const [projects, labels] = await Promise.all([db.projects.toArray(), db.labels.toArray()])
  return { projects, labels }
}

/** Every project row, read once (deleted ones too). */
export function allProjectRows(): Promise<Project[]> {
  return db.projects.toArray()
}

// ---- sections ----

const NO_SECTIONS: Section[] = []

/** Every section row of a project, deleted ones too (none for no project). */
export function useSectionRows(projectId: string | null | undefined): Section[] {
  return useLiveQuery(() => (projectId ? db.sections.where('project_id').equals(projectId).toArray() : NO_SECTIONS), [projectId], NO_SECTIONS)
}

/** Every live (not deleted) section of every project. */
export function useLiveSections(): Section[] {
  return useLiveQuery(() => db.sections.filter((s) => !s.deleted_at).toArray(), [], NO_SECTIONS)
}

/** Where a task's section sits among its project's live sections, and how many open tasks it holds. */
export interface SectionPlace {
  row: Section
  first: boolean
  last: boolean
  /** Open, live tasks in the section. */
  count: number
}

/** The task's section place, live; undefined when the task is in no section. */
export function useSectionPlace(sectionId: string | null | undefined, projectId: string | null | undefined): SectionPlace | undefined {
  return useLiveQuery(async () => {
    if (!sectionId || !projectId) return undefined
    const sections = (await db.sections.where('project_id').equals(projectId).toArray()).filter((s) => !s.deleted_at).sort((a, b) => a.position - b.position)
    const i = sections.findIndex((s) => s.id === sectionId)
    if (i < 0) return undefined
    const count = (await dropKept(await db.tasks.filter((tk) => tk.section_id === sectionId && !tk.deleted_at && !tk.completed_at).toArray())).length
    return { row: sections[i], first: i === 0, last: i === sections.length - 1, count }
  }, [sectionId, projectId])
}

// ---- reminders, comments, attachments ----

const NO_REMINDERS: Reminder[] = []

/** Every reminder row of a task, deleted ones too. */
export function useReminderRows(taskId: string | null | undefined): Reminder[] {
  return useLiveQuery(() => (taskId ? db.reminders.where('task_id').equals(taskId).toArray() : NO_REMINDERS), [taskId], NO_REMINDERS)
}

/** The reminder rows of several tasks (`ids` comma-joined, so the query keeps while they do), deleted ones too. */
export function useRemindersOf(ids: string): Reminder[] {
  return useLiveQuery(() => (ids ? db.reminders.where('task_id').anyOf(ids.split(',')).toArray() : NO_REMINDERS), [ids], NO_REMINDERS)
}

/** A task's reminder rows once read (undefined before), for a form that starts from them (habits-complete D6). */
export function useLoadedReminderRows(taskId: string | null): { taskId: string | null; rows: Reminder[] } | undefined {
  return useLiveQuery(async () => ({ taskId, rows: taskId ? await db.reminders.where('task_id').equals(taskId).toArray() : NO_REMINDERS }), [taskId])
}

/** Re-puts reminder rows the service worker wrote straight into IndexedDB, so live queries notice them. */
export async function touchReminders(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const r = await db.reminders.get(id)
    if (r) await db.reminders.put(r)
  }
}

const NO_COMMENTS: Comment[] = []

/** Every comment row of a task, deleted ones too (threads keep a deleted root with live replies). */
export function useCommentRows(taskId: string): Comment[] {
  return useLiveQuery(() => db.comments.where('task_id').equals(taskId).toArray(), [taskId], NO_COMMENTS)
}

/** Number of live comments on a task (0 while loading). */
export function useLiveCommentCount(taskId: string): number {
  return useLiveQuery(() => db.comments.where('task_id').equals(taskId).filter((c) => !c.deleted_at).count(), [taskId], 0)
}

const NO_ATTACHMENTS: Attachment[] = []
const byCreated = (a: Attachment, b: Attachment) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1)

/** The live attachments of a task itself (not of its comments), oldest first. */
export function useTaskAttachments(taskId: string): Attachment[] {
  // A standalone note's (note-attachments): `note:<id>`; no index, attachments are few.
  const note = taskId.startsWith('note:') ? taskId.slice(5) : null
  return useLiveQuery(
    async () => (note ? await db.attachments.filter((a) => a.note_id === note).toArray() : await db.attachments.where('task_id').equals(taskId).toArray())
      .filter((a) => !a.deleted_at && !a.comment_id && (note || !a.note_id)).sort(byCreated),
    [taskId], NO_ATTACHMENTS,
  )
}

const NO_BY_COMMENT = new Map<string, Attachment[]>()

/** The live attachments of a task's comments, by comment id, oldest first. */
export function useCommentAttachments(taskId: string): Map<string, Attachment[]> {
  return useLiveQuery(async () => {
    const byComment = new Map<string, Attachment[]>()
    const rows = (await db.attachments.where('task_id').equals(taskId).toArray()).filter((a) => a.comment_id && !a.deleted_at)
    for (const a of rows.sort((x, y) => x.created_at - y.created_at)) {
      const list = byComment.get(a.comment_id!)
      if (list) list.push(a)
      else byComment.set(a.comment_id!, [a])
    }
    return byComment
  }, [taskId], NO_BY_COMMENT)
}

const NO_BLOBS = new Map<string, AttachmentBlob>()

/** The locally held file contents of these attachments, by id. */
export function useAttachmentBlobs(rows: readonly Pick<Attachment, 'id'>[]): Map<string, AttachmentBlob> {
  return useLiveQuery(async () => {
    const list = await db.attachmentBlobs.bulkGet(rows.map((r) => r.id))
    return new Map(list.filter((b): b is AttachmentBlob => !!b).map((b) => [b.id, b]))
  }, [rows], NO_BLOBS)
}

// ---- notifications, calendar, meta ----

/** The newest in-app notifications, newest first; undefined until read, so a part can wait for it before it draws. */
export function useNotificationsRead(limit = 50): AppNotification[] | undefined {
  return useLiveQuery(() => db.notifications.orderBy('createdAt').reverse().limit(limit).toArray(), [limit])
}

/** The calendar subscriptions cached with the last event refresh (for offline). */
export async function cachedCalendarSubscriptions(): Promise<CalendarSubscription[]> {
  // Calendar sync's calendars come with the events but are not the user's subscriptions.
  return (await db.calendarSubscriptions.toArray()).filter((s) => !s.managed)
}

const CALENDAR_CONNECTIONS_META_KEY = 'calendarConnections'

/** The calendar sync connections of the last load (calendar-two-way): shown offline. Never a password: the server sends none. */
export function cachedCalendarConnections(): Promise<CalendarConnection[]> {
  return getMeta<CalendarConnection[]>(CALENDAR_CONNECTIONS_META_KEY, [])
}

/** Keeps the calendar sync connections of a load for the offline panel. */
export function cacheCalendarConnections(list: CalendarConnection[]): Promise<void> {
  return setMeta(CALENDAR_CONNECTIONS_META_KEY, list)
}

const ISSUE_CONNECTIONS_META_KEY = 'issueConnections'

/** The issue connections of the last load (issue-import D13): shown offline. Never a token: the server sends none. */
export function cachedIssueConnections(): Promise<IssueConnection[]> {
  return getMeta<IssueConnection[]>(ISSUE_CONNECTIONS_META_KEY, [])
}

/** Keeps the issue connections of a load for the offline panel. */
export function cacheIssueConnections(list: IssueConnection[]): Promise<void> {
  return setMeta(ISSUE_CONNECTIONS_META_KEY, list)
}

/** A device-local setting from the meta table, live; `fallback` while loading or unset. */
export function useMeta<T>(key: string, fallback: T): T {
  return useLiveQuery(() => getMeta<T>(key, fallback), [key], fallback)
}

/** useMeta, but undefined until the stored value has been read. */
// The last value read under each meta key in this tab, by the local data's epoch: a screen
// that mounts again starts from it rather than from "not read yet", and the live read takes
// over a moment later; nothing read before a sign-out or an account switch is used after it.
const lastMeta = new Map<string, unknown>()

/** A device meta value, undefined until first read; it starts from the value last read under `key` in this tab (project-query-filter D1). */
export function useMetaRead<T>(key: string, fallback: T): T | undefined {
  const cacheKey = `${localEpoch()}:${key}`
  const value = useLiveQuery(() => getMeta<T>(key, fallback), [key], lastMeta.get(cacheKey) as T | undefined)
  if (value !== undefined) lastMeta.set(cacheKey, value)
  return value
}

// ---- names for history ----

/**
 * Names for the reference fields that history shows (assignee, project, section,
 * parent task), from local data; `parents` are the task ids a change names.
 */
export function useReferenceNames(parents: readonly string[]): Map<string, string> {
  return useLiveQuery(async () => {
    const m = new Map<string, string>()
    for (const ms of await db.memberships.toArray()) for (const u of ms.members) m.set(`assignee_id:${u.userId}`, u.name || u.email)
    for (const p of await db.projects.toArray()) m.set(`project_id:${p.id}`, p.name)
    for (const x of await db.sections.toArray()) m.set(`section_id:${x.id}`, x.name)
    for (const task of await db.tasks.bulkGet(parents as string[])) if (task) m.set(`parent_id:${task.id}`, task.title || t('Untitled'))
    return m
  }, [parents], NO_NAMES)
}

const NO_NAMES = new Map<string, string>()

// ---- device-local settings (the meta table, never synced) ----

export function setCalendarShowCompleted(show: boolean): Promise<void> {
  return setMeta(CALENDAR_COMPLETED_META_KEY, show)
}

/** Saves the Day and Week view preferences of this device (time-blocking D7). */
export function saveGridPrefs(prefs: GridPrefs): Promise<void> {
  return setMeta(GRID_PREFS_META_KEY, normalizeGridPrefs(prefs))
}

const noteFoldKey = (projectId: string) => `project-note-folded:${projectId}`

/** Whether a project's note is folded on this device (folded until opened). */
export function useProjectNoteFolded(projectId: string): boolean {
  return useMeta(noteFoldKey(projectId), true)
}

/** Folds or unfolds a project's note on this device. */
export function setProjectNoteFolded(projectId: string, folded: boolean): Promise<void> {
  return setMeta(noteFoldKey(projectId), folded)
}
