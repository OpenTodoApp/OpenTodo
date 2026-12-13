// Workspace partition and directory cache (OpenSpec change workspaces, tasks 1.6 and 5.2).
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import fixture from '../../../internal/sync/testdata/workspaces_fixture.json'
import { db, useDatabase } from './db'
import { applyOps } from './ops'
import { currentWorkspaceId, Partition, resolveCurrent, storeWorkspaces, switchTo, workspaceIdFor } from './workspaces'
import type { Workspace, WorkspaceEntry } from './types'

describe('the shared partition fixture', () => {
  it('places every entity where the server does', () => {
    const p = new Partition(fixture.default, fixture.workspaces, fixture.projects, fixture.tasks)
    const got: Record<string, string> = {}
    for (const e of fixture.projects) got[`project:${e.id}`] = p.project(e.id)
    for (const e of fixture.tasks) got[`task:${e.id}`] = p.taskRow(e)
    for (const [kind, list] of [['label', fixture.labels], ['view', fixture.views]] as const) for (const e of list) got[`${kind}:${e.id}`] = p.own(e.workspace_id)
    expect(got).toEqual(fixture.expected)
  })
})

const ws = (id: string, extra: Partial<Workspace> = {}): Workspace => ({ id, name: id, icon: '', color: '', default: false, role: 'owner', ownerId: 'me', ...extra })

describe('current workspace', () => {
  it('falls back to the default when the stored one is gone', () => {
    const list = [ws('w-p', { default: true }), ws('w-work')]
    expect(resolveCurrent('w-work', list)).toBe('w-work')
    expect(resolveCurrent('w-gone', list)).toBe('w-p')
    expect(resolveCurrent('', [])).toBe('')
  })

  it('writes null for the default workspace and the id otherwise', () => {
    const list = [ws('w-p', { default: true }), ws('w-work')]
    expect(workspaceIdFor('w-p', list)).toBeNull()
    expect(workspaceIdFor('', list)).toBeNull()
    expect(workspaceIdFor('w-work', list)).toBe('w-work')
  })
})

describe('directory cache', () => {
  afterEach(async () => {
    await db.delete()
  })

  it('replaces the cache with every response and reports the workspaces that left', async () => {
    useDatabase(`ws-${Math.random()}`)
    const entry = (id: string, isDefault = false): WorkspaceEntry => ({
      ...ws(id, { default: isDefault }), members: [{ userId: 'me', name: 'Me', role: 'owner' }, { userId: 'bob', name: 'Bob', role: 'member' }],
      groups: [{ id: `${id}-g`, name: 'Adults', members: ['bob'] }],
    })
    expect(await storeWorkspaces([entry('w-p', true), entry('w-fam')])).toEqual([])
    expect(await db.workspaces.count()).toBe(2)
    expect(await db.workspaceMembers.where('workspaceId').equals('w-fam').count()).toBe(2)
    expect((await db.groups.get('w-fam-g'))?.members).toEqual(['bob'])
    await switchTo('w-fam')
    expect(await currentWorkspaceId()).toBe('w-fam')
    expect(await storeWorkspaces([entry('w-p', true)])).toEqual(['w-fam'])
    expect(await db.workspaceMembers.where('workspaceId').equals('w-fam').count()).toBe(0)
    expect(await currentWorkspaceId()).toBe('w-p')
  })

  it('writes nothing when every exchange brings the same directory (list-rendering-at-scale)', async () => {
    useDatabase(`ws-${Math.random()}`)
    const entry = (id: string, isDefault = false): WorkspaceEntry => ({
      ...ws(id, { default: isDefault }), members: [{ userId: 'me', name: 'Me', role: 'owner' }],
      groups: [{ id: `${id}-g`, name: 'Adults', members: ['me'] }],
    })
    await storeWorkspaces([entry('w-p', true), entry('w-fam')])
    let writes = 0
    const count = () => { writes++ }
    Dexie.on('storagemutated', count)
    try {
      expect(await storeWorkspaces([entry('w-fam'), entry('w-p', true)])).toEqual([])
      expect(writes).toBe(0)
      await storeWorkspaces([entry('w-p', true), { ...entry('w-fam'), name: 'Family' }])
      expect(writes).toBeGreaterThan(0)
      expect((await db.workspaces.get('w-fam'))?.name).toBe('Family')
    } finally {
      Dexie.on('storagemutated').unsubscribe(count)
    }
  })

  it('upgrades a v23 database without touching its rows', async () => {
    const name = `ws-upgrade-${Math.random()}`
    const old = new Dexie(name)
    old.version(23).stores({ projects: 'id, position', tasks: 'id, project_id', labels: 'id, position', views: 'id, position', rules: 'id, position' })
    await old.open()
    await old.table('projects').put({ id: 'p1', name: 'Home', position: 1 })
    await old.table('tasks').put({ id: 't1', title: 'Milk', project_id: null })
    old.close()
    const d = useDatabase(name)
    await d.open()
    expect(d.verno).toBeGreaterThanOrEqual(24)
    expect(await d.projects.get('p1')).toMatchObject({ name: 'Home' })
    expect(await d.tasks.where('workspace_id').equals('x').count()).toBe(0)
    expect(await d.workspaces.count()).toBe(0)
    await d.delete()
  })
})

