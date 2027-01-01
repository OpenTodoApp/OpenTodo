// A parent's tracked time with its subtasks' (#4243).
import { describe, expect, it } from 'vitest'
import { subtreeTotals } from './timeEntries'

const task = (id: string, parent_id: string | null = null, deleted_at: number | null = null) => ({ id, parent_id, deleted_at })

describe('subtreeTotals', () => {
  it('adds every subtask\'s time at any depth to each ancestor, on top of its own', () => {
    const tasks = [task('p'), task('a', 'p'), task('b', 'a'), task('gone', 'p', 1), task('solo')]
    const tracked = new Map([['p', 87], ['a', 20], ['b', 9], ['gone', 100], ['solo', 5]])
    const totals = subtreeTotals(tracked, tracked, tasks)
    expect(totals.get('p')).toBe(87 + 20 + 9)
    expect(totals.get('a')).toBe(20 + 9)
    expect(totals.has('b')).toBe(false)
    expect(totals.has('solo')).toBe(false)
  })
})
