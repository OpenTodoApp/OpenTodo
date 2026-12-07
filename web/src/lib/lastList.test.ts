// The Last used start view's memory (OpenSpec change start-view-last-used): which pages
// count, the fallback when the list is gone, one list checked against the workspace, never an op.
import { beforeEach, describe, expect, it } from 'vitest'
import { getMeta, useDatabase } from './db'
import { applyOps, createProject, getDeviceId, resetDeviceId } from './ops'
import { createLabel } from './labels'
import { LAST_LIST_KEY, lastList, listOf, rememberList } from './lastList'
import { createView, resolveStartView, setStartView } from './views'
import { switchTo } from './workspaces'
import type { Workspace } from './types'

let n = 0
let db = useDatabase('last-list-init')
beforeEach(() => {
  db = useDatabase(`last-list-${Date.now()}-${n++}`)
  resetDeviceId()
})

const ws = (id: string, isDefault = false): Workspace => ({ id, name: id, icon: '', color: '', default: isDefault, role: 'owner', ownerId: 'u1', features: {} } as Workspace)
const remove = async (entity: 'project' | 'label' | 'view', id: string, field = 'deleted_at', value: unknown = Date.now()) => {
  await getDeviceId()
  await applyOps([{ id: `${entity}-${id}-${field}`, entity, entityId: id, field, value, ts: Date.now() + 60_000, device: 'phone' }])
}

describe('which pages are lists', () => {
  it('remembers task lists and overviews, and nothing else', () => {
    expect(listOf({ view: 'today' })).toEqual({ view: 'today' })
    expect(listOf({ view: 'project', id: 'p1' })).toEqual({ view: 'project', id: 'p1' })
    expect(listOf({ view: 'label', id: 'l1' })).toEqual({ view: 'label', id: 'l1' })
    expect(listOf({ view: 'view', id: 'v1' })).toEqual({ view: 'view', id: 'v1' })
    // A dated page reopens on today; a folded place reopens its replacement (fewer-destinations).
    expect(listOf({ view: 'week', date: '2026-01-05' } as never)).toEqual({ view: 'week' })
    expect(listOf({ view: 'loop', move: 'clarify' } as never)).toEqual({ view: 'today' })
    expect(listOf({ view: 'next' })).toEqual({ view: 'anytime' })
    expect(listOf({ view: 'year', date: '2026-01-05' } as never)).toEqual({ view: 'month' })
    for (const view of ['task', 'settings', 'filter', 'help', 'notes', 'focus', 'review', 'triage', 'display', 'import', 'trash']) {
      expect(listOf({ view, id: 'x' }), view).toBeNull()
    }
  })
})

describe('the Last used start view', () => {
  it('reopens the last list, per device and never in the op log', async () => {
    const pid = await createProject({ name: 'Groceries' })
    await setStartView('last')
    const before = await db.outbox.count()
    await rememberList({ view: 'project', id: pid })
    expect(await resolveStartView()).toEqual({ kind: 'last', list: { view: 'project', id: pid } })
    await rememberList({ view: 'today' })
    expect(await resolveStartView()).toEqual({ kind: 'last', list: { view: 'today' } })
    expect(await db.outbox.count()).toBe(before)
  })

  it('keeps the list under a task page, Settings or a new view', async () => {
    const pid = await createProject({ name: 'Packing' })
    await setStartView('last')
    await rememberList({ view: 'project', id: pid })
    await rememberList({ view: 'task', id: 't1' })
    await rememberList({ view: 'settings' })
    await rememberList({ view: 'filter' })
    expect(await resolveStartView()).toEqual({ kind: 'last', list: { view: 'project', id: pid } })
  })

  it('opens the Inbox quietly with no list yet, and keeps the choice', async () => {
    await setStartView('last')
    expect(await resolveStartView()).toEqual({ kind: 'builtin', view: 'inbox', removed: false })
    expect(await getMeta('startView', null)).toBe('last')
  })

  it('falls back to the Inbox without a notice when the list was deleted, archived or lost', async () => {
    await setStartView('last')
    const deleted = await createProject({ name: 'Old trip' })
    await rememberList({ view: 'project', id: deleted })
    await remove('project', deleted)
    expect(await resolveStartView()).toEqual({ kind: 'builtin', view: 'inbox', removed: false })

    const archived = await createProject({ name: 'Done trip' })
    await rememberList({ view: 'project', id: archived })
    await remove('project', archived, 'archived', true)
    expect(await lastList()).toBeNull()

    // A shared project the user left is purged from the device: no row at all.
    await rememberList({ view: 'project', id: 'gone-share' })
    expect(await lastList()).toBeNull()

    const lid = await createLabel({ name: 'errand' })
    await rememberList({ view: 'label', id: lid })
    await remove('label', lid)
    expect(await lastList()).toBeNull()

    const vid = await createView({ name: 'Fridge', query: 'today' })
    await rememberList({ view: 'view', id: vid })
    await remove('view', vid)
    expect(await lastList()).toBeNull()
    // The choice stays Last used, so the next list counts again.
    expect(await getMeta('startView', null)).toBe('last')
  })

  it('ignores a stored value it cannot read', async () => {
    await setStartView('last')
    await db.meta.put({ key: LAST_LIST_KEY, value: { '': { view: 'settings' } } })
    expect(await lastList()).toBeNull()
    await db.meta.put({ key: LAST_LIST_KEY, value: 'nonsense' })
    expect(await lastList()).toBeNull()
  })

  it('keeps one list for the device, reopened only in the workspace it belongs to', async () => {
    await db.workspaces.bulkPut([ws('home', true), ws('work')])
    await setStartView('last')
    await switchTo('work')
    const sprint = await createProject({ name: 'Sprint' })
    await rememberList({ view: 'project', id: sprint })
    expect(await lastList()).toEqual({ view: 'project', id: sprint })
    // Opened in Home (another device switched this one, or the user did): the Inbox, quietly.
    await switchTo('home')
    expect(await lastList()).toBeNull()
    await switchTo('work')
    expect(await lastList()).toEqual({ view: 'project', id: sprint })
    // Moved to Home on another device: Work no longer reopens it.
    await remove('project', sprint, 'workspace_id', null)
    expect(await lastList()).toBeNull()
    // A list that is not an entity reopens in any workspace.
    await rememberList({ view: 'today' })
    await switchTo('home')
    expect(await lastList()).toEqual({ view: 'today' })
  })
})
