// Workspaces on the device (OpenSpec change `workspaces`, design D2, D4, D5, D15).
//
// A workspace is not a sync scope: projects, labels, views and project-less
// tasks carry `workspace_id`, and the device partitions what it shows. The
// rules live in one place, the `Partition` below, pinned against the server by
// internal/sync/testdata/workspaces_fixture.json:
// - absent or null `workspace_id` means the default workspace;
// - a task with a known project follows the project, else its parent task, else its own value;
// - a sub-project follows its root ancestor; a missing parent ends the chain;
// - a workspace this account is not in (not received yet, or a project shared
//   from another account's workspace) reads as the default workspace.
// The current workspace is device state in the `meta` table, never synced.
// It can also be All workspaces (OpenSpec change all-workspaces, design D1): the
// reserved value `*`, which shows Today, Upcoming and the Calendar over every
// counted workspace while new things go to the default workspace.
import { db, getMeta, setMeta, tableOf } from './db'
import type { Label, Project, Task, UserPrefs, View, Workspace, WorkspaceEntry, WorkspaceGroup, WorkspaceMember } from './types'
import { t } from './i18n'

/** The meta key of this device's current workspace. */
export const CURRENT_WORKSPACE_KEY = 'currentWorkspace'

/** The stored current workspace that means All workspaces (all-workspaces D1). */
export const ALL_WORKSPACES = '*'

/** Parent chains longer than this are cut, so a cycle cannot loop (the server uses the same bound). */
const MAX_DEPTH = 64

export type ProjectLike = Pick<Project, 'id'> & { workspace_id?: string | null; parent_id?: string | null }
export type TaskLike = Pick<Task, 'id'> & { workspace_id?: string | null; project_id?: string | null; parent_id?: string | null }

/** Places entities in one account's workspaces. */
export class Partition {
  readonly defaultId: string
  private readonly known: Set<string>
  private readonly projects: Map<string, ProjectLike>
  private readonly tasks: Map<string, TaskLike>

  constructor(defaultId: string, known: Iterable<string>, projects: Iterable<ProjectLike> = [], tasks: Iterable<TaskLike> = []) {
    this.defaultId = defaultId
    this.known = new Set(known)
    this.projects = new Map([...projects].map((p) => [p.id, p]))
    this.tasks = new Map([...tasks].map((t) => [t.id, t]))
  }

  /** An empty, unknown or foreign workspace id reads as the default. */
  own(workspaceId: string | null | undefined): string {
    return workspaceId && this.known.has(workspaceId) ? workspaceId : this.defaultId
  }

  /** The workspace of a project: its root ancestor's own value. */
  project(id: string): string {
    let cur = this.projects.get(id)
    if (!cur) return this.defaultId
    for (let i = 0; i < MAX_DEPTH && cur.parent_id; i++) {
      const parent: ProjectLike | undefined = this.projects.get(cur.parent_id)
      if (!parent) break
      cur = parent
    }
    return this.own(cur.workspace_id)
  }

  /** The workspace of a task: its project's when known, else its parent task's, else its own. */
  task(id: string): string {
    const cur = this.tasks.get(id)
    return cur ? this.taskRow(cur) : this.defaultId
  }

  /** Like task(), for a row that may not be in the partition's task list. */
  taskRow(row: TaskLike): string {
    let cur = row
    for (let i = 0; i < MAX_DEPTH; i++) {
      if (cur.project_id && this.projects.has(cur.project_id)) return this.project(cur.project_id)
      const parent = cur.parent_id ? this.tasks.get(cur.parent_id) : undefined
      if (!parent) break
      cur = parent
    }
    return this.own(cur.workspace_id)
  }
}

/** The entity kinds that belong to a workspace. */
export type PartitionedKind = 'project' | 'task' | 'label' | 'view'

/**
 * The id to write as `workspace_id` for a new entity in `current`: null for the
 * default workspace, so devices from before the change and the default by
 * absence agree.
 */
export function workspaceIdFor(current: string, workspaces: readonly Workspace[]): string | null {
  const w = workspaces.find((x) => x.id === current)
  return w && !w.default ? w.id : null
}

