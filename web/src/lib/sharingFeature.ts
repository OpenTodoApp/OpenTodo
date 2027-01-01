// The Sharing switch of a workspace (OpenSpec change sharing-switch, GitHub issue 3743).
// Off hides the ways to start sharing: Share, Assign, "Assigned to me", publishing a page,
// inviting a habit partner. What is shared or public already keeps its controls, so nobody
// is left with a project others can see and no way to tell.
import { useMemo } from 'react'
import { useTaskFeature } from './allWorkspaces'
import { useMembershipMap, useProjects } from './localData'
import { sharedWithOthers } from './sharing'

export interface Sharing {
  /** Sharing controls of a project: the switch is on, or the project has other people. */
  inProject: (projectId: string | null | undefined) => boolean
  /** Places that gather shared work ("Assigned to me"): the switch is on, or some project here has other people. */
  anywhere: boolean
}

export function useSharing(): Sharing {
  const on = useTaskFeature()
  const memberships = useMembershipMap()
  const projects = useProjects()
  return useMemo(() => {
    const people = (id: string | null | undefined) => !!id && sharedWithOthers(memberships.get(id))
    return {
      inProject: (id) => on(id ? { id: '', project_id: id } : null, 'sharing') || people(id),
      anywhere: on(null, 'sharing') || projects.some((p) => people(p.id)),
    }
  }, [on, memberships, projects])
}
