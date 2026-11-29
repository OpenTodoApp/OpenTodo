import { describe, expect, it } from 'vitest'
import type { OutboxOp } from './db'
import { BATCH, MAX_OPS, planBatches } from './outboxBatches'

let local = 0
const op = (entity: string, entityId: string, field: string, value: unknown = 'x'): OutboxOp =>
  ({ id: `o${++local}`, local, entity, entityId, field, value, ts: local, device: 'me' }) as OutboxOp
const shape = (batches: OutboxOp[][]) => batches.map((b) => b.map((o) => `${o.entityId}.${o.field}`))

describe('planBatches (sync-batch-groups)', () => {
  it('keeps outbox order and closes a batch at BATCH ops', () => {
    const ops = Array.from({ length: BATCH + 1 }, (_, i) => op('task', `t${i}`, 'title'))
    const batches = planBatches(ops)
    expect(batches.map((b) => b.length)).toEqual([BATCH, 1])
    expect(batches.flat()).toEqual(ops)
  })

  it('pulls an entity’s later ops into the request of its first op', () => {
    const ops = [op('section', 's1', 'name'), op('task', 't1', 'title'), op('section', 's1', 'project_id', 'p')]
    expect(shape(planBatches(ops))).toEqual([['s1.name', 't1.title', 's1.project_id']])
  })

  it('never splits an entity at the batch size and never exceeds the server limit', () => {
    const ops = [...Array.from({ length: BATCH - 1 }, (_, i) => op('task', `t${i}`, 'title')), op('section', 's1', 'name'), op('section', 's1', 'project_id', 'p')]
    const batches = planBatches(ops)
    expect(batches).toHaveLength(1)
    expect(batches[0]).toHaveLength(BATCH + 1)
    const big = Array.from({ length: 3 }, (_, g) => Array.from({ length: 400 }, (_, i) => op('task', `g${g}`, `f${i}`))).flat()
    expect(planBatches(big).map((b) => b.length)).toEqual([800, 400])
  })

  it('sends a project before a child queued ahead of it', () => {
    const ops = [op('task', 't1', 'title'), op('project', 'p', 'name'), op('task', 't1', 'project_id', 'p')]
    expect(shape(planBatches(ops))).toEqual([['t1.title', 'p.name', 't1.project_id']])
    const many = [...Array.from({ length: MAX_OPS }, (_, i) => op('task', 't2', `f${i}`)), op('task', 't2', 'project_id', 'q'), op('project', 'q', 'name')]
    const batches = planBatches(many)
    expect(batches[0].map((o) => o.entityId)).toEqual(['q'])
    expect(batches[1].map((o) => o.field)).toContain('project_id')
  })

  it('splits an entity over MAX_OPS with project_id in its first request', () => {
    const ops = [op('task', 't0', 'title'), ...Array.from({ length: MAX_OPS + 5 }, (_, i) => op('note', 'n1', `appends.a${i}`)), op('note', 'n1', 'project_id', 'p')]
    const batches = planBatches(ops)
    expect(batches.map((b) => b.length)).toEqual([1, MAX_OPS, 6])
    expect(batches[1].some((o) => o.field === 'project_id')).toBe(true)
    expect(batches.every((b) => b.every((o, i) => i === 0 || (b[i - 1].local ?? 0) < (o.local ?? 0)))).toBe(true)
  })
})
