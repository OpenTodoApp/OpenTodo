// Several projects to the Trash, or back from the archive, at once (OpenSpec change
// trash-several-projects, GitHub issue 2727): the Projects page's selection bar. Each
// is one batch with one Undo, applied locally first like every write.
import { AUTO_ARCHIVE_SKIP_KEY } from './archive'
import { toProposed } from './bulk'
import { db, getMeta, setMeta } from './db'
import { getDeviceId, planDeleteProjects, type Change } from './ops'
import { canEditProject, membershipMap, roleOf } from './sharing'
import type { Membership, Project } from './types'
import { applyBatch } from './undo'
import type { AssistantUndo } from './db'
import { t } from './i18n'

interface Done { entry: AssistantUndo | null; label: string }

const projectsWord = (n: number) => t('{n, plural, one {# project} other {# projects}}', { n })

/**
 * Whether the selection may move a project to the Trash: the user's own project, not
 * shared with anyone. A shared project is deleted for every member and copies its open
 * tasks to the owner's Inbox, so it goes one at a time from its own menu.
 */
export function canTrashTogether(id: string, memberships: Map<string, Membership>): boolean {
  return !memberships.has(id)
}

/** What moving `ids` to the Trash takes: them and their sub-projects (archived or not) down to a shared one, which stays, and their open tasks. */
export async function trashPlan(ids: readonly string[]): Promise<{ ids: string[]; open: number; memberships: Map<string, Membership> }> {
  const memberships = await membershipMap()
  const all = (await db.projects.toArray()).filter((p) => !p.deleted_at) as Project[]
  const children = new Map<string, string[]>()
  for (const p of all) if (p.parent_id) children.set(p.parent_id, [...(children.get(p.parent_id) ?? []), p.id])
  // Down the tree as far as the projects may go: a shared sub-project stays with everything under it.
  const out = new Set<string>()
  const take = (id: string) => {
    if (out.has(id) || !canTrashTogether(id, memberships)) return
    out.add(id)
    for (const c of children.get(id) ?? []) take(c)
  }
  for (const id of ids) if (all.some((p) => p.id === id)) take(id)
  const open = out.size ? await db.tasks.where('project_id').anyOf([...out]).filter((tk) => !tk.deleted_at && !tk.completed_at).count() : 0
  return { ids: [...out], open, memberships }
}

/** Move the planned projects to the Trash as one batch with Undo; their tasks stay with them, as deleting one does. */
export async function trashProjectsUndoable(plan: { ids: readonly string[]; memberships: Map<string, Membership> }, shown: number): Promise<Done> {
  if (!plan.ids.length) return { entry: null, label: '' }
  await getDeviceId()
  const changes = await planDeleteProjects(plan.ids, plan.memberships)
  const label = t('Moved {projects} to the Trash', { projects: projectsWord(shown) })
  return { entry: await applyBatch(await toProposed(changes, plan.memberships), { source: 'action', label }), label }
}

/**
 * Restore several archived projects as one batch with Undo (each as restoring one does:
 * only that project, and it joins this device's list that automatic archiving skips).
 */
export async function restoreProjectsUndoable(ids: readonly string[]): Promise<Done> {
  const memberships = await membershipMap()
  const rows = (await db.projects.bulkGet([...ids])).filter((p): p is Project => !!p && !!p.archived && !p.deleted_at && canEditProject(roleOf(p.id, memberships)))
  if (!rows.length) return { entry: null, label: '' }
  const skip = new Set(await getMeta<string[]>(AUTO_ARCHIVE_SKIP_KEY, []))
  for (const p of rows) skip.add(p.id)
  await setMeta(AUTO_ARCHIVE_SKIP_KEY, [...skip])
  await getDeviceId()
  const changes: Change[] = rows.map((p) => ({ entity: 'project', entityId: p.id, patch: { archived: false } }))
  const label = t('Restored {projects}', { projects: projectsWord(rows.length) })
  return { entry: await applyBatch(await toProposed(changes, memberships), { source: 'action', label }), label }
}