/** The default workspace's id among the cached ones, '' before the first sync with a server that knows workspaces. */
export function defaultWorkspaceId(workspaces: readonly Workspace[]): string {
  return workspaces.find((w) => w.default)?.id ?? ''
}

/** The current workspace among `workspaces`: the stored choice when it still exists, else the default. */
export function resolveCurrent(stored: string | null | undefined, workspaces: readonly Workspace[]): string {
  return stored && workspaces.some((w) => w.id === stored) ? stored : defaultWorkspaceId(workspaces)
}

/** Whether the stored choice opens All workspaces: only with two or more workspaces, else the default opens quietly. */
export function resolveAll(stored: string | null | undefined, workspaces: readonly Workspace[]): boolean {
  return stored === ALL_WORKSPACES && workspaces.length > 1
}

/**
 * The workspaces left out of All workspaces (`user_prefs.all_workspaces_hidden`,
 * all-workspaces D3): anything but a JSON array reads as none; non-string entries are dropped.
 */
export function readAllHidden(row: Partial<UserPrefs> | null | undefined): string[] {
  const v = row?.all_workspaces_hidden
  if (typeof v !== 'string' || !v) return []
  try {
    const parsed: unknown = JSON.parse(v)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

/** The value to store after showing or hiding one workspace: unknown ids are kept, sorted, "" when none is left out. */
export function allHiddenValue(row: Partial<UserPrefs> | null | undefined, workspaceId: string, hide: boolean): string {
  const ids = new Set(readAllHidden(row))
  if (hide) ids.add(workspaceId)
  else ids.delete(workspaceId)
  return ids.size > 0 ? JSON.stringify([...ids].sort()) : ''
}

/** The ids of the workspaces All workspaces counts, in the list's order: every one not left out. */
export function countedWorkspaces(list: readonly Workspace[], hidden: readonly string[]): string[] {
  const out = new Set(hidden)
  return list.filter((w) => !out.has(w.id)).map((w) => w.id)
}

/** This device's current workspace id, resolved against the cache. */
export async function currentWorkspaceId(): Promise<string> {
  const [stored, all] = await Promise.all([getMeta<string>(CURRENT_WORKSPACE_KEY, ''), db.workspaces.toArray()])
  return resolveCurrent(stored, all)
}

/** Makes `id` (or ALL_WORKSPACES) this device's current workspace. */
export async function switchTo(id: string): Promise<void> {
  await setMeta(CURRENT_WORKSPACE_KEY, id)
}

/** Sorts workspaces the way the switcher lists them: the default first, then by name. */
export function sortWorkspaces(list: readonly Workspace[]): Workspace[] {
  return list.slice().sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

/**
 * Replaces the cached directory with a sync response's `workspaces` (design D8)
 * and returns the ids of the workspaces that are gone from it.
 */
/**
 * JSON with the keys of every object sorted, at every level (a key array as the
 * replacer would also drop nested keys, such as those of `features`).
 */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

/** The same rows by id, field for field and at every depth (stored rows come back in key order). */
function sameRows<T extends { id: string }>(stored: readonly T[], next: readonly T[]): boolean {
  if (stored.length !== next.length) return false
  const byId = new Map(stored.map((r) => [r.id, r]))
  return next.every((r) => {
    const s = byId.get(r.id)
    return !!s && stable(s) === stable(r)
  })
}

export async function storeWorkspaces(entries: readonly WorkspaceEntry[]): Promise<string[]> {
  const workspaces: Workspace[] = entries.map(({ id, name, icon, color, default: isDefault, role, ownerId, features }) => ({ id, name, icon: icon ?? '', color: color ?? '', default: !!isDefault, role, ownerId, features: features ?? {} }))
  const members: WorkspaceMember[] = entries.flatMap((w) => (w.members ?? []).map((m) => ({ id: `${w.id}\u0000${m.userId}`, workspaceId: w.id, userId: m.userId, name: m.name, role: m.role })))
  const groups: WorkspaceGroup[] = entries.flatMap((w) => (w.groups ?? []).map((g) => ({ id: g.id, workspaceId: w.id, name: g.name, members: g.members ?? [] })))
  let gone: string[] = []
  await db.transaction('rw', db.workspaces, db.workspaceMembers, db.groups, async () => {
    // Every exchange brings the directory, nearly always unchanged: rewriting it woke
    // every live read of the workspace state, which derived the 10,000 visible
    // tasks again after each sync (list-rendering-at-scale).
    const [was, wasMembers, wasGroups] = await Promise.all([db.workspaces.toArray(), db.workspaceMembers.toArray(), db.groups.toArray()])
    if (sameRows(was, workspaces) && sameRows(wasMembers, members) && sameRows(wasGroups, groups)) return
    const before = was.map((w) => w.id)
    const now = new Set(workspaces.map((w) => w.id))
    gone = before.filter((id) => !now.has(id))
    await Promise.all([db.workspaces.clear(), db.workspaceMembers.clear(), db.groups.clear()])
    await Promise.all([db.workspaces.bulkPut(workspaces), db.workspaceMembers.bulkPut(members), db.groups.bulkPut(groups)])
  })
  return gone
}

// ---- the partition of what the device shows ----

/** The device's workspace state: the current workspace, the default and every cached one. */
export interface WorkspaceState {
  /** A real workspace: in All workspaces, the default one, where new things go (all-workspaces D4). */
  current: string
  defaultId: string
  list: Workspace[]
  /** All workspaces is chosen (all-workspaces D1). */
  all?: boolean
  /** In All workspaces, the ids of the counted workspaces (D2). */
  shown?: readonly string[]
}

/** Reads the workspace state; inside a live query it re-runs when either changes (and the counted set in All workspaces). */
export async function readWorkspaceState(): Promise<WorkspaceState> {
  const [stored, list] = await Promise.all([getMeta<string>(CURRENT_WORKSPACE_KEY, ''), db.workspaces.toArray()])
  const state: WorkspaceState = { current: resolveCurrent(stored, list), defaultId: defaultWorkspaceId(list), list: sortWorkspaces(list) }
  if (!resolveAll(stored, list)) return state
  // Read only in All workspaces, so other preference writes don't wake every workspace reader.
  const hidden = readAllHidden(await db.userPrefs.get('me'))
  return { ...state, all: true, shown: countedWorkspaces(state.list, hidden) }
}

/** The workspaces the device shows now: the counted ones in All workspaces, else the current one. */
function shownIds(state: WorkspaceState, p: Partition): ReadonlySet<string> {
  return new Set(state.all ? state.shown ?? [] : [p.own(state.current)])
}

/** Whether the partition can change anything: an account with one workspace sees everything. */
function partitioned(state: WorkspaceState): boolean {
  return state.list.length > 1
}

/** The projects of the current workspace (rows of every state). */
export function projectsIn<T extends ProjectLike>(state: WorkspaceState, projects: readonly T[]): T[] {
  if (!partitioned(state)) return projects as T[]
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects)
  const here = shownIds(state, p)
  return projects.filter((x) => here.has(p.project(x.id)))
}

/** The tasks of the current workspace; `projects` must be every project row. */
export function tasksIn<T extends TaskLike>(state: WorkspaceState, projects: readonly ProjectLike[], tasks: readonly T[]): T[] {
  if (!partitioned(state)) return tasks as T[]
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
  const here = shownIds(state, p)
  return tasks.filter((x) => here.has(p.taskRow(x)))
}

/** Labels or views of the current workspace: their own workspace_id decides. */
export function ownIn<T extends Label | View>(state: WorkspaceState, rows: readonly T[]): T[] {
  if (!partitioned(state)) return rows as T[]
  const p = new Partition(state.defaultId, state.list.map((w) => w.id))
  const here = shownIds(state, p)
  return rows.filter((x) => here.has(p.own(x.workspace_id)))
}

/**
 * For a task leaving its project for no project (the Inbox): the workspace_id
 * that keeps it in the workspace it is in, null for the default workspace;
 * undefined for an account with one workspace, which writes nothing (#508).
 */
export type KeepWorkspace = (task: TaskLike) => string | null | undefined

/** The KeepWorkspace of this device's data. */
export async function keepWorkspaceFor(): Promise<KeepWorkspace> {
  const state = await readWorkspaceState()
  if (!partitioned(state)) return () => undefined
  const [projects, tasks] = await Promise.all([db.projects.toArray(), db.tasks.toArray()])
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
  return (task) => {
    const ws = p.taskRow(task)
    return ws === p.defaultId ? null : ws
  }
}

/**
 * For a project getting a new parent: the workspace_id that keeps it in the
 * workspace it is in (a sub-project follows its root, so once it is a top-level
 * project its own value decides; issue 544). Null for the default workspace;
 * undefined when nothing needs writing: an account with one workspace, or the
 * project already carries that value.
 */
export async function keepProjectWorkspace(id: string): Promise<string | null | undefined> {
  const state = await readWorkspaceState()
  if (!partitioned(state)) return undefined
  const projects = await db.projects.toArray()
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, [])
  const ws = p.project(id)
  const keep = ws === p.defaultId ? null : ws
  const own = projects.find((x) => x.id === id)?.workspace_id ?? null
  return keep === own ? undefined : keep
}

/** The workspace_id a new project, label, view or project-less task gets here: null in the default workspace. */
export async function newWorkspaceId(): Promise<string | null> {
  const state = await readWorkspaceState()
  return workspaceIdFor(state.current, state.list)
}

/** The fields a new entity carries for the current workspace: none in the default one, so the op footprint stays. */
export async function workspaceFields(): Promise<{ workspace_id?: string }> {
  const id = await newWorkspaceId()
  return id ? { workspace_id: id } : {}
}

// ---- the directory from the sync response ----

const goneListeners = new Set<(names: string[]) => void>()

/** Subscribes to "the current workspace is no longer available" (the shell shows a toast); returns the unsubscribe. */
export function onCurrentWorkspaceGone(fn: (names: string[]) => void): () => void {
  goneListeners.add(fn)
  return () => goneListeners.delete(fn)
}

/**
 * Stores a sync response's directory. When the device's current workspace is
 * gone from it (left, removed or deleted), the device falls back to the
 * default workspace and the listeners are told its name.
 */
export async function storeWorkspacesFromSync(entries: readonly WorkspaceEntry[]): Promise<void> {
  const before = await db.workspaces.toArray()
  const stored = await getMeta<string>(CURRENT_WORKSPACE_KEY, '')
  const gone = await storeWorkspaces(entries)
  if (stored && gone.includes(stored)) {
    await setMeta(CURRENT_WORKSPACE_KEY, '')
    const name = before.find((w) => w.id === stored)?.name ?? ''
    for (const fn of goneListeners) fn([name])
  }
}

/** A task and its parent tasks, up to the depth a partition follows. */
async function taskWithParents(id: string): Promise<TaskLike[]> {
  const rows: TaskLike[] = []
  let next: string | null | undefined = id
  for (let i = 0; next && i <= MAX_DEPTH; i++) {
    const row: TaskLike | undefined = await db.tasks.get(next)
    if (!row) break
    rows.push(row)
    next = row.parent_id
  }
  return rows
}

/** The workspace an entity belongs to, from the local data. */
export async function workspaceOfEntity(kind: PartitionedKind, id: string): Promise<string | null> {
  const state = await readWorkspaceState()
  if (state.list.length <= 1) return null
  // A task's workspace needs only the task and its parents, read by key: opening a task read
  // every task first, a second each in a big account, and the reads queued behind each other
  // while the cursor moved through a list with the side panel open (#4191).
  const [projects, tasks] = await Promise.all([db.projects.toArray(), kind !== 'task' ? Promise.resolve([]) : taskWithParents(id)])
  const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
  let ws: string
  if (kind === 'project') ws = p.project(id)
  else if (kind === 'task') ws = p.task(id)
  else {
    const row = (await tableOf(kind).get(id)) as { workspace_id?: string | null } | undefined
    ws = p.own(row?.workspace_id)
  }
  return ws
}

/** A workspace's name as shown: the default workspace's untouched name is translated. */
export function workspaceLabel(name: string, isDefault: boolean): string {
  return isDefault && name === 'Personal' ? t('Personal') : name
}