describe('random histories converge (task 1.7)', () => {
  it('workspace_id on the four entities converges whatever the order', async () => {
    let state = 7
    const rand = (n: number) => {
      state = (state * 1103515245 + 12345) % 2 ** 31
      return state % n
    }
    const kinds = ['project', 'label', 'view', 'task'] as const
    const values = [null, 'w-work', 'w-family']
    for (let round = 0; round < 5; round++) {
      const ops = Array.from({ length: 40 }, (_, i) => ({
        id: `r${round}-${i}`, entity: kinds[rand(4)], entityId: `e${rand(3)}`, field: 'workspace_id',
        // A device never writes two values at one timestamp, so (ts, device) is unique.
        value: values[rand(3)], ts: 1000 + rand(20) * 100 + i, device: `d${rand(3)}`,
      }))
      const results: string[] = []
      for (const order of [ops, [...ops].reverse(), [...ops].sort(() => rand(3) - 1)]) {
        const d = useDatabase(`ws-conv-${round}-${results.length}-${Math.random()}`)
        for (const op of order) await applyOps([op as never])
        const rows = await Promise.all([d.projects.toArray(), d.labels.toArray(), d.views.toArray(), d.tasks.toArray()])
        results.push(JSON.stringify(rows.map((list) => list.map((r) => [r.id, r.workspace_id ?? null]).sort())))
        await d.delete()
      }
      expect(new Set(results).size).toBe(1)
    }
  })
})

