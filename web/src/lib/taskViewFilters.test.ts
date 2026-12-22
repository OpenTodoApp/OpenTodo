import { describe, expect, it } from 'vitest'
import {
  DEADLINE_WINDOWS, EMPTY_TASK_VIEW_FILTER, compareInProgress, compareUnfinished, deadlineWindowOf, filterTaskView,
  isTaskViewFilterActive, overdueBucketOf, overdueDays, parseLabelName, parseTaskViewFilter, type TaskViewFilterState,
} from './taskViewFilters'
import type { Label, Task } from './types'

const T = '2026-12-22'

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, title: id, description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0, created_at: 0,
  completed_at: null, deleted_at: null, estimate_minutes: null, deadline: null, start: null, evening: false, span: false, blocked_by: [],
  recurrence: null, series_id: null, assignee_id: null, section_id: null, _clock: {}, ...extra,
} as unknown as Task)

const label = (id: string, name: string): Label => ({ id, name, color: '#000', position: 0, created_at: 0, deleted_at: null, _clock: {} } as unknown as Label)

const filter = (patch: Partial<TaskViewFilterState>): TaskViewFilterState => ({ ...EMPTY_TASK_VIEW_FILTER, ...patch })
const ids = (xs: readonly Task[]) => xs.map((x) => x.id)

describe('label names', () => {
  it.each([
    ['类型:需求', 'type', '需求'], ['类型/优化', 'type', '优化'], ['类型：缺陷', 'type', '缺陷'], ['需求', 'type', '需求'],
    ['端:大屏', 'side', '大屏'], ['端/后台', 'side', '后台'], ['端:app', 'side', 'APP'], ['APP', 'side', 'APP'], ['大屏', 'side', '大屏'],
  ])('%s reads as %s %s', (name, group, value) => {
    expect(parseLabelName(name)).toEqual({ group, value })
  })
  it('leaves other labels ungrouped', () => {
    expect(parseLabelName('优先级:高')).toBeNull()
    expect(parseLabelName('类型:其它')).toBeNull()
  })
})

describe('dates and buckets', () => {
  it('counts days past the deadline from the logical today', () => {
    expect(overdueDays(task('a', { deadline: '2026-12-22' }), T)).toBe(0)
    expect(overdueDays(task('a', { deadline: '2026-12-21' }), T)).toBe(1)
    expect(overdueDays(task('a', { deadline: '2026-11-22' }), T)).toBe(30)
    expect(overdueDays(task('a', {}), T)).toBeNull()
  })
  it('keeps the three overdue buckets disjoint', () => {
    expect(overdueBucketOf(1)).toBe('1-7')
    expect(overdueBucketOf(7)).toBe('1-7')
    expect(overdueBucketOf(8)).toBe('8-30')
    expect(overdueBucketOf(30)).toBe('8-30')
    expect(overdueBucketOf(31)).toBe('over-30')
  })
  it.each([
    [{ deadline: '2026-12-21' }, 'overdue'], [{ deadline: '2026-12-22' }, 'today'],
    [{ deadline: '2026-12-23' }, 'week'], [{ deadline: '2026-12-29' }, 'week'],
    [{ deadline: '2026-12-30' }, 'month'], [{ deadline: '2026-12-31' }, 'month'],
    [{ deadline: '2027-01-01' }, 'later'], [{}, 'none'],
  ])('in progress window of %o is %s', (extra, window) => {
    expect(deadlineWindowOf(task('a', extra as Partial<Task>), T)).toBe(window)
    expect(DEADLINE_WINDOWS).toContain(window === 'overdue' ? 'none' : window)
  })
})

