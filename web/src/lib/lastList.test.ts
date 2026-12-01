// The Last used start view's memory (OpenSpec change start-view-last-used): which pages
// count, the fallback when the list is gone, one list per workspace, never an op.
import { beforeEach, describe, expect, it } from 'vitest'
import { getMeta, useDatabase } from './db'
import { applyOps, createProject, getDeviceId, resetDeviceId } from './ops'
import { createLabel } from './labels'
import { LAST_LIST_KEY, holdLastList, lastList, listOf, rememberList } from './lastList'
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
    // A dated page reopens on today; the Loop's guided move reopens its home.
    expect(listOf({ view: 'week', date: '2026-01-05' } as never)).toEqual({ view: 'week' })
    expect(listOf({ view: 'loop', move: 'clarify' } as never)).toEqual({ view: 'loop' })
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

  it('holds the root shown at launch until the last list was read', async () => {
    const pid = await createProject({ name: 'Groceries' })
    await rememberList({ view: 'project', id: pid })
    let release = () => {}
    holdLastList(new Promise<void>((resolve) => { release = resolve }))
    let done = false
    const written = rememberList({ view: 'inbox' }).then(() => { done = true })
    // Reads are not held: while the launch is open, the project is still the last list and nothing was written.
    for (let i = 0; i < 5; i++) expect(await lastList()).toEqual({ view: 'project', id: pid })
    expect(done).toBe(false)
    release()
    await written
    expect(await lastList()).toEqual({ view: 'inbox' })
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

  it('keeps one last list per workspace', async () => {
    await db.workspaces.bulkPut([ws('home', true), ws('work')])
    await setStartView('last')
    const groceries = await createProject({ name: 'Groceries' })
    await rememberList({ view: 'project', id: groceries })
    await switchTo('work')
    expect(await lastList()).toBeNull()
    const sprint = await createProject({ name: 'Sprint' })
    await rememberList({ view: 'project', id: sprint })
    expect(await lastList()).toEqual({ view: 'project', id: sprint })
    await switchTo('home')
    expect(await lastList()).toEqual({ view: 'project', id: groceries })
  })

  it('files a list under its own workspace, and drops one that moved to another', async () => {
    await db.workspaces.bulkPut([ws('home', true), ws('work')])
    await setStartView('last')
    await switchTo('work')
    const sprint = await createProject({ name: 'Sprint' })
    await switchTo('home')
    // Opening another workspace's project switches the device after the page shows.
    await rememberList({ view: 'project', id: sprint })
    expect(await lastList()).toBeNull()
    await switchTo('work')
    expect(await lastList()).toEqual({ view: 'project', id: sprint })
    // Moved to Home on another device: Work no longer reopens it.
    await remove('project', sprint, 'workspace_id', null)
    expect(await lastList()).toBeNull()
  })
})
