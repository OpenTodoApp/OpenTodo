// Which custom fields apply to a project (OpenSpec inherited-custom-fields D1,
// workspace-fields D2, global-fields D2): the person's global fields, its
// workspace's live fields, then its ancestors' live
// definitions, farthest first, then its own. Pure, so the filter engine, the
// panel and the definition checks share one rule; the Go port is internal/sync
// ApplicableFields, pinned by fields.vectors.json.
import { compareByPosition } from './ordering'
import { descendants } from './tree'
import type { FieldDef, Project } from './types'

/**
 * Which workspace's fields apply to a project (workspace-fields D2): `project`
 * is that workspace, or '' when none applies (someone else shared the project,
 * or the person does not own its workspace); `defaultWorkspace` is the default
 * workspace and `owns` whether the person owns a workspace (always ALL_WORKSPACES);
 * `mine` whether a project is the person's own, so their global fields apply
 * (global-fields D2). Made by fieldPlace.
 */
export interface FieldPlacement {
  project(id: string): string
  defaultWorkspace(): string
  owns(workspaceId: string): boolean
  mine(projectId: string): boolean
}

/**
 * The workspace_id of a global field (global-fields D1): a workspace field for
 * every project of the person, in every workspace. No workspace id is "*".
 */
export const ALL_WORKSPACES = '*'

/** The part of a Partition (lib/workspaces.ts) a placement reads. */
export interface ProjectPartition {
  readonly defaultId: string
  project(id: string): string
}

/**
 * The placement of a partition: the person's own projects in a workspace they
 * own. `owned` are the workspaces whose role is owner; `foreign` the projects
 * someone else shared with the person. The Go twin is internal/sync FieldPlace.
 */
export function fieldPlace(partition: ProjectPartition, owned: Iterable<string>, foreign: Iterable<string>): FieldPlacement {
  const mine = new Set(owned)
  const theirs = new Set(foreign)
  return {
    project: (id) => {
      if (theirs.has(id)) return ''
      const ws = partition.project(id)
      return mine.has(ws) ? ws : ''
    },
    defaultWorkspace: () => partition.defaultId,
    owns: (ws) => ws === ALL_WORKSPACES || (!!ws && mine.has(ws)),
    mine: (id) => !!id && !theirs.has(id),
  }
}

/** Whether a definition belongs to a workspace rather than a project (workspace-fields D1). */
export function isWorkspaceField(d: Pick<FieldDef, 'project_id'>): boolean {
  return !d.project_id
}

/** Whether a definition is a global field: a workspace field of ALL_WORKSPACES (global-fields D1). */
export function isGlobalField(d: Pick<FieldDef, 'project_id' | 'workspace_id'>): boolean {
  return isWorkspaceField(d) && d.workspace_id === ALL_WORKSPACES
}

/**
 * The workspace a workspace field belongs to: its own workspace_id, null reading
 * as the default. Unlike a label's, an id the account does not know (a deleted
 * workspace) is not read as the default, so such a field applies nowhere.
 */
export function fieldWorkspace(d: Pick<FieldDef, 'workspace_id'>, place: FieldPlacement): string {
  return d.workspace_id || place.defaultWorkspace()
}

/**
 * The live fields of one workspace, in position order (for ALL_WORKSPACES, the
 * global fields). They apply only while the person owns the workspace
 * (workspace-fields D1); without a placement there are none.
 */
export function workspaceFields(workspace: string, place: FieldPlacement | null | undefined, defs: readonly FieldDef[]): FieldDef[] {
  if (!place || !place.owns(workspace)) return []
  return defs.filter((d) => isWorkspaceField(d) && !d.deleted_at && fieldWorkspace(d, place) === workspace).sort(compareByPosition)
}

/** Live definitions of a project, in position order. Inbox (null) has none. */
export function liveFields(projectId: string | null | undefined, defs: readonly FieldDef[]): FieldDef[] {
  if (!projectId) return []
  return defs.filter((d) => d.project_id === projectId && !d.deleted_at).sort(compareByPosition)
}

/** The part of a project the inheritance rule reads. */
export type FieldProject = Pick<Project, 'id' | 'parent_id'> & { deleted_at?: number | null }

/**
 * The projects whose fields apply to `projectId` (OpenSpec inherited-custom-fields
 * D1): its ancestors farthest first, then the project itself. Ancestors follow raw
 * parent pointers through the given live projects and stop at a missing or
 * deleted parent or a project already visited, so a cycle from concurrent moves
 * lists no project twice. Pinned against the Go port by fields.vectors.json.
 */
export function fieldChain(projectId: string, projects: readonly FieldProject[] | ReadonlyMap<string, FieldProject>): string[] {
  const byId = projects instanceof Map ? projects : new Map((projects as readonly FieldProject[]).map((p) => [p.id, p]))
  const chain = [projectId]
  const seen = new Set(chain)
  // A deleted project is no part of the tree: its own fields still apply, no ancestor's.
  let cur = byId.get(projectId)
  if (cur?.deleted_at) cur = undefined
  while (cur?.parent_id) {
    const parent = byId.get(cur.parent_id)
    if (!parent || parent.deleted_at || seen.has(parent.id)) break
    seen.add(parent.id)
    chain.push(parent.id)
    cur = parent
  }
  return chain.reverse()
}

/**
 * The fields that apply to a project: with a placement, the global fields when
 * the project is the person's own and its workspace's live fields; then the live definitions of its ancestors, farthest first, then
 * its own, each group in position order. Inbox (null) has none.
 */
export function applicableFields(projectId: string | null | undefined, projects: readonly FieldProject[] | ReadonlyMap<string, FieldProject>, defs: readonly FieldDef[], place?: FieldPlacement | null): FieldDef[] {
  if (!projectId) return []
  const every = place?.mine(projectId) ? workspaceFields(ALL_WORKSPACES, place, defs) : []
  const ws = place ? workspaceFields(place.project(projectId), place, defs) : []
  return [...every, ...ws, ...fieldChain(projectId, projects).flatMap((pid) => liveFields(pid, defs))]
}

/**
 * A memoizing lookup of applicable fields per project, for lists that resolve
 * many rows at once (the badges, the filters): one chain walk per project.
 */
export function applicableFieldsLookup(projects: readonly FieldProject[], defs: readonly FieldDef[], place?: FieldPlacement | null): (projectId: string | null | undefined) => FieldDef[] {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const cache = new Map<string, FieldDef[]>()
  return (projectId) => {
    if (!projectId) return []
    let hit = cache.get(projectId)
    if (!hit) {
      hit = applicableFields(projectId, byId, defs, place)
      cache.set(projectId, hit)
    }
    return hit
  }
}

/** The live projects below `projectId` at any depth, following raw parent pointers (cycle-safe). */
export function fieldDescendants(projectId: string, projects: readonly FieldProject[]): string[] {
  return [...descendants(projectId, projects.filter((p) => !p.deleted_at))]
}