describe('the partition on this device (task 5.1, 5.6, 5.7)', () => {
  afterEach(async () => {
    await db.delete()
  })

  async function twoWorkspaces() {
    useDatabase(`ws-part-${Math.random()}`)
    await storeWorkspaces([
      { ...ws('w-p', { default: true, name: 'Personal' }), members: [], groups: [] },
      { ...ws('w-work', { name: 'Work' }), members: [], groups: [] },
    ])
  }

  it('new entities carry the current workspace; lists never leak across', async () => {
    await twoWorkspaces()
    const { createProject, createTask } = await import('./ops')
    const { createLabel } = await import('./labels')
    const home = await createProject({ name: 'Home' })
    const inboxHome = await createTask({ title: 'Milk' })
    await createLabel({ name: 'errand' })
    await switchTo('w-work')
    const site = await createProject({ name: 'Site' })
    const call = await createTask({ title: 'Call' })
    // The same label name may exist in another workspace.
    await createLabel({ name: 'errand' })
    expect((await db.projects.get(home))?.workspace_id ?? null).toBeNull()
    expect((await db.projects.get(site))?.workspace_id).toBe('w-work')
    expect((await db.tasks.get(call))?.workspace_id).toBe('w-work')
    const { readWorkspaceState, projectsIn, tasksIn, ownIn } = await import('./workspaces')
    const state = await readWorkspaceState()
    const projects = await db.projects.toArray()
    expect(projectsIn(state, projects).map((p) => p.id)).toEqual([site])
    expect(tasksIn(state, projects, await db.tasks.toArray()).map((t) => t.id)).toEqual([call])
    expect(ownIn(state, await db.labels.toArray())).toHaveLength(1)
    await switchTo('w-p')
    const back = await readWorkspaceState()
    expect(tasksIn(back, projects, await db.tasks.toArray()).map((t) => t.id)).toEqual([inboxHome])
  })

  it('a task moved from a project to the Inbox stays in its workspace (#508)', async () => {
    await twoWorkspaces()
    const { createProject, createTask, updateTask } = await import('./ops')
    const { moveManyUndoable } = await import('./undoActions')
    const { undoBatch } = await import('./undo')
    const { readWorkspaceState, tasksIn } = await import('./workspaces')
    await switchTo('w-work')
    const unsorted = await createProject({ name: 'Unsorted' })
    const dragged = await createTask({ title: 'Dragged', project_id: unsorted })
    const sub = await createTask({ title: 'Its step', project_id: unsorted, parent_id: dragged })
    const edited = await createTask({ title: 'Edited', project_id: unsorted })
    expect((await db.tasks.get(dragged))?.workspace_id ?? null).toBeNull()
    // Dropped on the Inbox, and moved with the task panel's project picker.
    const r = await moveManyUndoable([dragged], null, 'Inbox')
    await updateTask(edited, { project_id: null })
    const inbox = async () => {
      const state = await readWorkspaceState()
      return tasksIn(state, await db.projects.toArray(), await db.tasks.toArray()).filter((x) => !x.project_id && !x.deleted_at).map((x) => x.id).sort()
    }
    expect(await inbox()).toEqual([dragged, edited, sub].sort())
    expect((await db.tasks.get(dragged))?.workspace_id).toBe('w-work')
    // Undo puts it back in the project and takes the workspace back too.
    await undoBatch(r.entry!.id)
    expect(await db.tasks.get(dragged)).toMatchObject({ project_id: unsorted })
    expect((await db.tasks.get(dragged))?.workspace_id ?? null).toBeNull()
    // In the default workspace nothing extra is written.
    await switchTo('w-p')
    const home = await createProject({ name: 'Home' })
    const milk = await createTask({ title: 'Milk', project_id: home })
    await moveManyUndoable([milk], null, 'Inbox')
    const ops = await db.outbox.filter((o) => o.entityId === milk && o.field === 'workspace_id').count()
    expect(ops).toBe(0)
    expect(await inbox()).toContain(milk)
  })

  it('a sub-project dragged or moved to the top level stays in its workspace (issue 544)', async () => {
    await twoWorkspaces()
    const { createProject, moveProject } = await import('./ops')
    const { moveProjectTo } = await import('./move')
    const { projectsIn, readWorkspaceState } = await import('./workspaces')
    await switchTo('w-work')
    const clients = await createProject({ name: 'Clients' })
    const acme = await createProject({ name: 'Acme', parent_id: clients })
    const beta = await createProject({ name: 'Beta', parent_id: clients })
    expect((await db.projects.get(acme))?.workspace_id ?? null).toBeNull()
    const work = async () => projectsIn(await readWorkspaceState(), await db.projects.toArray()).map((x) => x.id).sort()
    // Dropped after Clients in the sidebar, and moved with the project's Move menu.
    expect(await moveProjectTo(acme, { parent_id: null, at: { after: clients } })).toBe(true)
    await moveProject(beta, null)
    expect(await work()).toEqual([acme, beta, clients].sort())
    expect(await db.projects.get(acme)).toMatchObject({ parent_id: null, workspace_id: 'w-work' })
    expect(await db.projects.get(beta)).toMatchObject({ parent_id: null, workspace_id: 'w-work' })
    // In the default workspace nothing extra is written.
    await switchTo('w-p')
    const home = await createProject({ name: 'Home' })
    const shed = await createProject({ name: 'Shed', parent_id: home })
    await moveProjectTo(shed, { parent_id: null, at: { after: home } })
    expect(await db.outbox.filter((o) => o.entityId === shed && o.field === 'workspace_id').count()).toBe(0)
    expect(await db.projects.get(shed)).toMatchObject({ parent_id: null })
  })

  it('moving a project re-matches its labels by name in one batch', async () => {
    await twoWorkspaces()
    const { createProject, createTask } = await import('./ops')
    const { createLabel } = await import('./labels')
    const garden = await createProject({ name: 'Garden' })
    const errand = await createLabel({ name: 'errand' })
    const task = await createTask({ title: 'Seeds', project_id: garden, labels: [errand] })
    const { moveProjectToWorkspaceUndoable } = await import('./undoActions')
    const r = await moveProjectToWorkspaceUndoable(garden, 'w-work', 'Work')
    expect(r.entry).not.toBeNull()
    expect((await db.projects.get(garden))?.workspace_id).toBe('w-work')
    const moved = (await db.tasks.get(task))!.labels[0]
    expect(moved).not.toBe(errand)
    expect((await db.labels.get(moved))?.workspace_id).toBe('w-work')
    expect((await db.labels.get(moved))?.name).toBe('errand')
    // Undo puts it back, not in the Trash (#1660: the move was recorded as a creation).
    const { undoBatch } = await import('./undo')
    await undoBatch(r.entry!.id)
    expect(await db.projects.get(garden)).toMatchObject({ deleted_at: null })
    expect((await db.projects.get(garden))?.workspace_id ?? null).toBeNull()
    expect((await db.tasks.get(task))!.labels).toEqual([errand])
  })

  // #1662: the task's project picker lists every workspace's projects, grouped by
  // workspace with the current one first; a project of another workspace moves the task
  // there, and another workspace's "No project" moves it to that workspace's Inbox.
  it('the project picker offers every workspace, and a pick moves the task across workspaces', async () => {
    await twoWorkspaces()
    const { createProject, createTask } = await import('./ops')
    const home = await createProject({ name: 'Home' })
    await switchTo('w-work')
    const launch = await createProject({ name: 'Launch' })
    await switchTo('w-p')
    const { projectsByWorkspace, inboxKeyOf } = await import('../app/task-detail/projectsByWorkspace')
    const state = await import('./workspaces').then((m) => m.readWorkspaceState())
    const items = projectsByWorkspace(state, await db.projects.toArray(), {})
    expect(items.map((i) => [i.group, i.label])).toEqual([['Personal', 'No project'], ['Personal', 'Home'], ['Work', 'No project'], ['Work', 'Launch']])
    expect(items.find((i) => i.group === 'Work' && i.value === null)?.key).toBe(inboxKeyOf('w-work'))
    const where = async (id: string) => {
      const [st, projects, tasks] = await Promise.all([import('./workspaces').then((m) => m.readWorkspaceState()), db.projects.toArray(), db.tasks.toArray()])
      return new Partition(st.defaultId, st.list.map((w) => w.id), projects, tasks).taskRow(tasks.find((x) => x.id === id)!)
    }
    const { moveUndoable } = await import('./undoActions')
    const { undoBatch } = await import('./undo')
    // A task in a project of Personal, moved to Work's project.
    const a = await createTask({ title: 'Brief', project_id: home })
    await moveUndoable(a, launch, 'Launch')
    expect(await where(a)).toBe('w-work')
    // An Inbox task of Personal, moved to Work's Inbox, and back with Undo.
    const b = await createTask({ title: 'Call' })
    expect(await where(b)).toBe('w-p')
    const r = await moveUndoable(b, null, 'Work', Date.now(), 'w-work')
    expect(r.entry).not.toBeNull()
    expect(await db.tasks.get(b)).toMatchObject({ project_id: null, workspace_id: 'w-work' })
    expect(await where(b)).toBe('w-work')
    await undoBatch(r.entry!.id)
    expect(await where(b)).toBe('w-p')
    // The same workspace's Inbox writes nothing.
    expect((await moveUndoable(b, null, 'Personal', Date.now(), 'w-p')).entry).toBeNull()
  })

  it('Move to project on ticked tasks moves them to another workspace\'s Inbox, keeping their dates (#2620)', async () => {
    await twoWorkspaces()
    const { createProject, createTask } = await import('./ops')
    const home = await createProject({ name: 'Home' })
    const inInbox = await createTask({ title: 'Call', due: { date: '2026-12-20' } })
    const inProject = await createTask({ title: 'Brief', project_id: home })
    const sub = await createTask({ title: 'Draft', parent_id: inInbox })
    const where = async (id: string) => {
      const [st, projects, tasks] = await Promise.all([import('./workspaces').then((m) => m.readWorkspaceState()), db.projects.toArray(), db.tasks.toArray()])
      return new Partition(st.defaultId, st.list.map((w) => w.id), projects, tasks).taskRow(tasks.find((x) => x.id === id)!)
    }
    const { moveManyUndoable } = await import('./undoActions')
    const { undoBatch } = await import('./undo')
    const r = await moveManyUndoable([inInbox, inProject], null, 'Work', Date.now(), undefined, 'w-work')
    expect(r.label).toBe('Moved to Work')
    expect(await db.tasks.get(inInbox)).toMatchObject({ project_id: null, workspace_id: 'w-work', due: { date: '2026-12-20' } })
    expect(await db.tasks.get(inProject)).toMatchObject({ project_id: null, workspace_id: 'w-work' })
    expect(await where(sub)).toBe('w-work')
    await undoBatch(r.entry!.id)
    expect(await where(inInbox)).toBe('w-p')
    expect(await db.tasks.get(inProject)).toMatchObject({ project_id: home })
    // Already there: nothing is written.
    expect((await moveManyUndoable([inInbox], null, 'Personal', Date.now(), undefined, 'w-p')).entry).toBeNull()
  })

  // #1660: a sub-project follows its root's workspace, so its own workspace_id alone
  // left it where it was while the menu said it had moved.
  it('moving a sub-project takes it out of its parent, with its own sub-projects and tasks', async () => {
    await twoWorkspaces()
    const { createProject, createTask } = await import('./ops')
    const clients = await createProject({ name: 'Clients' })
    const acme = await createProject({ name: 'Acme', parent_id: clients })
    const launch = await createProject({ name: 'Launch', parent_id: acme })
    const task = await createTask({ title: 'Brief', project_id: launch })
    const { moveProjectToWorkspaceUndoable } = await import('./undoActions')
    const r = await moveProjectToWorkspaceUndoable(acme, 'w-work', 'Work')
    const where = async () => {
      const [state, projects, tasks] = await Promise.all([import('./workspaces').then((m) => m.readWorkspaceState()), db.projects.toArray(), db.tasks.toArray()])
      const part = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
      const of = (id: string) => part.project(id)
      return { clients: of(clients), acme: of(acme), launch: of(launch), task: part.taskRow(tasks.find((x) => x.id === task)!) }
    }
    expect(await where()).toEqual({ clients: 'w-p', acme: 'w-work', launch: 'w-work', task: 'w-work' })
    expect(await db.projects.get(acme)).toMatchObject({ parent_id: null, workspace_id: 'w-work' })
    expect((await db.projects.get(launch))?.parent_id).toBe(acme)
    const { undoBatch } = await import('./undo')
    await undoBatch(r.entry!.id)
    expect(await db.projects.get(acme)).toMatchObject({ parent_id: clients })
    expect((await where()).acme).toBe('w-p')
  })
})

// workspace-feature-switches review: a change to `features` alone is stored (the
// comparison once dropped nested keys, so `features` always read as {}).
describe('storeWorkspaces and features', () => {
  it('stores a features-only change', async () => {
    useDatabase(`ws-${Math.random()}`)
    const ws = (features: Record<string, boolean>): WorkspaceEntry => ({ id: 'w1', name: 'Family', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', members: [], groups: [], features })
    await storeWorkspaces([ws({ habits: false })])
    expect((await db.workspaces.get('w1'))?.features).toEqual({ habits: false })
    await storeWorkspaces([ws({ habits: false, focus: false })])
    expect((await db.workspaces.get('w1'))?.features).toEqual({ habits: false, focus: false })
    await storeWorkspaces([ws({})])
    expect((await db.workspaces.get('w1'))?.features).toEqual({})
  })
})
