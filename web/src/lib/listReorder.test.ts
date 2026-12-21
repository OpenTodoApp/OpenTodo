// A native list's drag (native-list-reorder) against a real local database: the Inbox and a
// project write positions beside a sibling, Upcoming writes the day order, a label its own
// order, and a drop that names no sibling or a task outside the order writes nothing.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, resetDeviceId } from './ops'
import { createLabel } from './labels'
import { reorderInList } from './listReorder'
import type { Task } from './types'
import { USER_PREFS_ID } from './userPrefs'

let n = 0
const task = (id: string) => db.tasks.get(id) as Promise<Task>
const byId = async () => new Map((await db.tasks.toArray()).map((x) => [x.id, x]))

beforeEach(() => {
  useDatabase(`list-reorder-${Date.now()}-${n++}`)
  resetDeviceId()
})

describe('a native list drag', () => {
  it('places an Inbox task above its new neighbour, and switches to manual order once', async () => {
    const a = await createTask({ title: 'A' })
    const b = await createTask({ title: 'B' })
    const c = await createTask({ title: 'C' })
    let manual = 0
    const map = await byId()
    // C dropped first: nothing above it, A below.
    const r = await reorderInList({ kind: 'positions', task: (x) => map.get(x), manual: () => { manual++ } }, c, undefined, a)
    expect(r?.entry).toBeTruthy()
    expect(manual).toBe(1)
    const [pa, pb, pc] = await Promise.all([task(a), task(b), task(c)])
    expect(pc.position).toBeLessThan(pa.position)
    expect(pa.position).toBeLessThan(pb.position)
  })

  it('keeps a subtask under its parent and takes no drop beside a stranger', async () => {
    const parent = await createTask({ title: 'Parent' })
    const one = await createTask({ title: 'One', parent_id: parent })
    const two = await createTask({ title: 'Two', parent_id: parent })
    const other = await createTask({ title: 'Other' })
    const map = await byId()
    const list = { kind: 'positions' as const, task: (x: string) => map.get(x) }
    // Two above One: its parent's row above it is no sibling, One below is.
    expect(await reorderInList(list, two, parent, one)).toBeTruthy()
    const [p1, p2] = await Promise.all([task(one), task(two)])
    expect((await task(two)).parent_id).toBe(parent)
    expect(p2.position).toBeLessThan(p1.position)
    // A top-level task between two subtasks: neither is a sibling, nothing changes.
    expect(await reorderInList(list, other, one, two)).toBeNull()
    expect((await task(other)).parent_id ?? null).toBeNull()
  })

  it('writes Upcoming\u2019s day order, only among the tasks it places', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-12-22' } })
    const b = await createTask({ title: 'B', due: { date: '2026-12-22' } })
    const order = [await task(a), await task(b)]
    expect(await reorderInList({ kind: 'upcoming', order }, b, undefined, a)).toBeTruthy()
    const prefs = await db.userPrefs.get(USER_PREFS_ID)
    expect(prefs?.today_manual_order?.slice(0, 2)).toEqual([b, a])
    expect(await reorderInList({ kind: 'upcoming', order }, 'gone', a)).toBeNull()
  })

  it('writes a label\u2019s own order', async () => {
    const label = await createLabel({ name: 'Calls' })
    const a = await createTask({ title: 'A', labels: [label] })
    const b = await createTask({ title: 'B', labels: [label] })
    const tasks = [await task(a), await task(b)]
    expect(await reorderInList({ kind: 'label', id: label, tasks }, a, b)).toBeTruthy()
    expect((await db.labels.get(label))?.manual_order?.slice(0, 2)).toEqual([b, a])
  })
})
