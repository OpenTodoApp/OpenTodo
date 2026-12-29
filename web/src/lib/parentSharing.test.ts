// #3433: a project moved under a shared project is offered the parent's people.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from './db'
import { createProject, resetDeviceId } from './ops'
import { setCurrentUserId, storeMemberships } from './sharing'
import { parentPeople } from './parentSharing'

let n = 0
beforeEach(async () => {
  useDatabase(`parent-sharing-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('me')
})

const member = (userId: string, role: 'owner' | 'admin' | 'editor' | 'viewer') => ({ userId, name: userId, email: `${userId}@example.com`, role })

describe('parentPeople', () => {
  it('lists the parent\'s other people with their roles, an owner as admin, none for an unshared parent', async () => {
    const family = await createProject({ name: 'Family' })
    const garden = await createProject({ name: 'Garden', parent_id: family })
    expect((await parentPeople(garden)).people).toEqual([])
    await storeMemberships([{ projectId: family, role: 'admin', ownerId: 'ana', members: [member('ana', 'owner'), member('me', 'admin'), member('bo', 'viewer')] }])
    const { parent, people } = await parentPeople(garden)
    expect(parent).toBe('Family')
    expect(people.map((p) => [p.member.userId, p.role])).toEqual([['ana', 'admin'], ['bo', 'viewer']])
  })

  it('leaves out people the moved project already has, and offers nothing to a viewer of it', async () => {
    const family = await createProject({ name: 'Family' })
    const garden = await createProject({ name: 'Garden', parent_id: family })
    await storeMemberships([
      { projectId: family, role: 'owner', ownerId: 'me', members: [member('me', 'owner'), member('bo', 'editor'), member('cy', 'editor')] },
      { projectId: garden, role: 'owner', ownerId: 'me', members: [member('me', 'owner'), member('bo', 'editor')] },
    ])
    expect((await parentPeople(garden)).people.map((p) => p.member.userId)).toEqual(['cy'])
    await storeMemberships([
      { projectId: family, role: 'owner', ownerId: 'me', members: [member('me', 'owner'), member('cy', 'editor')] },
      { projectId: garden, role: 'viewer', ownerId: 'dee', members: [member('dee', 'owner'), member('me', 'viewer')] },
    ])
    expect((await parentPeople(garden)).people).toEqual([])
  })
})
