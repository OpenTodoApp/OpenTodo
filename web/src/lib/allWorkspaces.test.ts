// All workspaces on the device (OpenSpec change all-workspaces, tasks 1.2, 2.1, 2.4, 2.5):
// the reserved `*` choice, the counted workspaces and their synced hide-list, the
// combined lists, and writes that never move a task to another workspace.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { calendarTasks, onForTasks, setShownInAll, workspaceOfTasks } from './allWorkspaces'
import { applyOps, completeTask, createProject, createTask, resetDeviceId, updateTask } from './ops'
import type { Project, Task, Workspace } from './types'
import { USER_PREFS_ID } from './userPrefs'
import { ALL_WORKSPACES, allHiddenValue, countedWorkspaces, readAllHidden, readWorkspaceState, resolveAll, switchTo, tasksIn, type WorkspaceState } from './workspaces'

const ws = (id: string, extra: Partial<Workspace> = {}): Workspace => ({ id, name: id, icon: '', color: '', default: false, role: 'owner', ownerId: 'me', ...extra })
const LIST = [ws('w-p', { default: true, name: 'Personal' }), ws('w-family', { name: 'Family' }), ws('w-work', { name: 'Work' })]

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

describe('the hide-list (D3)', () => {
  it('reads a JSON array of ids; anything else reads as nothing left out', () => {
    expect(readAllHidden({ all_workspaces_hidden: '["w-work"]' })).toEqual(['w-work'])
    expect(readAllHidden({ all_workspaces_hidden: 'work' })).toEqual([])
    expect(readAllHidden({ all_workspaces_hidden: '{"w-work":true}' })).toEqual([])
    expect(readAllHidden({ all_workspaces_hidden: '["w-work",3]' })).toEqual(['w-work'])
    expect(readAllHidden(null)).toEqual([])
  })

  it('keeps ids this device does not know when it writes, sorted, and "" for none', () => {
    expect(allHiddenValue({ all_workspaces_hidden: '["w-unseen"]' }, 'w-family', true)).toBe('["w-family","w-unseen"]')
    expect(allHiddenValue({ all_workspaces_hidden: '["w-family"]' }, 'w-family', false)).toBe('')
    // A malformed value is replaced only by a change of a switch.
    expect(allHiddenValue({ all_workspaces_hidden: 'work' }, 'w-work', true)).toBe('["w-work"]')
  })

  it('counts every workspace not left out, so a new one starts counted', () => {
    expect(countedWorkspaces(LIST, ['w-work'])).toEqual(['w-p', 'w-family'])
    expect(countedWorkspaces([...LIST, ws('w-club')], ['w-work'])).toEqual(['w-p', 'w-family', 'w-club'])
  })

  it('a switch writes one user_prefs op locally', async () => {
    await setShownInAll('w-work', false)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.all_workspaces_hidden).toBe('["w-work"]')
    expect((await db.outbox.toArray()).filter((o) => o.field === 'all_workspaces_hidden')).toHaveLength(1)
    await setShownInAll('w-work', true)
    expect((await db.userPrefs.get(USER_PREFS_ID))?.all_workspaces_hidden).toBe('')
  })
})

describe('the * choice (D1)', () => {
  it('opens All workspaces only with two or more workspaces', () => {
    expect(resolveAll(ALL_WORKSPACES, LIST)).toBe(true)
    expect(resolveAll(ALL_WORKSPACES, [ws('w-p', { default: true })])).toBe(false)
    expect(resolveAll('w-p', LIST)).toBe(false)
  })

  it('reads as the default workspace for writes, with the counted set', async () => {
    await db.workspaces.bulkPut(LIST)
    await switchTo(ALL_WORKSPACES)
    await applyOps([{ id: 'o1', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'all_workspaces_hidden', value: '["w-work"]', ts: Date.now(), device: 'laptop' }] as never)
    const state = await readWorkspaceState()
    expect(state).toMatchObject({ all: true, current: 'w-p', defaultId: 'w-p' })
    expect(state.shown).toEqual(['w-p', 'w-family'])
  })

  it('one workspace opens the default one', async () => {
    await db.workspaces.bulkPut([ws('w-p', { default: true })])
    await switchTo(ALL_WORKSPACES)
    const state = await readWorkspaceState()
    expect(state.all).toBeUndefined()
    expect(state.current).toBe('w-p')
  })
})

