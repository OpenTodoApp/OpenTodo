// The briefing rules (OpenSpec change briefing, task 2.1): pure facts over local rows,
// pinned by the scenarios in briefing.fixtures.json.
import { describe, expect, it } from 'vitest'
import { briefingFacts, type BriefingInput } from './briefing'
import fixtures from './briefing.fixtures.json'
import type { AppNotification, Task } from './types'

type Row = Partial<Task> & { completed?: string }

let n = 0
function task(row: Row): Task {
  n++
  const { completed, ...over } = row
  const at = completed ? (() => { const [y, m, d] = completed.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime() })() : null
  return {
    id: `t${n}`, title: 'Task', notes: '', project_id: null, section_id: null, parent_id: null, position: n,
    priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: at, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}

describe('briefing facts', () => {
  for (const s of fixtures.scenarios) {
    it(s.name, () => {
      const input: BriefingInput = {
        view: s.view as 'today' | 'upcoming',
        today: fixtures.today,
        tasks: (s.tasks as Row[]).map(task),
        projects: ('projects' in s ? s.projects : []) as BriefingInput['projects'],
        dayLength: fixtures.dayLength,
        notifications: s.notifications.map((x) => ({ createdAt: 1, ...x })) as unknown as AppNotification[],
        closed: 'closed' in s && !!s.closed,
        dayStart: 0,
      }
      expect(briefingFacts(input)).toEqual(s.expect)
    })
  }

  it('counts the saved view Today also shows (today-also-shows)', () => {
    const undated = task({ title: 'Pick' })
    const b = briefingFacts({ view: 'today', today: fixtures.today, tasks: [undated], projects: [], dayLength: fixtures.dayLength, notifications: [], closed: false, dayStart: 0, picked: [undated] })
    expect(b).toMatchObject({ mode: 'today', open: 1 })
  })

  it('a habit is never late, only missed (#2948, #3482)', () => {
    const b = briefingFacts({
      view: 'today', today: fixtures.today, projects: [], dayLength: 480, notifications: [], closed: false, dayStart: 0,
      tasks: [
        task({ title: 'Gym', habit: true, habit_target: 2, habit_period: 'week', recurrence: 'every day', due: { date: '2026-10-15' } }),
        task({ title: 'No soda', habit: true, habit_mode: 'avoid', recurrence: 'every day', due: { date: '2026-10-15' } }),
        task({ title: 'Read', habit: true, recurrence: 'every day', due: { date: '2026-10-15' } }),
        task({ title: 'Water', habit: true, habit_amount: 8, recurrence: 'every day', due: { date: '2026-10-15' } }),
        task({ title: 'Call the bank', due: { date: '2026-10-15' } }),
      ],
    })
    expect(b.mode === 'today' && b.facts.filter((f) => f.kind === 'late').map((f) => f.task?.title ?? f.count)).toEqual(['Call the bank'])
  })

  it('a deleted task is never counted', () => {
    const b = briefingFacts({
      view: 'today', today: fixtures.today, projects: [], dayLength: 480, notifications: [], closed: false, dayStart: 0,
      tasks: [task({ due: { date: '2026-10-20' }, deleted_at: 5 })],
    })
    expect(b.mode).toBe('clear')
  })

  it('Today and Upcoming do not count tasks assigned to someone else', () => {
    const tasks = [
      task({ title: 'Theirs', due: { date: fixtures.today }, project_id: 'p', assignee_id: 'other' }),
      task({ title: 'Mine', due: { date: fixtures.today }, project_id: 'p', assignee_id: 'me' }),
      task({ title: 'Later', due: { date: '2026-10-23' }, project_id: 'p', assignee_id: 'other' }),
      task({ title: 'Anyone later', due: { date: '2026-10-23' }, project_id: 'p' }),
    ]
    const base = { today: fixtures.today, projects: [], dayLength: 480, notifications: [], closed: false, dayStart: 0, tasks, me: 'me' }
    const today = briefingFacts({ ...base, view: 'today' })
    expect(today.mode).toBe('today')
    if (today.mode === 'today') expect(today.open).toBe(1)
    const ahead = briefingFacts({ ...base, view: 'upcoming' })
    expect(ahead.mode).toBe('upcoming')
    if (ahead.mode === 'upcoming') expect(ahead.count).toBe(1)
  })
})
