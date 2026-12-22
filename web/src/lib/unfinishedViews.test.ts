import { describe, expect, it } from 'vitest'
import { patchViewTasks, tasksForView } from './listGroups'
import type { Project, Task } from './types'

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, title: id, description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0, created_at: 0,
  completed_at: null, deleted_at: null, estimate_minutes: null, deadline: null, start: null, evening: false, span: false, blocked_by: [],
  recurrence: null, series_id: null, assignee_id: null, section_id: null, _clock: {}, ...extra,
} as unknown as Task)
const projects: Project[] = []
const T = '2026-12-22'

describe('Unfinished and In Progress views', () => {
  const done = task('done', { completed_at: 100 })
  const overdue = task('overdue', { deadline: '2026-12-20' })
  const dueToday = task('dueToday', { deadline: T })
  const future = task('future', { deadline: '2026-12-25' })
  const noDeadline = task('noDeadline')
  const all = [done, overdue, dueToday, future, noDeadline]

  it('partitions open tasks by the deadline and keeps Completed as before', () => {
    expect(tasksForView({ view: 'completed' }, all, projects, T).map((x) => x.id)).toEqual(['done'])
    expect(tasksForView({ view: 'unfinished' }, all, projects, T).map((x) => x.id)).toEqual(['overdue'])
    expect(tasksForView({ view: 'in-progress' }, all, projects, T).map((x) => x.id).sort()).toEqual(['dueToday', 'future', 'noDeadline'])
    expect(tasksForView({ view: 'completed' }, all, projects, T).length + tasksForView({ view: 'unfinished' }, all, projects, T).length + tasksForView({ view: 'in-progress' }, all, projects, T).length).toBe(all.length)
  })

  it('follows a deadline change without a reload', () => {
    const changed = { ...overdue, deadline: '2026-12-30' }
    const patched = patchViewTasks([overdue], [{ id: overdue.id, before: overdue, after: changed }], { view: 'unfinished' }, projects, T, { parentOf: () => undefined, hasChildren: () => false })
    expect(patched).toEqual([])
  })
})
