import { afterEach, describe, expect, it } from 'vitest'
import { setDateTime } from './dates'
import { evaluateGoal, periodWindow, scoreMetricForGoal, scoreTasksForGoal } from './goals'
import { planSubGoalDateClamps } from './goalActions'
import { goalsEnabled } from './goalPrefs'
import type { Goal, GoalLink, GoalMetricEntry, Project, Task } from './types'

const mkGoal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', title: 'Half marathon', start_date: '2026-01-01', target_date: '2026-06-30',
  parent_id: null, counts_towards_parent: false, weight: 1, pinned_to_today: false,
  color: '', icon: null, metric_kind: '', metric_start: null, metric_target: null,
  metric_unit: '', metric_direction: '', metric_window_weeks: 0,
  done_at: 0, position: 0, created_at: 1, deleted_at: null, _clock: {}, ...over,
})

const mkTask = (over: Partial<Task> = {}): Task => ({
  id: 't1', title: 'Task', description: '', project_id: 'p1', section_id: null, parent_id: null,
  due: null, start_date: null, deadline: null, priority: 4, labels: [], position: 0,
  completed_at: null, deleted_at: null, created_at: 1, recurrence: null, series_id: null,
  occurrence_date: null, split_from: null, skipped: false, tiny: false, habit: false,
  habit_tiny: '', habit_anchor: '', habit_graduated_at: null, habit_color: '',
  habit_target: 0, habit_period: '', habit_amount: 0, habit_step: 1, habit_unit: '',
  day_part: null, evening: false, energy: '', estimate_minutes: null, actual_minutes: null,
  assignee_id: null, rotation: [], custom_fields: {}, origin: '', location: '',
  billing_text: '', requester: '', billable: false, ical_extra: '', notes_doc: '',
  _clock: {}, ...over,
} as Task)

describe('goals scoring & actions', () => {
  it('goalsEnabled treats only "on" as enabled', () => {
    expect(goalsEnabled({ goals: 'on' })).toBe(true)
    expect(goalsEnabled({ goals: '' })).toBe(false)
    expect(goalsEnabled({ goals: 'future-value' })).toBe(false)
  })

  it('scores project tasks as completed / (completed + open)', () => {
    const tasks = [
      mkTask({ id: 't1', project_id: 'p1', completed_at: 100 }),
      mkTask({ id: 't2', project_id: 'p1', completed_at: null }),
      mkTask({ id: 't3', project_id: 'p1', completed_at: null }),
    ]
    const r = scoreTasksForGoal(tasks, (t) => t.project_id === 'p1')
    expect(r.done).toBe(1)
    expect(r.total).toBe(3)
    expect(r.score).toBeCloseTo(1 / 3)
  })

  it('scores total and latest metrics in both directions', () => {
    const savings = mkGoal({ metric_kind: 'total', metric_start: 0, metric_target: 1000, metric_unit: 'EUR' })
    const entries: GoalMetricEntry[] = [
      { id: 'e1', goal_id: 'g1', date: '2026-02-01', value: 400, note: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
      { id: 'e2', goal_id: 'g1', date: '2026-03-01', value: 350, note: '', position: 0, created_at: 2, deleted_at: null, _clock: {} },
    ]
    expect(scoreMetricForGoal(savings, entries, '2026-01-01', '2026-06-30').score).toBeCloseTo(0.75)

    const weight = mkGoal({ metric_kind: 'latest', metric_start: 90, metric_target: 80, metric_unit: 'kg' })
    const wEntries: GoalMetricEntry[] = [
      { id: 'w1', goal_id: 'g1', date: '2026-02-01', value: 85, note: '', position: 0, created_at: 1, deleted_at: null, _clock: {} },
    ]
    expect(scoreMetricForGoal(weight, wEntries, '2026-01-01', '2026-06-30').score).toBeCloseTo(0.5)
  })

  it('computes weighted average with sub-goals and clamps sub-goal dates', () => {
    const parent = mkGoal({ id: 'p', start_date: '2026-01-01', target_date: '2026-06-30' })
    const child = mkGoal({ id: 'c', parent_id: 'p', counts_towards_parent: true, done_at: 100, start_date: '2026-01-01', target_date: '2026-06-30' })
    const proj = { id: 'p1', name: 'Training', deleted_at: null } as Project
    const links: GoalLink[] = [
      { id: 'l1', goal_id: 'p', target_kind: 'project', target_id: 'p1', weight: 2, position: 0, created_at: 1, deleted_at: null, _clock: {} },
    ]
    const tasks = [
      mkTask({ id: 't1', project_id: 'p1', completed_at: 100 }),
      mkTask({ id: 't2', project_id: 'p1', completed_at: null }),
    ]
    // project = 0.5 (weight 2), child = 1.0 (weight 1) -> (1.0 + 1.0) / 3 = 0.6667
    const ev = evaluateGoal(parent, { goals: [parent, child], links, entries: [], tasks, projects: [proj], labels: [] }, 'whole', '2026-04-01')
    expect(ev.progress).toBeCloseTo(2 / 3)
    expect(ev.onPace).toBe(true)

    const clamps = planSubGoalDateClamps('p', '2026-02-01', '2026-05-01', [parent, child])
    expect(clamps).toEqual([{ entity: 'goal', entityId: 'c', patch: { start_date: '2026-02-01', target_date: '2026-05-01' } }])
  })

  it('weighs a sub-goal by its own weight', () => {
    const parent = mkGoal({ id: 'p' })
    const done = mkGoal({ id: 'a', parent_id: 'p', counts_towards_parent: true, done_at: 100, weight: 3 })
    const open = mkGoal({ id: 'b', parent_id: 'p', counts_towards_parent: true })
    const ev = evaluateGoal(parent, { goals: [parent, done, open], links: [], entries: [], tasks: [], projects: [], labels: [] }, 'whole', '2026-04-01')
    expect(ev.progress).toBeCloseTo(3 / 4)
  })

  afterEach(() => { setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }) })

  it('periodWindow starts the week on the week start setting', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: '2026-12-31' })
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'sun' })
    expect(periodWindow(g, 'week', '2026-03-18')).toEqual({ start: '2026-03-15', end: '2026-03-21' })
    setDateTime({ date_format: 'system', time_format: 'system', week_start: 'mon' })
    expect(periodWindow(g, 'week', '2026-03-18')).toEqual({ start: '2026-03-16', end: '2026-03-22' })
  })

  it('periodWindow gives an ongoing goal the whole calendar period', () => {
    const g = mkGoal({ start_date: '2026-01-01', target_date: null })
    expect(periodWindow(g, 'month', '2026-03-15')).toEqual({ start: '2026-03-01', end: '2026-03-31' })
    expect(periodWindow(g, 'quarter', '2026-03-15')).toEqual({ start: '2026-01-01', end: '2026-03-31' })
  })

  it('periodWindow clamps month window inside goal dates', () => {
    const g = mkGoal({ start_date: '2026-03-10', target_date: '2026-03-20' })
    expect(periodWindow(g, 'month', '2026-03-15')).toEqual({ start: '2026-03-10', end: '2026-03-20' })
  })
})
