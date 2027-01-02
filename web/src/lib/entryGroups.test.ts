// Time entries grouped by task or top-level task (#4244).
import { describe, expect, it } from 'vitest'
import type { ListedEntry } from './dashboard'
import { groupEntries } from './entryGroups'

const e = (task_id: string, minutes: number): ListedEntry => ({ day: '2026-11-11', minutes, entry: { task_id } as ListedEntry['entry'] })
const tasks = new Map([['p', { parent_id: null }], ['a', { parent_id: 'p' }], ['b', { parent_id: 'a' }], ['solo', { parent_id: null }]])

describe('groupEntries', () => {
  it('sums each task\'s entries, most time first', () => {
    expect(groupEntries([e('a', 10), e('p', 60), e('a', 19), e('solo', 5)], tasks, 'task')).toEqual([
      { taskId: 'p', minutes: 60, entries: 1, subtasks: false },
      { taskId: 'a', minutes: 29, entries: 2, subtasks: false },
      { taskId: 'solo', minutes: 5, entries: 1, subtasks: false },
    ])
  })

  it('puts subtasks at any depth under their top-level task', () => {
    expect(groupEntries([e('p', 87), e('a', 20), e('b', 9), e('solo', 5)], tasks, 'parent')).toEqual([
      { taskId: 'p', minutes: 116, entries: 3, subtasks: true },
      { taskId: 'solo', minutes: 5, entries: 1, subtasks: false },
    ])
  })
})
