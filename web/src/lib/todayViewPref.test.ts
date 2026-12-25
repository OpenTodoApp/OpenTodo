// Today also shows a saved view (GitHub issue #3273, today-also-shows).
import { describe, expect, it } from 'vitest'
import { todayViewOf, todayViewTasks } from './todayViewPref'
import type { Task, View } from './types'

const view = (id: string, extra: Partial<View> = {}) => ({ id, name: `View ${id}`, query: 'p1', kind: 'list', position: 0, created_at: 0, deleted_at: null, ...extra }) as unknown as View
const task = (id: string, extra: Partial<Task> = {}) => ({ id, title: id, project_id: null, due: null, priority: 4, labels: [], completed_at: null, deleted_at: null, ...extra }) as unknown as Task

describe('todayViewOf', () => {
  it('finds the chosen list view; none when unset, deleted, a dashboard or unknown', () => {
    const views = [view('a'), view('gone', { deleted_at: 1 }), view('dash', { kind: 'dashboard' })]
    expect(todayViewOf({ today_view: 'a' }, views)?.id).toBe('a')
    expect(todayViewOf({ today_view: '' }, views)).toBeNull()
    expect(todayViewOf({ today_view: 'gone' }, views)).toBeNull()
    expect(todayViewOf({ today_view: 'dash' }, views)).toBeNull()
    expect(todayViewOf({ today_view: 'other' }, views)).toBeNull()
    expect(todayViewOf(null, views)).toBeNull()
  })

  it('lists the view’s open matches; a query that does not compile lists none', () => {
    const tasks = [task('hot', { priority: 1 }), task('cold'), task('done', { priority: 1, completed_at: 1 })]
    const ctx = { today: '2026-12-22', labels: [], projects: [], tasks }
    expect(todayViewTasks(view('a'), ctx).map((x) => x.id)).toEqual(['hot'])
    expect(todayViewTasks(view('bad', { query: '((' }), ctx)).toEqual([])
  })
})