describe('filtering', () => {
  const labels = [label('l1', '类型:需求'), label('l2', '端:大屏'), label('l3', '优先级:高'), label('l4', '优化')]
  const tasks = [
    task('a', { title: 'Café checkout', description: 'slides', project_id: 'p1', section_id: 's1', assignee_id: 'u1', deadline: '2026-11-01', labels: ['l1', 'l2'] }),
    task('b', { title: 'Fix outage', description: '', project_id: 'p1', section_id: 's1', assignee_id: null, deadline: '2026-12-18', labels: ['l4'] }),
    task('c', { title: 'Review', description: 'slides', project_id: 'p2', section_id: null, assignee_id: 'u2', deadline: '2026-12-24', labels: ['l1'] }),
    task('d', { title: 'No deadline', description: '', project_id: null, section_id: null, assignee_id: null, deadline: null, labels: ['l3'] }),
  ]

  it('is active only when a condition in this view is set', () => {
    expect(isTaskViewFilterActive(EMPTY_TASK_VIEW_FILTER, 'unfinished')).toBe(false)
    expect(isTaskViewFilterActive(filter({ deadlineWindows: ['week'] }), 'unfinished')).toBe(false)
    expect(isTaskViewFilterActive(filter({ overdue: ['1-7'] }), 'unfinished')).toBe(true)
    expect(isTaskViewFilterActive(filter({ query: ' x ' }), 'in-progress')).toBe(true)
  })

  it('multi-select within a condition is OR and conditions are AND', () => {
    expect(ids(filterTaskView(tasks, filter({ query: 'slides' }), 'unfinished', labels, T))).toEqual(['a', 'c'])
    expect(ids(filterTaskView(tasks, filter({ projects: ['p1'] }), 'unfinished', labels, T))).toEqual(['a', 'b'])
    expect(ids(filterTaskView(tasks, filter({ projects: ['p1', ''] }), 'unfinished', labels, T))).toEqual(['a', 'b', 'd'])
    expect(ids(filterTaskView(tasks, filter({ sections: ['s1'] }), 'unfinished', labels, T))).toEqual(['a', 'b'])
    expect(ids(filterTaskView(tasks, filter({ assignees: [''] }), 'unfinished', labels, T))).toEqual(['b', 'd'])
    expect(ids(filterTaskView(tasks, filter({ deadlineFrom: '2026-12-01', deadlineTo: '2026-12-20' }), 'unfinished', labels, T))).toEqual(['b'])
    expect(ids(filterTaskView(tasks, filter({ projects: ['p1'], sections: ['s1'], overdue: ['over-30'] }), 'unfinished', labels, T))).toEqual(['a'])
    expect(ids(filterTaskView(tasks, filter({ labelTypes: ['需求', '优化'], labelSides: ['大屏'] }), 'unfinished', labels, T))).toEqual(['a'])
    expect(ids(filterTaskView(tasks, filter({ labelTypes: ['需求'], labelSides: ['大屏', '后台'] }), 'unfinished', labels, T))).toEqual(['a'])
    expect(ids(filterTaskView(tasks, filter({ labels: ['l3'] }), 'unfinished', labels, T))).toEqual(['d'])
  })

  it('applies the view-specific deadline condition', () => {
    expect(ids(filterTaskView(tasks, filter({ overdue: ['1-7'] }), 'unfinished', labels, T))).toEqual(['b'])
    expect(ids(filterTaskView(tasks, filter({ overdue: ['over-30'] }), 'unfinished', labels, T))).toEqual(['a'])
    expect(ids(filterTaskView(tasks, filter({ deadlineWindows: ['week'] }), 'in-progress', labels, T))).toEqual(['c'])
    expect(ids(filterTaskView(tasks, filter({ deadlineWindows: ['none'] }), 'in-progress', labels, T))).toEqual(['d'])
    expect(ids(filterTaskView(tasks, filter({ deadlineWindows: ['week', 'none'] }), 'in-progress', labels, T))).toEqual(['c', 'd'])
  })

  it('returns tasks unchanged when nothing narrows the view', () => {
    expect(filterTaskView(tasks, EMPTY_TASK_VIEW_FILTER, 'unfinished', labels, T)).toBe(tasks)
  })
})

describe('default order', () => {
  it('puts the most overdue first in Unfinished and the soonest deadline first, undated last, in Progress', () => {
    const a = task('a', { deadline: '2026-12-20', due: { date: '2026-12-01' } })
    const b = task('b', { deadline: '2026-12-10' })
    const c = task('c', { deadline: '2026-12-23' })
    const d = task('d', { deadline: null, due: { date: '2026-12-22' } })
    expect([a, b].sort(compareUnfinished).map((x) => x.id)).toEqual(['b', 'a'])
    expect([d, c, a].sort(compareInProgress).map((x) => x.id)).toEqual(['a', 'c', 'd'])
  })
})

describe('stored value', () => {
  it('keeps known fields and drops unknown buckets', () => {
    expect(parseTaskViewFilter(null)).toEqual(EMPTY_TASK_VIEW_FILTER)
    expect(parseTaskViewFilter('{bad')).toEqual(EMPTY_TASK_VIEW_FILTER)
    expect(parseTaskViewFilter(JSON.stringify({ query: 'x', projects: ['p1', 1, 'p1'], overdue: ['1-7', 'nope'], deadlineWindows: ['week', 'x'], labelTypes: ['需求', 'x'], deadlineFrom: '2026-12-01', deadlineTo: 'nope' })))
      .toEqual({ ...EMPTY_TASK_VIEW_FILTER, query: 'x', projects: ['p1'], overdue: ['1-7'], deadlineWindows: ['week'], labelTypes: ['需求'], deadlineFrom: '2026-12-01' })
  })
})
