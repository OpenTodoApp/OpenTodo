import { describe, expect, it } from 'vitest'
import { allBlocks, blocksLeftAtCompletion, blockTaskId, parseTimeBlockId, plannedMinutes, timeBlockId } from './timeBlocks'
import { addBlockPatch, blocksPatch, canAddBlock, editBlockPatch, moveBlockPatch, nextBlock, removeBlockPatch, resizeBlockPatch } from './timeBlockEdits'
import type { TimeBlock } from './types'

const mon: TimeBlock = { date: '2027-01-11', time: '09:00', minutes: 180 }
const wed: TimeBlock = { date: '2027-01-13', time: '09:00', minutes: 180 }
const task = { due: { date: '2027-01-15', time: '13:00' }, estimate_minutes: 180, time_blocks: [mon, wed] }

describe('time blocks', () => {
  it('lists every block in time order, the due block as -1', () => {
    expect(allBlocks(task).map((b) => [b.date, b.index])).toEqual([['2027-01-11', 0], ['2027-01-13', 1], ['2027-01-15', -1]])
    expect(plannedMinutes(task)).toBe(540)
  })

  it('draws an entry identical to the due block once', () => {
    expect(allBlocks({ ...task, time_blocks: [mon, { date: '2027-01-15', time: '13:00', minutes: 180 }] })).toHaveLength(2)
  })

  it('keeps a task without entries as it was', () => {
    expect(plannedMinutes({ due: { date: '2027-01-15', time: '13:00' }, estimate_minutes: 45 })).toBe(45)
    expect(allBlocks({ due: { date: '2027-01-15' }, estimate_minutes: 45 })).toEqual([])
  })

  it('stores the latest block as the due (D2)', () => {
    expect(blocksPatch(task, [wed, { date: '2027-01-20', time: '08:00', minutes: 60 }, mon])).toEqual({
      due: { date: '2027-01-20', time: '08:00' }, estimate_minutes: 60, time_blocks: [mon, wed],
    })
  })

  it('moves one block and keeps the due last', () => {
    // Monday's block moved after Friday's: it becomes the due.
    expect(moveBlockPatch(task, 0, '2027-01-18', 14 * 60)).toEqual({
      due: { date: '2027-01-18', time: '14:00' }, estimate_minutes: 180,
      time_blocks: [wed, { date: '2027-01-15', time: '13:00', minutes: 180 }],
    })
    // The due block moved before the others: Wednesday's becomes the due.
    expect(moveBlockPatch(task, -1, '2027-01-12', 9 * 60)?.due).toEqual({ date: '2027-01-13', time: '09:00' })
  })

  it('resizes and edits one block', () => {
    expect(resizeBlockPatch(task, 1, 10 * 60, 120)?.time_blocks).toEqual([mon, { date: '2027-01-13', time: '10:00', minutes: 120 }])
    expect(editBlockPatch(task, -1, { date: '2027-01-15', time: '13:00', minutes: 5000 })?.estimate_minutes).toBe(1440)
  })

  it('adds the next day at the last block’s time, and removes', () => {
    const next = nextBlock(task)!
    expect(next).toEqual({ date: '2027-01-16', time: '13:00', minutes: 180 })
    expect(addBlockPatch(task, next)?.time_blocks).toHaveLength(3)
    expect(removeBlockPatch(task, -1)).toEqual({ due: { date: '2027-01-13', time: '09:00' }, estimate_minutes: 180, time_blocks: [mon] })
    expect(removeBlockPatch({ ...task, time_blocks: [] }, -1)).toBeNull()
  })

  it('refuses a block past the limit', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ date: `2027-02-${String(i + 1).padStart(2, '0')}`, time: '09:00', minutes: 30 }))
    expect(addBlockPatch({ ...task, time_blocks: many }, { date: '2027-03-01', time: '09:00', minutes: 30 })).toBeNull()
  })

  it('keeps the started blocks at completion (D5)', () => {
    const now = new Date(2027, 0, 13, 12, 30).getTime()
    expect(blocksLeftAtCompletion(task, now)).toBeNull() // both started: nothing to write
    expect(blocksLeftAtCompletion({ ...task, time_blocks: [mon, wed, { date: '2027-01-14', time: '09:00', minutes: 60 }] }, now)).toEqual([mon, wed])
    expect(blocksLeftAtCompletion({ time_blocks: [] }, now)).toBeNull()
  })

  it('offers blocks only on an open, timed, floating, non-repeating task', () => {
    expect(canAddBlock({ due: { date: '2027-01-15', time: '13:00' }, completed_at: null, deleted_at: null })).toBe(true)
    expect(canAddBlock({ due: { date: '2027-01-15' }, completed_at: null, deleted_at: null })).toBe(false)
    expect(canAddBlock({ due: { date: '2027-01-15', time: '13:00', tz: 'Europe/Rome' }, completed_at: null, deleted_at: null })).toBe(false)
    expect(canAddBlock({ due: { date: '2027-01-15', time: '13:00' }, completed_at: null, deleted_at: null, recurrence: 'FREQ=WEEKLY' })).toBe(false)
  })

  it('reads grid ids', () => {
    expect(parseTimeBlockId(timeBlockId('a:b', 2))).toEqual({ taskId: 'a:b', index: 2 })
    expect(blockTaskId('tb:t1:0')).toBe('t1')
    expect(blockTaskId('t1')).toBe('t1')
  })
})
