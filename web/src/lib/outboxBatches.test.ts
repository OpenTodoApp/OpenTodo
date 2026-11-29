import { describe, expect, it } from 'vitest'
import type { OutboxOp } from './db'
import { BATCH, MAX_BYTES, MAX_OPS, planBatches } from './outboxBatches'

let local = 0
const op = (entity: string, entityId: string, field: string, value: unknown = 'x'): OutboxOp =>
  ({ id: `o${++local}`, local, entity, entityId, field, value, ts: local, device: 'me' }) as OutboxOp
const shape = (batches: OutboxOp[][]) => batches.map((b) => b.map((o) => `${o.entityId}.${o.field}`))
const inOrder = (b: OutboxOp[]) => b.every((o, i) => i === 0 || (b[i - 1].local ?? 0) < (o.local ?? 0))

describe('planBatches (sync-batch-groups)', () => {
  it('closes a batch at BATCH ops, never inside an entity', () => {
    const ops = [
      ...Array.from({ length: BATCH - 1 }, (_, i) => op('task', `t${i}`, 'title')),
      op('section', 's1', 'name'), op('section', 's1', 'project_id', 'p'), op('section', 's1', 'position', 1),
      op('task', 'last', 'title'),
    ]
    const batches = planBatches(ops)
    expect(batches.map((b) => b.length)).toEqual([BATCH + 2, 1])
    expect(batches.flat()).toEqual(ops)
  })

  it('pulls an entity’s later ops into the request of its first op', () => {
    const ops = [op('section', 's1', 'name'), op('task', 't1', 'title'), op('section', 's1', 'project_id', 'p')]
    expect(shape(planBatches(ops))).toEqual([['s1.name', 't1.title', 's1.project_id']])
  })

  it('never exceeds the server limit', () => {
    const big = Array.from({ length: 3 }, (_, g) => Array.from({ length: 400 }, (_, i) => op('task', `g${g}`, `f${i}`))).flat()
    expect(planBatches(big).map((b) => b.length)).toEqual([800, 400])
  })

  it('closes a batch by size too', () => {
    const doc = 'd'.repeat(MAX_BYTES / 2)
    const ops = [op('note', 'n1', 'notes_doc', doc), op('note', 'n2', 'notes_doc', doc), op('note', 'n3', 'title')]
    expect(shape(planBatches(ops))).toEqual([['n1.notes_doc'], ['n2.notes_doc', 'n3.title']])
  })

  it('counts UTF-8 bytes and room for encryption, so CJK text stays under the server’s body limit', () => {
    const text = '日本語のメモ'.repeat(3334) // 20,004 characters, three bytes each
    const ops = Array.from({ length: 204 }, (_, i) => op('note', `n${i}`, 'description', text))
    const batches = planBatches(ops)
    const wire = (b: OutboxOp[]) => new TextEncoder().encode(JSON.stringify(b)).length * (4 / 3) + 100 * b.length
    expect(batches.length).toBeGreaterThan(1)
    for (const b of batches) expect(wire(b)).toBeLessThan(MAX_BYTES)
    expect(batches.flat()).toHaveLength(204)
  })

  it('splits an entity over MAX_BYTES within the size budget, its plain fields first', () => {
    const value = 'v'.repeat(60_000)
    const ops = [...Array.from({ length: 40 }, (_, i) => op('task', 't1', `fields.f${i}`, value)), op('task', 't1', 'series_id', 'root')]
    const batches = planBatches(ops)
    expect(batches.length).toBeGreaterThan(1)
    expect(batches[0].map((o) => o.field)).toContain('series_id')
    for (const b of batches) expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeLessThan(MAX_BYTES)
    expect(batches.every(inOrder)).toBe(true)
  })

  it('sends a parent the server looks up no later than its child', () => {
    // A re-seed queues attachments before notes (ENTITIES order).
    const ops = [
      ...Array.from({ length: BATCH }, (_, i) => op('task', `t${i}`, 'title')),
      op('attachment', 'a1', 'note_id', 'n1'), op('attachment', 'a1', 'author_id', 'me'),
      ...Array.from({ length: BATCH }, (_, i) => op('task', `u${i}`, 'title')),
      op('note', 'n1', 'title'),
    ]
    const batches = planBatches(ops)
    const at = (id: string) => batches.findIndex((b) => b.some((o) => o.entityId === id))
    expect(at('n1')).toBe(at('a1'))
    expect(batches.every(inOrder)).toBe(true)
  })

  it('splits an entity over MAX_OPS with its plain fields in the first request', () => {
    const ops = [
      op('task', 't0', 'title'),
      op('task', 'r1', 'occurrence_date', '2026-12-01'),
      ...Array.from({ length: 1100 }, (_, i) => op('task', 'r1', `fields.f${i}`, i)),
      op('task', 'r1', 'project_id', 'p'),
      op('task', 'r1', 'series_id', 'root'),
    ]
    const batches = planBatches(ops)
    expect(batches.map((b) => b.length)).toEqual([1, MAX_OPS, 103])
    expect(batches[1].filter((o) => !o.field.startsWith('fields.')).map((o) => o.field)).toEqual(['occurrence_date', 'project_id', 'series_id'])
    expect(batches.every(inOrder)).toBe(true)
  })
})
