// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createMoment, deleteMoment, updateMoment } from './momentActions'
import { byMonth, inOtherYears, keptMoments, momentsWith } from './moments'
import { resetDeviceId } from './ops'
import type { Moment } from './types'
import { undoBatch } from './undo'

const m = (id: string, date: string | null, more: Partial<Moment> = {}): Moment => ({ id, date, kind: 'together', text: '', place: '', person_ids: [], created_at: 1, deleted_at: null, _clock: {}, ...more })

// OpenSpec change people-diary, D2
describe('the order of the diary', () => {
  it('has the newest day first, then the one written last, without the deleted and those without a day', () => {
    const kept = keptMoments([m('a', '2026-07-18'), m('b', '2026-12-20'), m('c', '2026-12-20', { created_at: 2 }), m('d', null), m('e', '2026-12-25', { deleted_at: 5 })])
    expect(kept.map((x) => x.id)).toEqual(['c', 'b', 'a'])
    expect(byMonth(kept).map((g) => [g.month, g.moments.length])).toEqual([['2026-12', 2], ['2026-07', 1]])
  })

  it('finds this day in other years, and 29 February on the 28th of a year without one', () => {
    const kept = keptMoments([m('now', '2026-12-28'), m('one', '2025-12-28'), m('two', '2024-12-28'), m('near', '2025-12-27'), m('leap', '2024-02-29')])
    expect(inOtherYears(kept, '2026-12-28').map((x) => x.id)).toEqual(['one', 'two'])
    expect(inOtherYears(kept, '2027-02-28').map((x) => x.id)).toEqual(['leap'])
    expect(inOtherYears(kept, '2028-02-28')).toEqual([])
    expect(inOtherYears(kept, '2028-02-29').map((x) => x.id)).toEqual(['leap'])
  })

  it('knows who was there', () => {
    expect(momentsWith(keptMoments([m('a', '2026-07-18', { person_ids: ['x', 'y'] }), m('b', '2026-07-18')]), 'y').map((x) => x.id)).toEqual(['a'])
  })
})

let n = 0
describe('writing in the diary', () => {
  beforeEach(() => { useDatabase(`moments-${Date.now()}-${n++}`); resetDeviceId() })
  const input = { date: '2026-12-20', kind: 'call' as const, text: ' Tomatoes ', place: '', person_ids: ['p'] }

  it('keeps, changes and deletes a moment, each one step to undo', async () => {
    const made = await createMoment(input)
    const [row] = await db.moments.toArray()
    expect(row).toMatchObject({ date: '2026-12-20', kind: 'call', text: 'Tomatoes', person_ids: ['p'] })
    expect((await updateMoment(row, input)).entry).toBeNull()
    const edit = await updateMoment(row, { ...input, place: 'Bologna' })
    expect((await db.moments.get(row.id))?.place).toBe('Bologna')
    await undoBatch(edit.entry!.id)
    expect((await db.moments.get(row.id))?.place).toBe('')
    const gone = await deleteMoment(row)
    expect(keptMoments(await db.moments.toArray())).toEqual([])
    await undoBatch(gone.entry!.id)
    expect(keptMoments(await db.moments.toArray())).toHaveLength(1)
    await undoBatch(made.entry!.id)
    expect(keptMoments(await db.moments.toArray())).toEqual([])
  })
})
