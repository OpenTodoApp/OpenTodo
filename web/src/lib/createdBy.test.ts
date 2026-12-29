// Who created a task (OpenSpec change task-created-by, task 3.1): created_by rides
// in the creating batch, never changes after, and a record names its series' creator.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { toVersions } from './historyVersions'
import { occurrenceId } from './ids'
import { completeTask, createTask, getDeviceId, mutateMany, resetDeviceId, withCreatedBy } from './ops'
import type { ChangeSet, Op } from './types'

let n = 0
beforeEach(async () => {
  useDatabase(`created-by-${Date.now()}-${n++}`)
  resetDeviceId()
  await getDeviceId()
  await db.meta.put({ key: 'userId', value: 'u-ana' })
})

async function ops(field: string, entityId?: string): Promise<Op[]> {
  return (await db.outbox.toArray()).filter((o) => o.field === field && (!entityId || o.entityId === entityId)) as Op[]
}

describe('withCreatedBy', () => {
  it('adds the actor to a new task, nothing to an edit, another entity or an explicit value', async () => {
    const existing = await createTask({ title: 'Old' })
    const out = await withCreatedBy([
      { entity: 'task', entityId: 'new', patch: { title: 'x', created_at: 1 } },
      { entity: 'task', entityId: existing, patch: { created_at: 2 } },
      { entity: 'task', entityId: 'copy', patch: { created_at: 1, created_by: 'u-ben' } },
      { entity: 'task', entityId: 'legacy-copy', patch: { created_at: 1, created_by: null } },
      { entity: 'task', entityId: 'title-only', patch: { title: 'x' } },
      { entity: 'project', entityId: 'p', patch: { name: 'x', created_at: 1 } },
    ], 'u-ana')
    expect(out.map((c) => c.patch.created_by)).toEqual(['u-ana', undefined, 'u-ben', null, undefined, undefined])
    expect((await withCreatedBy([{ entity: 'task', entityId: 'a', patch: { created_at: 1 } }], ''))[0].patch.created_by).toBeNull()
  })
})

describe('creation writes created_by', () => {
  it('in the creating batch, with the same clock as created_at', async () => {
    const id = await createTask({ title: 'Bread' })
    expect((await db.tasks.get(id))!.created_by).toBe('u-ana')
    const [at] = await ops('created_at', id)
    const [by] = await ops('created_by', id)
    expect([by.ts, by.device, by.value]).toEqual([at.ts, at.device, 'u-ana'])
    // Later edits never write it again.
    await mutateMany([{ entity: 'task', entityId: id, patch: { title: 'Rye bread', created_at: 5 } }])
    expect(await ops('created_by', id)).toHaveLength(1)
  })

  it('an occurrence record carries the series creator, not whoever completes it', async () => {
    const id = await createTask({ title: 'Bins out', due: { date: '2026-12-16' } })
    await mutateMany([{ entity: 'task', entityId: id, patch: { recurrence: 'every day' } }])
    await db.meta.put({ key: 'userId', value: 'u-ben' })
    const recordId = await completeTask(id, { today: '2026-12-16', now: Date.UTC(2026, 11, 16, 10) })
    expect(recordId).toBe(occurrenceId(id, '2026-12-16'))
    const record = (await db.tasks.get(recordId!))!
    expect([record.created_by, record.completed_by]).toEqual(['u-ana', 'u-ben'])
  })
})

describe('History versions', () => {
  it('never show created_by as a change', () => {
    const set: ChangeSet = {
      ts: 10, userId: 'u-ana', device: 'd1', opIds: ['o1', 'o2'],
      changes: [{ field: 'title', from: null, to: 'Bread', opId: 'o1' }, { field: 'created_by', from: null, to: 'u-ana', opId: 'o2' }],
    } as unknown as ChangeSet
    const [v] = toVersions([set])
    expect(v.changes.map((c) => c.field)).toEqual(['title'])
  })
})
