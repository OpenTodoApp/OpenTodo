import { describe, expect, it } from 'vitest'
import { completionMethodOf, completionNeedsNote } from './completion'
import { filterCompleted, type CompletedDisplay } from './completedDisplay'
import type { Task } from './types'

const base: CompletedDisplay = { groupBy: 'day', projects: [], order: 'newest', hidden: [], methods: [], release: 'any', showRelease: true }
const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, description: '', completed_at: 1, ...extra } as unknown as Task)

describe('completion metadata', () => {
  it('defaults an empty completion method to 修改完成 and requires a note for other methods', () => {
    expect(completionMethodOf({ completion_method: '' } as Task)).toBe('修改完成')
    expect(completionMethodOf({ completion_method: '暂不处理' } as Task)).toBe('暂不处理')
    expect(completionNeedsNote('修改完成')).toBe(false)
    expect(completionNeedsNote('不是问题')).toBe(true)
    expect(completionNeedsNote('')).toBe(false)
  })

  it('filters by one or more completion methods and release values', () => {
    const tasks = [task('fixed'), task('deferred', { completion_method: '暂不处理', completion_note: 'later' }), task('released', { release: true })]
    expect(filterCompleted(tasks, { ...base, methods: ['暂不处理'] }, '').map((t) => t.id)).toEqual(['deferred'])
    expect(filterCompleted(tasks, { ...base, methods: ['修改完成', '暂不处理'] }, '').map((t) => t.id)).toEqual(['fixed', 'deferred', 'released'])
    expect(filterCompleted(tasks, { ...base, release: 'yes' }, '').map((t) => t.id)).toEqual(['released'])
    expect(filterCompleted(tasks, { ...base, methods: ['暂不处理'], release: 'no' }, '').map((t) => t.id)).toEqual(['deferred'])
  })
})
