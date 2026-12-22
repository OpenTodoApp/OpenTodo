// The parent's people a project moved under a shared project lacks (GitHub issue
// #3433), read from this device's data; the offer itself is app/parentSharing.ts.
import { db } from './db'
import { currentUserId, grantableRoles, membershipMap, roleOf } from './sharing'
import type { ProjectMember, ProjectRole } from './types'

/** The parent's people the moved project lacks, each with the role to give them; empty when there is nothing to offer. */
export async function parentPeople(projectId: string): Promise<{ parent: string; people: { member: ProjectMember; role: ProjectRole }[] }> {
  const none = { parent: '', people: [] }
  const project = await db.projects.get(projectId)
  if (!project?.parent_id) return none
  const [memberships, me, parent] = await Promise.all([membershipMap(), currentUserId(), db.projects.get(project.parent_id)])
  const shared = memberships.get(project.parent_id)
  if (!shared || !parent) return none
  const grantable: ProjectRole[] = grantableRoles(roleOf(projectId, memberships))
  if (!grantable.length) return none
  const already = new Set([me, ...(memberships.get(projectId)?.members.map((m) => m.userId) ?? [])])
  const people = shared.members
    .filter((m) => !already.has(m.userId) && m.kind !== 'agent')
    .map((member) => {
      const wanted: ProjectRole = member.role === 'owner' ? 'admin' : member.role
      // The strongest role the mover may give, no stronger than the one they have on the parent.
      const role = grantable.includes(wanted) ? wanted : grantable.filter((r) => r !== 'admin').at(-1) ?? grantable[0]
      return { member, role }
    })
  return { parent: parent.name, people }
}

/** A project's parent id and name, or nulls when it is gone. */
export async function projectPlace(projectId: string): Promise<{ parentId: string | null; name: string }> {
  const p = await db.projects.get(projectId)
  return { parentId: p?.parent_id ?? null, name: p?.name ?? '' }
}