describe('the combined lists (D2)', () => {
  const state: WorkspaceState = { current: 'w-p', defaultId: 'w-p', list: LIST, all: true, shown: ['w-p', 'w-family'] }
  const projects = [{ id: 'house', workspace_id: 'w-family' }, { id: 'site', workspace_id: 'w-work' }] as Project[]

  it('holds the tasks of the counted workspaces only', () => {
    const tasks = [
      { id: 'a', project_id: null }, { id: 'b', project_id: 'house' }, { id: 'c', project_id: 'site' },
      { id: 'd', workspace_id: 'w-family' }, { id: 'e', parent_id: 'c' },
    ] as unknown as Task[]
    expect(tasksIn(state, projects, tasks).map((x) => x.id)).toEqual(['a', 'b', 'd'])
    expect(tasksIn({ ...state, shown: [] }, projects, tasks)).toEqual([])
  })

  it('partitions 10,000 tasks quickly', () => {
    const tasks = Array.from({ length: 10_000 }, (_, i) => ({ id: `t${i}`, project_id: i % 3 === 0 ? 'house' : i % 3 === 1 ? 'site' : null })) as Task[]
    const start = performance.now()
    const out = tasksIn(state, projects, tasks)
    expect(out).toHaveLength(Math.round((10_000 * 2) / 3))
    expect(performance.now() - start).toBeLessThan(200)
  })

  it('the Calendar leaves out the tasks of a counted workspace with Calendar off (D5)', () => {
    const list = [LIST[0], ws('w-family', { name: 'Family', features: { calendar: false } }), LIST[2]]
    const s: WorkspaceState = { ...state, list }
    const tasks = [{ id: 'a', project_id: null }, { id: 'b', project_id: 'house' }] as Task[]
    const of = workspaceOfTasks(s, projects, tasks)
    expect(calendarTasks(s, tasks, of).map((x) => x.id)).toEqual(['a'])
    // Outside All workspaces nothing changes.
    expect(calendarTasks({ ...s, all: false }, tasks, null)).toBe(tasks)
  })

  it('a task follows its own workspace\'s switches (D5)', () => {
    const list = [LIST[0], ws('w-family', { name: 'Family', features: { 'time-tracking': false } }), LIST[2]]
    const s: WorkspaceState = { ...state, list }
    const family = { id: 'b', project_id: 'house' } as Task, mine = { id: 'a', project_id: null } as Task
    const of = workspaceOfTasks(s, projects, [family, mine])
    expect(onForTasks(of, [family], 'time-tracking', true)).toBe(false)
    expect(onForTasks(of, [mine], 'time-tracking', true)).toBe(true)
    expect(onForTasks(null, [family], 'time-tracking', true)).toBe(true)
  })
})

describe('writes in All workspaces (D4)', () => {
  it('quick add files into the default workspace, and edits never write workspace_id', async () => {
    await db.workspaces.bulkPut(LIST)
    await switchTo('w-family')
    const house = await createProject({ name: 'House' })
    const chore = await createTask({ title: 'Water the plants' })
    await switchTo(ALL_WORKSPACES)
    await db.outbox.clear()
    const added = await createTask({ title: 'Call the plumber', due: { date: '2026-12-05' } })
    expect((await db.tasks.get(added))?.workspace_id ?? null).toBeNull()
    await updateTask(chore, { due: { date: '2026-12-10', time: '10:00' } })
    await completeTask(chore)
    const fields = (await db.outbox.toArray()).filter((o) => o.entityId === chore).map((o) => o.field)
    expect(fields).toContain('due')
    expect(fields).not.toContain('workspace_id')
    const state = await readWorkspaceState()
    const all = await db.tasks.toArray()
    expect(tasksIn(state, await db.projects.toArray(), all).map((x) => x.id).sort()).toEqual([added, chore].sort())
    expect((await db.tasks.get(chore))?.workspace_id).toBe('w-family')
    expect(house).toBeTruthy()
  })
})
