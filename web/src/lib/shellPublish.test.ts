// @vitest-environment happy-dom
// What the web app hands a native shell (OpenSpec change native-shells, "Reminders
// scheduled on the device", "Widgets", and external links in "The bridge is optional").
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installShellLinks, type OpenTodoShell } from './shell'
import { inboxUrgency, shellCalendar, shellCompleted, shellHabitHistory, shellInbox, shellLabels, shellProjects, shellViews, shellReminders, shellUpcoming, shellWidget, shellWithdrawals, shellWorkspaces, widgetTasks } from './shellPublish'
import { occurrenceId } from './ids'
import { progressMap } from './subtasks'
import type { HabitTally, Label, Project, Reminder, Task, View, Workspace } from './types'
import type { WorkspaceState } from './workspaces'

const NOW = Date.UTC(2026, 9, 22, 12, 0)
const HOUR = 60 * 60 * 1000

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: `Task ${id}`, project_id: null, due: null, priority: 4, completed_at: null, deleted_at: null, ...extra }) as unknown as Task
const reminder = (id: string, taskId: string, fireAt: number | null, extra: Partial<Reminder> = {}): Reminder =>
  ({ id, task_id: taskId, kind: 'absolute', offset_minutes: null, fire_at: fireAt, delivered_at: null, dismissed_at: null, created_at: 0, deleted_at: null, ...extra }) as unknown as Reminder

describe('reminders handed to the shell', () => {
  const tasks = [task('a'), task('b', { completed_at: NOW - HOUR }), task('c')]

  it('the next 7 days, live and not dismissed, earliest first, with titles when allowed', () => {
    const list = shellReminders([
      reminder('r3', 'c', NOW + 3 * HOUR),
      reminder('r1', 'a', NOW + HOUR),
      reminder('past', 'a', NOW - HOUR),
      reminder('far', 'a', NOW + 8 * 24 * HOUR),
      reminder('done', 'b', NOW + HOUR),
      reminder('gone', 'a', NOW + HOUR, { deleted_at: NOW }),
      reminder('dismissed', 'a', NOW + 2 * HOUR, { dismissed_at: NOW + 2 * HOUR }),
    ], tasks, NOW, { titles: true })
    expect(list).toEqual([
      { id: 'r1', taskId: 'a', fireAt: NOW + HOUR, title: 'Task a' },
      { id: 'r3', taskId: 'c', fireAt: NOW + 3 * HOUR, title: 'Task c' },
    ])
  })

  it('no titles while they may not be handed over', () => {
    expect(shellReminders([reminder('r1', 'a', NOW + HOUR)], tasks, NOW, { titles: false })[0].title).toBeUndefined()
  })

  it('hands over the due as of the firing day with the title, never without it (push-due-date D4)', () => {
    const dated = [task('t', { due: { date: '2026-10-23', time: '09:30' } }), task('d', { due: { date: '2026-10-23' } })]
    const rs = [reminder('today', 't', NOW + 23 * HOUR), reminder('eve', 't', NOW + 2 * HOUR), reminder('none', 'a', NOW + HOUR), reminder('day', 'd', NOW + HOUR)]
    const list = shellReminders(rs, [...tasks, ...dated], NOW, { titles: true })
    expect(Object.fromEntries(list.map((r) => [r.id, r.due]))).toEqual({ none: undefined, eve: 'Tomorrow 09:30', day: 'Tomorrow', today: 'Today 09:30' })
    expect(shellReminders(rs, [...tasks, ...dated], NOW, { titles: false }).some((r) => r.due)).toBe(false)
  })

  it('hands over no text this device has not decrypted yet (encrypted-reminder-titles D6)', () => {
    const locked = task('l', { title: 'enc:v1:c2VjcmV0', habit: true, habit_tiny: 'enc:v1:dGlueQ', due: { date: '2026-10-22', time: '21:00' } })
    const [r] = shellReminders([reminder('r', 'l', NOW + HOUR)], [locked], NOW, { titles: true })
    expect(r.title).toBeUndefined()
    expect(JSON.stringify(r)).not.toContain('enc:')
  })

  it('a habit’s tiny version is the body before its due (habits "Reminder text")', () => {
    const habit = task('h', { habit: true, habit_tiny: 'one page', due: { date: '2026-10-22', time: '21:00' } })
    const [r] = shellReminders([reminder('r', 'h', NOW + HOUR)], [habit], NOW, { titles: true })
    expect(r.due).toBe('One page is enough')
  })

  it('marks an urgent reminder only, so older shells read the same entries (ios-urgent-alarms D3)', () => {
    const list = shellReminders([
      reminder('loud', 'a', NOW + HOUR, { urgent: true }),
      reminder('quiet', 'a', NOW + 2 * HOUR, { urgent: false }),
      reminder('old', 'c', NOW + 3 * HOUR),
    ], tasks, NOW, { titles: false })
    expect(list).toEqual([
      { id: 'loud', taskId: 'a', fireAt: NOW + HOUR, urgent: true },
      { id: 'quiet', taskId: 'a', fireAt: NOW + 2 * HOUR },
      { id: 'old', taskId: 'c', fireAt: NOW + 3 * HOUR },
    ])
  })

  it('none for tasks in a trashed or archived project, or below one (#1234)', () => {
    const projects = [
      { id: 'archived', parent_id: null, deleted_at: null, archived: true },
      { id: 'child', parent_id: 'archived', deleted_at: null, archived: false },
      { id: 'trashed', parent_id: null, deleted_at: NOW - HOUR, archived: false },
      { id: 'live', parent_id: null, deleted_at: null, archived: false },
    ]
    const ts = [task('a', { project_id: 'archived' }), task('b', { project_id: 'child' }), task('c', { project_id: 'trashed' }), task('d', { project_id: 'live' })]
    const rs = ['a', 'b', 'c', 'd'].map((id) => reminder(`r-${id}`, id, NOW + HOUR))
    expect(shellReminders(rs, ts, NOW, { titles: false }, projects).map((r) => r.id)).toEqual(['r-d'])
  })

  it('a snoozed reminder that was dismissed before is scheduled again', () => {
    const r = reminder('r1', 'a', NOW + 10 * 60 * 1000, { dismissed_at: NOW - HOUR })
    expect(shellReminders([r], tasks, NOW, { titles: false })).toHaveLength(1)
  })
})

// ios-withdraw-reminders D2, D3: what a completion made out of date, with the time of the completion.
describe('withdrawals handed to the shell', () => {
  const DAY = 24 * HOUR

  it('the reminders of tasks completed in the last 7 days, newest completion first', () => {
    const tasks = [
      task('done', { completed_at: NOW - HOUR }),
      task('earlier', { completed_at: NOW - 2 * DAY }),
      task('old', { completed_at: NOW - 8 * DAY }),
      task('open'),
      task('trashed', { completed_at: NOW - HOUR, deleted_at: NOW }),
    ]
    const list = shellWithdrawals([
      reminder('r-earlier', 'earlier', NOW - 3 * DAY),
      reminder('r-done', 'done', NOW - 2 * HOUR),
      reminder('r-old', 'old', NOW - 9 * DAY),
      reminder('r-open', 'open', NOW - HOUR),
      reminder('r-trashed', 'trashed', NOW - 2 * HOUR),
      reminder('r-gone', 'done', NOW - 2 * HOUR, { deleted_at: NOW }),
      reminder('r-place', 'done', null, { kind: 'arrive' } as Partial<Reminder>),
    ], tasks, NOW)
    expect(list).toEqual([{ id: 'r-done', before: NOW }, { id: 'r-earlier', before: NOW }])
  })

  it('a completed occurrence withdraws its series\' reminders up to that completion; a skipped one does not', () => {
    const tasks = [
      task('daily', { recurrence: 'every day' } as Partial<Task>),
      task('occ-1', { series_id: 'daily', completed_at: NOW - DAY } as Partial<Task>),
      task('occ-2', { series_id: 'daily', completed_at: NOW - HOUR } as Partial<Task>),
      task('habit', { recurrence: 'every day' } as Partial<Task>),
      task('skip', { series_id: 'habit', completed_at: NOW - HOUR, skipped: true } as Partial<Task>),
    ]
    // Today's reminder fired before today's occurrence was completed; the reminder still stands on it here.
    expect(shellWithdrawals([reminder('r-daily', 'daily', NOW - 2 * HOUR), reminder('r-habit', 'habit', NOW + DAY)], tasks, NOW))
      .toEqual([{ id: 'r-daily', before: NOW - HOUR }])
  })

  // android-withdraw-without-push D5: a phone that had not synced shows the reminder of a finished task.
  it('an occurrence completed before its reminder fired takes it along; the next one\'s and its repeats stay', () => {
    const tasks = [
      task('daily', { recurrence: 'every day' } as Partial<Task>),
      task('occ', { series_id: 'daily', completed_at: NOW - 3 * HOUR } as Partial<Task>),
    ]
    const before = (fireAt: number) => shellWithdrawals([reminder('r', 'daily', fireAt)], tasks, NOW)[0].before
    // The reminder moved on to tomorrow: whatever fired until now is over, never later than now.
    expect(before(NOW + DAY)).toBe(NOW)
    // It stands on a firing an hour ago: that one, and what repeats after it, stay.
    expect(before(NOW - HOUR)).toBeLessThan(NOW - HOUR)
    expect(before(NOW - HOUR)).toBeGreaterThan(NOW - 3 * HOUR)
  })

  it('nothing completed, nothing handed over', () => {
    expect(shellWithdrawals([reminder('r1', 'a', NOW)], [task('a')], NOW)).toEqual([])
  })
})

describe('the widgets\' Today list', () => {
  const today = '2026-10-22'
  const tasks = [
    task('late', { due: { date: '2026-10-20' }, priority: 1 }),
    task('now', { due: { date: today, time: '15:00' } }),
    task('later', { due: { date: '2026-10-25' } }),
    task('done', { due: { date: today }, completed_at: NOW }),
  ]

  // From @sibbl's #2913 (#2910), widened by #3482: a habit's series date is never a missed day.
  it.each(['week', 'month'] as const)('keeps habits out of the overdue rows (%s target)', (period) => {
    const due = { date: '2026-12-06', time: '09:00' }
    const rows = [
      task('run', { habit: true, recurrence: 'every day', habit_period: period, habit_target: 1, due }),
      task('scheduled', { habit: true, recurrence: 'every day', due }),
      task('ordinary', { due }),
    ]
    const now = Date.UTC(2026, 11, 13, 12)
    const w = shellWidget(rows, '2026-12-13', now, false)
    const run = w.tasks.find((r) => r.id === 'run')
    expect(run).toMatchObject({ overdue: false, due: due.date, time: '09:00' })
    expect(run).not.toHaveProperty('date')
    expect(w.tasks.find((r) => r.id === 'scheduled')).toMatchObject({ overdue: false })
    expect(w.overdue).toBe(1)
    expect(shellWidget(rows, '2026-12-13', now, true)).toMatchObject({ count: 3, overdue: 1, tasks: [] })
  })

  it('lists today and overdue open tasks with title, time and priority', () => {
    const w = shellWidget(tasks, today, NOW, false)
    expect(w.count).toBe(2)
    expect(w.overdue).toBe(1)
    expect(w.tasks.map((r) => r.id).sort()).toEqual(['late', 'now'])
    expect(w.tasks.find((r) => r.id === 'now')).toMatchObject({ title: 'Task now', time: '15:00', overdue: false })
  })

  it('a locked encrypted account publishes counts only', () => {
    const w = shellWidget(tasks, today, NOW, true, null, [{ id: 'p1', name: 'Home' }])
    expect(w).toMatchObject({ locked: true, count: 2, tasks: [] })
  })

  it('names the project and an overdue task\'s date, and says the widget may complete (android-widget-list D3, D4)', () => {
    const inProject = tasks.map((t) => (t.id === 'late' ? { ...t, project_id: 'p1' } : t))
    const w = shellWidget(inProject, today, NOW, false, null, [{ id: 'p1', name: 'Home' }])
    expect(w.actions).toEqual(['complete', 'complete-on', 'tomorrow', 'habit-check'])
    expect(w.snoozeUntil).toBe(true)
    expect(w.tasks.find((r) => r.id === 'late')).toMatchObject({ project: 'Home', date: '2026-10-20', overdue: true })
    expect(w.tasks.find((r) => r.id === 'late')!.projectColor).toBeUndefined()
    // The Inbox has no project name; a task due today carries no date.
    const now = w.tasks.find((r) => r.id === 'now')!
    expect(now.project).toBeUndefined()
    expect(now.date).toBeUndefined()
  })

  it('gives a row its project\'s colour as #RRGGBB, none it cannot draw, none while locked (iphone-widgets-glance D1)', () => {
    const inProject = tasks.map((t) => (t.id === 'late' ? { ...t, project_id: 'p1' } : t.id === 'now' ? { ...t, project_id: 'p2' } : t))
    const projects = [{ id: 'p1', name: 'Home', color: '#e8833a' }, { id: 'p2', name: 'Work', color: 'var(--x)' }]
    const w = shellWidget(inProject, today, NOW, false, null, projects)
    expect(w.tasks.find((r) => r.id === 'late')).toMatchObject({ project: 'Home', projectColor: '#E8833A' })
    expect(w.tasks.find((r) => r.id === 'now')).toMatchObject({ project: 'Work' })
    expect(w.tasks.find((r) => r.id === 'now')!.projectColor).toBeUndefined()
    expect(shellWidget(inProject, today, NOW, true, null, projects).tasks).toEqual([])
  })

  it('leaves out a task assigned to someone else, mine and unassigned ones stay', () => {
    const shared = [...tasks, task('theirs', { due: { date: today }, assignee_id: 'ana' }), task('mine', { due: { date: today }, assignee_id: 'me' })]
    const w = shellWidget(shared, today, NOW, false, 'me')
    expect(w.count).toBe(3)
    expect(w.tasks.map((r) => r.id).sort()).toEqual(['late', 'mine', 'now'])
  })

  it('never lists an avoidance habit, which would otherwise read as overdue (habit-avoidance)', () => {
    const avoid = task('avoid', { habit: true, habit_mode: 'avoid', recurrence: 'every day', due: { date: '2026-10-14' } })
    const build = task('build', { habit: true, recurrence: 'every day', due: { date: today } })
    const rows = [...tasks, avoid, build]
    const w = shellWidget(widgetTasks(rows, []), today, NOW, false)
    expect(w.tasks.map((r) => r.id)).not.toContain('avoid')
    expect(w.tasks.map((r) => r.id)).toContain('build')
    expect(w.count).toBe(3)
    expect(w.overdue).toBe(1)
  })
})

describe('the Completed widget (completed-widget D1)', () => {
  const today = '2026-10-22'
  const DAY = 24 * HOUR
  const done = (id: string, at: number | null, extra: Partial<Task> = {}) => task(id, { completed_at: at, created_at: NOW - 30 * DAY, series_id: null, ...extra } as Partial<Task>)
  const tasks = [done('a', NOW - HOUR), done('b', NOW - 2 * HOUR), done('c', NOW - 3 * DAY), done('d', NOW - 8 * DAY), done('e', null), done('f', NOW - HOUR, { deleted_at: NOW } as Partial<Task>)]

  it('counts today and each of the last 7 days, oldest first, as Statistics does', () => {
    const c = shellCompleted(tasks, [], [], null, today, false)
    expect(c.today).toBe(2)
    expect(c.days).toHaveLength(7)
    expect(c.days![0].day).toBe('2026-10-16')
    expect(c.days![6]).toEqual({ day: today, done: 2 })
    expect(c.days!.find((d) => d.day === '2026-10-19')!.done).toBe(1)
    expect(c.days!.reduce((n, d) => n + d.done, 0)).toBe(3)
  })

  it('a locked encrypted account publishes today\'s count only', () => {
    expect(shellCompleted(tasks, [], [], null, today, true)).toEqual({ today: 2 })
  })
})

describe('the widgets\' task set (android-upcoming-calendar-widgets D2)', () => {
  const projects = [
    { id: 'live', archived: false, deleted_at: null },
    { id: 'old', archived: true, deleted_at: null },
    { id: 'bin', archived: false, deleted_at: NOW },
  ]

  it('leaves out kept subtasks, archived and trashed projects, completed and deleted tasks', () => {
    const rows = [
      task('parent', { completed_at: NOW, parent_id: null } as Partial<Task>),
      task('kept', { parent_id: 'parent', due: { date: '2026-10-23' } } as Partial<Task>),
      task('child', { parent_id: 'open', due: { date: '2026-10-23' } } as Partial<Task>),
      task('open', { parent_id: null } as Partial<Task>),
      task('archived', { project_id: 'old' }),
      task('trashed', { project_id: 'bin' }),
      task('live', { project_id: 'live' }),
      task('gone', { deleted_at: NOW }),
      task('avoid', { habit: true, habit_mode: 'avoid', recurrence: 'every day', due: { date: '2026-10-14' } }),
    ]
    expect(widgetTasks(rows, projects).map((t) => t.id)).toEqual(['child', 'open', 'live'])
  })
})

describe('the Upcoming widget (android-upcoming-calendar-widgets D1)', () => {
  const today = '2026-10-22'
  const tasks = [
    task('fri', { due: { date: '2026-10-23', time: '09:00' }, project_id: 'p1' }),
    task('fri2', { due: { date: '2026-10-23' }, priority: 1 }),
    task('mon', { due: { date: '2026-10-26' } }),
    task('today', { due: { date: today } }),
    task('late', { due: { date: '2026-10-20' } }),
    task('done', { due: { date: '2026-10-23' }, completed_at: NOW }),
    task('theirs', { due: { date: '2026-10-24' }, assignee_id: 'ana' }),
  ]

  it('lists the tasks after today by day, each with the day it is under, its time and project', () => {
    const u = shellUpcoming(tasks, today, false, 'me', [{ id: 'p1', name: 'Home' }])
    expect(u.count).toBe(3)
    // In the app's Upcoming order: by day, then timed first, then priority.
    expect(u.tasks.map((r) => [r.id, r.date])).toEqual([['fri', '2026-10-23'], ['fri2', '2026-10-23'], ['mon', '2026-10-26']])
    expect(u.tasks[0]).toEqual({ id: 'fri', title: 'Task fri', date: '2026-10-23', time: '09:00', due: '2026-10-23', project: 'Home', priority: 4 })
    expect(u.tasks[1]).toEqual({ id: 'fri2', title: 'Task fri2', date: '2026-10-23', due: '2026-10-23', priority: 1 })
  })

  it('at most 50 rows, the count of all', () => {
    const many = Array.from({ length: 60 }, (_, i) => task(`t${i}`, { due: { date: '2026-10-30' } }))
    const u = shellUpcoming(many, today, false)
    expect(u.count).toBe(60)
    expect(u.tasks).toHaveLength(50)
  })

  it('a locked encrypted account publishes the count only', () => {
    expect(shellUpcoming(tasks, today, true, 'me')).toEqual({ count: 3, tasks: [] })
  })
})

describe('the Upcoming widget follows Upcoming\'s options (upcoming-widget-options)', () => {
  const today = '2026-10-22'
  const tasks = [
    task('fri', { due: { date: '2026-10-23' }, priority: 3 }),
    task('fri1', { due: { date: '2026-10-23' }, priority: 1 }),
    task('today', { due: { date: today, time: '10:00' } }),
    task('late', { due: { date: '2026-10-20' } }),
    task('theirs', { due: { date: '2026-10-24' }, assignee_id: 'ana' }),
  ]

  it('Start with Today leads with Today\'s tasks under today, Earlier first, all of them counted', () => {
    const u = shellUpcoming(tasks, today, false, 'me', [], undefined, { withToday: true })
    expect(u.count).toBe(4)
    expect(u.tasks.map((r) => [r.id, r.date])).toEqual([['late', today], ['today', today], ['fri1', '2026-10-23'], ['fri', '2026-10-23']])
    // A time belongs to the day it is due on; an overdue task keeps its own due for the tick.
    expect(u.tasks[0]).toMatchObject({ due: '2026-10-20' })
    expect(u.tasks[0].time).toBeUndefined()
    expect(u.tasks[1]).toMatchObject({ time: '10:00', due: today })
  })

  it('lists tasks assigned to others while the account shows them', () => {
    expect(shellUpcoming(tasks, today, false, 'me').tasks.map((r) => r.id)).not.toContain('theirs')
    expect(shellUpcoming(tasks, today, false, 'me', [], undefined, { othersShown: true }).tasks.map((r) => r.id)).toContain('theirs')
  })

  it('orders each day as Upcoming\'s Display options choose', () => {
    const display = { rowLayout: 'line' as const, groupBy: 'none' as const, sortBy: 'title' as const, sortDir: 'asc' as const }
    expect(shellUpcoming(tasks, today, false, 'me', [], undefined, { display }).tasks.map((r) => r.id)).toEqual(['fri', 'fri1'])
    // Manual order is the day order Today and Upcoming share.
    const manual = { ...display, sortBy: 'position' as const, sortDir: 'asc' as const }
    expect(shellUpcoming(tasks, today, false, 'me', [], undefined, { display: manual, manualOrder: new Map([['fri', 0], ['fri1', 1]]) }).tasks.map((r) => r.id)).toEqual(['fri', 'fri1'])
  })

  it('Show repeating occurrences adds each day\'s projected dates after its tasks, read-only and outside the count', () => {
    const series = task('water', { title: 'Water', recurrence: 'every 2 days', due: { date: '2026-10-23' }, project_id: 'p1' } as Partial<Task>)
    const projections = [
      { id: 'proj:water:2026-10-25', seriesId: 'water', date: '2026-10-25', occurrence: '2026-10-25', title: 'Water', estimate_minutes: null, priority: 4, position: 0, project_id: 'p1' },
      { id: 'proj:water:2026-10-23', seriesId: 'water', date: '2026-10-23', occurrence: '2026-10-23', title: 'Water', estimate_minutes: null, priority: 4, position: 0, project_id: 'p1' },
    ]
    const u = shellUpcoming([...tasks, series], today, false, 'me', [{ id: 'p1', name: 'Home' }], undefined, { projections })
    expect(u.count).toBe(3)
    expect(u.tasks.map((r) => [r.id, r.date, r.projected ?? false])).toEqual([
      ['fri1', '2026-10-23', false], ['fri', '2026-10-23', false], ['water', '2026-10-23', false], ['water', '2026-10-23', true], ['water', '2026-10-25', true],
    ])
    // Its own date as `due`: a shell that does not know `projected` completes nothing with a tick.
    expect(u.tasks[4]).toEqual({ id: 'water', title: 'Water', date: '2026-10-25', due: '2026-10-25', project: 'Home', priority: 4, projected: true })
    expect(shellUpcoming([...tasks, series], today, true, 'me', [], undefined, { projections })).toEqual({ count: 3, tasks: [] })
  })
})

describe('the Inbox widget (inbox-widget D1)', () => {
  const tasks = [
    task('b', { position: 2 } as Partial<Task>),
    task('a', { position: 1, priority: 1 } as Partial<Task>),
    task('sub', { position: 1, parent_id: 'b' } as Partial<Task>),
    task('dated', { position: 0, due: { date: '2026-10-25' } }),
    task('someday', { position: 0, due: { date: '2026-10-25' }, start: null, sector: 'evening' } as Partial<Task>),
    task('filed', { position: 0, project_id: 'p1' }),
    task('in-filed', { position: 0, parent_id: 'filed' } as Partial<Task>),
    task('done', { position: 0, completed_at: NOW }),
  ]

  it('lists the app\'s Inbox in its order, each subtask after its parent, with title and priority only', () => {
    const i = shellInbox(tasks, tasks, false)
    expect(i).toEqual({
      count: 3,
      tasks: [
        { id: 'a', title: 'Task a', priority: 1 },
        { id: 'b', title: 'Task b', priority: 4 },
        { id: 'sub', title: 'Task sub', priority: 4 },
      ],
    })
  })

  it('follows the Inbox\'s Order by, subtasks staying under their parent', () => {
    expect(shellInbox(tasks, tasks, false, { display: { sortBy: 'position', sortDir: 'desc' } }).tasks.map((r) => r.id)).toEqual(['b', 'sub', 'a'])
    expect(shellInbox(tasks, tasks, false, { display: { sortBy: 'title', sortDir: 'desc' } }).tasks.map((r) => r.id)).toEqual(['b', 'sub', 'a'])
    expect(shellInbox(tasks, tasks, false, { display: { sortBy: 'priority', sortDir: 'desc' } }).tasks.map((r) => r.id)).toEqual(['a', 'b', 'sub'])
  })

  it('walks a subtask\'s parents among every stored row, also ones the widgets leave out', () => {
    // The project of "filed" is archived, so the widgets' task set drops it; its subtask is still placed.
    const open = tasks.filter((t) => t.id !== 'filed')
    expect(shellInbox(open, tasks, false).tasks.map((r) => r.id)).toEqual(['a', 'b', 'sub'])
  })

  it('at most 50 rows, the count of all', () => {
    const many = Array.from({ length: 60 }, (_, i) => task(`t${i}`, { position: i } as Partial<Task>))
    const i = shellInbox(many, many, false)
    expect(i.count).toBe(60)
    expect(i.tasks).toHaveLength(50)
    expect(i.tasks[0].id).toBe('t0')
  })

  it('a locked encrypted account publishes the count only', () => {
    expect(shellInbox(tasks, tasks, true)).toEqual({ count: 3, tasks: [] })
  })

  it('lists the current workspace\'s Inbox only, a subtask following its parent\'s workspace', () => {
    const ws = (id: string) => ({ id, name: id, default: id === 'home' }) as unknown as Workspace
    const state = (current: string): WorkspaceState => ({ current, defaultId: 'home', list: [ws('home'), ws('work')] })
    const rows = [
      task('mine', { position: 1 }),
      task('job', { position: 2, workspace_id: 'work' } as Partial<Task>),
      task('job-step', { position: 1, parent_id: 'job' } as Partial<Task>),
    ]
    expect(shellInbox(rows, rows, false, { workspaces: state('work'), projects: [] })).toEqual({
      count: 2, tasks: [{ id: 'job', title: 'Task job', priority: 4 }, { id: 'job-step', title: 'Task job-step', priority: 4 }],
    })
    expect(shellInbox(rows, rows, false, { workspaces: state('home'), projects: [] }).tasks.map((r) => r.id)).toEqual(['mine'])
    // Locked, the count is the current workspace's too.
    expect(shellInbox(rows, rows, true, { workspaces: state('home'), projects: [] })).toEqual({ count: 1, tasks: [] })
  })

  it('orders by urgency with the app\'s score, by due date without one', () => {
    const today = '2026-10-22'
    const rows = [
      task('plain', { position: 1, created_at: NOW } as Partial<Task>),
      task('p1', { position: 2, priority: 1, created_at: NOW } as Partial<Task>),
      task('soon', { position: 3, deadline: '2026-10-20', created_at: NOW } as Partial<Task>),
    ]
    const score = inboxUrgency(rows, today, 'UTC', 0)
    expect(score(rows[2])! > score(rows[1])!).toBe(true)
    const display = { sortBy: 'urgency', sortDir: 'asc' } as const
    const scoreOf = (pool: readonly Task[]) => inboxUrgency(pool, today, 'UTC', 0)
    expect(shellInbox(rows, rows, false, { display, scoreOf }).tasks.map((r) => r.id)).toEqual(['soon', 'p1', 'plain'])
    // Without a score the urgency order reads as due date, then priority (lib/views compareTasks).
    expect(shellInbox(rows, rows, false, { display }).tasks.map((r) => r.id)).toEqual(['p1', 'plain', 'soon'])
  })

  it('scores each top-level task once, and only under the urgency order', () => {
    const rows = Array.from({ length: 40 }, (_, i) => task(`t${String(i).padStart(2, '0')}`, { position: i, created_at: NOW } as Partial<Task>))
    rows.push(task('t00-step', { position: 1, parent_id: 't00', created_at: NOW } as Partial<Task>))
    const of = vi.fn((t: Task) => t.position)
    const scoreOf = vi.fn(() => of)
    const i = shellInbox(rows, rows, false, { display: { sortBy: 'urgency', sortDir: 'asc' }, scoreOf })
    expect(scoreOf).toHaveBeenCalledTimes(1)
    expect(of).toHaveBeenCalledTimes(40)
    expect(i.tasks[0].id).toBe('t39')
    shellInbox(rows, rows, false, { display: { sortBy: 'title', sortDir: 'asc' }, scoreOf })
    expect(scoreOf).toHaveBeenCalledTimes(1)
  })

  it('scores over the tasks the app holds for the current workspace', () => {
    const ws = (id: string) => ({ id, name: id, default: id === 'home' }) as unknown as Workspace
    const workspaces: WorkspaceState = { current: 'home', defaultId: 'home', list: [ws('home'), ws('work')] }
    const rows = [
      task('a', { position: 1, created_at: NOW } as Partial<Task>),
      task('b', { position: 2, created_at: NOW } as Partial<Task>),
      // A deleted dependent and one in another workspace do not make "b" a blocker.
      task('gone', { blocked_by: ['b'], deleted_at: NOW, created_at: NOW } as Partial<Task>),
      task('there', { blocked_by: ['b'], workspace_id: 'work', created_at: NOW } as Partial<Task>),
    ]
    let pool: readonly Task[] = []
    const scoreOf = (p: readonly Task[]) => { pool = p; return inboxUrgency(p, '2026-10-22', 'UTC', 0) }
    const i = shellInbox(rows, rows, false, { display: { sortBy: 'urgency', sortDir: 'asc' }, scoreOf, workspaces, projects: [] })
    expect(pool.map((t) => t.id)).toEqual(['a', 'b'])
    expect(i.tasks.map((r) => r.id)).toEqual(['a', 'b'])
  })
})

describe('the Project widget (android-project-widget D1)', () => {
  const project = (id: string, position: number, extra: Record<string, unknown> = {}) => ({ id, name: `Project ${id}`, parent_id: null, position, archived: false, deleted_at: null, ...extra })
  const projects = [
    project('work', 2),
    project('garden', 1),
    project('beds', 0, { parent_id: 'garden' }),
    project('old', 3, { archived: true }),
    project('gone', 4, { deleted_at: NOW }),
  ]
  const tasks = [
    task('plan', { project_id: 'garden', position: 2, priority: 2, due: { date: '2026-10-25', time: '09:30' } } as Partial<Task>),
    task('seeds', { project_id: 'garden', position: 1, deadline: '2026-10-30' } as Partial<Task>),
    task('measure', { project_id: 'garden', parent_id: 'plan', position: 1 } as Partial<Task>),
    task('report', { project_id: 'work', position: 1 } as Partial<Task>),
    task('inbox', { position: 0 } as Partial<Task>),
  ]

  it('lists the sidebar\'s projects in its order, each with its tasks in the project\'s order, subtasks after their parent', () => {
    expect(shellProjects(tasks, projects, false, progressMap(tasks))).toEqual([
      {
        id: 'garden', name: 'Project garden', count: 3,
        tasks: [
          { id: 'seeds', title: 'Task seeds', deadline: '2026-10-30', priority: 4 },
          { id: 'plan', title: 'Task plan', due: '2026-10-25', time: '09:30', subtasks: { done: 0, total: 1 }, priority: 2 },
          { id: 'measure', title: 'Task measure', priority: 4 },
        ],
      },
      // A child project after its parent, as the sidebar nests it; archived and trashed ones stay out.
      { id: 'beds', name: 'Project beds', count: 0, tasks: [] },
      { id: 'work', name: 'Project work', count: 1, tasks: [{ id: 'report', title: 'Task report', priority: 4 }] },
    ])
  })

  it('follows each project\'s Display options order, subtasks still after their parent (#3230)', () => {
    const displays = new Map([['garden', { sortBy: 'due' as const, sortDir: 'asc' as const }]])
    expect(shellProjects(tasks, projects, false, progressMap(tasks), displays)[0].tasks.map((x) => x.id)).toEqual(['plan', 'measure', 'seeds'])
    const desc = new Map([['garden', { sortBy: 'position' as const, sortDir: 'desc' as const }]])
    expect(shellProjects(tasks, projects, false, progressMap(tasks), desc)[0].tasks.map((x) => x.id)).toEqual(['plan', 'measure', 'seeds'])
  })

  it('caps the projects at 50 and the rows at 20, counting every open task', () => {
    const many = Array.from({ length: 60 }, (_, n) => project(`p${String(n).padStart(2, '0')}`, n))
    const rows = Array.from({ length: 25 }, (_, n) => task(`t${n}`, { project_id: 'p00', position: n } as Partial<Task>))
    const list = shellProjects(rows, many, false)
    expect(list).toHaveLength(50)
    expect(list[0].count).toBe(25)
    expect(list[0].tasks).toHaveLength(20)
  })

  it('locked: ids and counts only, no names or rows', () => {
    expect(shellProjects(tasks, projects, true)).toEqual([
      { id: 'garden', count: 3, tasks: [] },
      { id: 'beds', count: 0, tasks: [] },
      { id: 'work', count: 1, tasks: [] },
    ])
  })
})

describe('the rows\' details (widget-rows-like-app D1)', () => {
  const today = '2026-10-22'
  const tasks = [
    task('plan', { due: { date: today }, deadline: '2026-10-25', priority: 2 }),
    task('step1', { parent_id: 'plan', completed_at: NOW } as Partial<Task>),
    task('step2', { parent_id: 'plan' } as Partial<Task>),
    task('gone', { parent_id: 'plan', deleted_at: NOW } as Partial<Task>),
    task('fri', { due: { date: '2026-10-23' }, deadline: '2026-10-23' }),
    task('idea', { position: 1, deadline: '2026-11-02' } as Partial<Task>),
    task('bare', { due: { date: today } }),
  ]
  const progress = progressMap(tasks)

  it('each row carries its deadline and its subtasks done of all, only when set', () => {
    const open = tasks.filter((t) => !t.completed_at && !t.deleted_at)
    const w = shellWidget(open, today, NOW, false, null, [], progress)
    expect(w.tasks.find((r) => r.id === 'plan')).toMatchObject({ deadline: '2026-10-25', subtasks: { done: 1, total: 2 } })
    const bare = w.tasks.find((r) => r.id === 'bare')!
    expect('deadline' in bare || 'subtasks' in bare).toBe(false)
    expect(shellUpcoming(open, today, false, null, [], progress).tasks[0]).toMatchObject({ id: 'fri', deadline: '2026-10-23' })
    expect(shellInbox(open, tasks, false, { progress }).tasks.find((r) => r.id === 'idea')).toMatchObject({ deadline: '2026-11-02' })
  })

  it('a locked encrypted account publishes no details', () => {
    expect(shellWidget(tasks, today, NOW, true, null, [], progress).tasks).toEqual([])
  })

  it('without the subtasks counted, rows carry the deadline alone', () => {
    expect(shellWidget(tasks, today, NOW, false).tasks.find((r) => r.id === 'plan')).not.toHaveProperty('subtasks')
  })
})

describe('the Calendar widget (android-upcoming-calendar-widgets D1)', () => {
  const today = '2026-10-22'
  const projects = [{ id: 'old', archived: true }]
  const tasks = [
    task('a', { due: { date: '2026-10-03' } }),
    task('b', { due: { date: '2026-10-03', time: '10:00' } }),
    task('c', { due: { date: '2026-12-31' } }),
    task('span', { start: '2026-10-30', due: { date: '2026-11-02' }, span: true } as Partial<Task>),
    task('grid-start', { due: { date: '2026-09-28' } }),
    task('before', { due: { date: '2026-09-27' } }),
    task('grid-end', { due: { date: '2027-04-11' } }),
    task('after', { due: { date: '2027-04-12' } }),
    task('last', { due: { date: '2027-03-31' } }),
    task('archived', { due: { date: '2026-10-05' }, project_id: 'old' }),
    task('done', { due: { date: '2026-10-05' }, completed_at: NOW }),
  ]

  it('counts open tasks per day of the six grids (this month and the next five), a span on each of its days', () => {
    // Monday first: October 2026's grid starts on 28 September, March 2027's ends on 11 April.
    const c = shellCalendar(tasks, projects, today, false, 1, true)
    expect({ weekStart: c.weekStart, dayView: c.dayView, days: c.days }).toEqual({
      weekStart: 1, dayView: true,
      days: { '2026-09-28': 1, '2026-10-03': 2, '2026-10-30': 1, '2026-10-31': 1, '2026-11-01': 1, '2026-11-02': 1, '2026-12-31': 1, '2027-03-31': 1, '2027-04-11': 1 },
    })
  })

  it('a zoned due counts on the viewer\'s day, as Month draws it', () => {
    // 01:30 on the 4th in Tokyo is 16:30 on the 3rd in UTC, the tests' zone.
    const zoned = task('z', { due: { date: '2026-10-04', time: '01:30', tz: 'Asia/Tokyo' } } as Partial<Task>)
    expect(shellCalendar([zoned], [], today, false, 1, true).days).toEqual({ '2026-10-03': 1 })
  })

  it('locked: how to draw and open the days, no days', () => {
    expect(shellCalendar(tasks, projects, today, true, 0, false)).toEqual({ weekStart: 0, dayView: false })
  })

  // calendar-widget-titles D1: titles for this month's and next month's grids, three a day at most.
  it('lists the first titles of each day of two months, timed first, then the completed ones', () => {
    const colored = [...projects, { id: 'home', archived: false, color: '#2a6' }]
    const open = [
      task('late', { title: 'Late', due: { date: '2026-10-03' }, priority: 4 }),
      task('urgent', { title: 'Urgent', due: { date: '2026-10-03' }, priority: 1, project_id: 'home' }),
      task('nine', { title: 'Nine', due: { date: '2026-10-03', time: '09:00' } }),
      task('eight', { title: 'Eight', due: { date: '2026-10-03', time: '08:00' } }),
      task('next', { title: 'Next month', due: { date: '2026-11-20' } }),
      task('far', { title: 'Too far', due: { date: '2026-12-31' } }),
    ]
    const done = [
      task('did', { title: 'Did it', due: { date: '2026-10-01' }, completed_at: NOW }),
      task('future', { title: 'Done early', due: { date: '2026-10-25' }, completed_at: NOW }),
    ]
    const c = shellCalendar(open, colored as never, today, false, 1, true, done)
    expect(c.items?.['2026-10-03']).toEqual([{ id: 'eight', title: 'Eight' }, { id: 'nine', title: 'Nine' }, { id: 'urgent', title: 'Urgent', color: '#22AA66' }])
    expect(c.items?.['2026-11-20']).toEqual([{ id: 'next', title: 'Next month' }])
    expect(c.items?.['2026-12-31']).toBeUndefined()
    // Completed ones only up to today, after the open ones.
    expect(c.items?.['2026-10-01']).toEqual([{ id: 'did', title: 'Did it', done: true }])
    expect(c.done).toEqual({ '2026-10-01': 1 })
    expect(c.days?.['2026-10-03']).toBe(4)
    // Locked: no titles.
    expect(shellCalendar(open, colored as never, today, true, 1, true, done).items).toBeUndefined()
  })
})

describe('workspaces and labels for Quick add presets (android-quick-add-presets D1)', () => {
  const wsPersonal = { id: 'w-def', name: 'Personal', default: true } as Workspace
  const wsWork = { id: 'w-work', name: 'Work', default: false } as Workspace
  const wsState: WorkspaceState = { current: 'w-def', defaultId: 'w-def', list: [wsPersonal, wsWork] }

  it('publishes workspaces default-first and labels with workspaceId, omitting names while locked', () => {
    expect(shellWorkspaces([wsWork, wsPersonal], false)).toEqual([
      { id: 'w-def', name: 'Personal', default: true },
      { id: 'w-work', name: 'Work' },
    ])
    expect(shellWorkspaces([wsWork, wsPersonal], true)).toEqual([{ id: 'w-def' }, { id: 'w-work' }])

    const labels: Label[] = [
      { id: 'l2', name: 'urgent', workspace_id: 'w-work', deleted_at: null } as Label,
      { id: 'l1', name: 'errands', workspace_id: null, deleted_at: null } as Label,
      { id: 'l3', name: 'gone', workspace_id: null, deleted_at: NOW } as Label,
    ]
    expect(shellLabels(labels, false, wsState)).toEqual([
      { id: 'l1', name: 'errands', workspaceId: 'w-def' },
      { id: 'l2', name: 'urgent', workspaceId: 'w-work' },
    ])
    expect(shellLabels(labels, true, wsState)).toEqual([{ id: 'l1' }, { id: 'l2' }])

    const projects = [
      { id: 'p1', name: 'Home', parent_id: null, position: 1, archived: false, deleted_at: null, workspace_id: null },
      { id: 'p2', name: 'Backend', parent_id: null, position: 2, archived: false, deleted_at: null, workspace_id: 'w-work' },
    ]
    const pub = shellProjects([], projects, false, new Map(), undefined, wsState)
    expect(pub.map((p) => ({ id: p.id, workspaceId: p.workspaceId }))).toEqual([
      { id: 'p1', workspaceId: 'w-def' },
      { id: 'p2', workspaceId: 'w-work' },
    ])
  })
})

describe('habits for the Habit widget (android-habit-widget D1)', () => {
  const today = '2026-10-22'

  it('publishes active habits with today state, streak, amount progress and 28-day history, excluding graduated', () => {
    const read = task('h-read', { title: 'Read', habit: true, recurrence: 'every day', due: { date: '2026-10-23' }, position: 1 })
    const readRec1 = task(occurrenceId('h-read', '2026-10-21'), { series_id: 'h-read', occurrence_date: '2026-10-21', completed_at: NOW - 86_400_000 })
    const readRec2 = task(occurrenceId('h-read', '2026-10-22'), { series_id: 'h-read', occurrence_date: '2026-10-22', completed_at: NOW - HOUR })
    const water = task('h-water', { title: 'Water', habit: true, recurrence: 'every day', due: { date: today }, habit_amount: 8, habit_step: 2, habit_unit: 'cups', position: 2 })
    const grad = task('h-grad', { title: 'Old', habit: true, recurrence: 'every day', due: { date: today }, habit_graduated_at: NOW - HOUR, position: 3 })
    const tallies: HabitTally[] = [{ id: 't1', series_id: 'h-water', date: today, count: 4, deleted_at: null } as HabitTally]

    const list = shellHabitHistory([read, readRec1, readRec2, water, grad], tallies, today, false, 1)
    expect(list.map((h) => h.id)).toEqual(['h-read', 'h-water'])
    expect(list[0]).toMatchObject({ id: 'h-read', title: 'Read', checked: true, state: 'kept', streak: 2 })
    expect(list[0].days).toHaveLength(28)
    expect(list[0].days?.at(-1)).toEqual({ day: today, state: 'done' })
    expect(list[1]).toMatchObject({ id: 'h-water', title: 'Water', checked: false, state: 'due', amount: 4, goal: 8, step: 2, nextAmount: 6, unit: 'cups' })

    const locked = shellHabitHistory([read, readRec1, readRec2, water, grad], tallies, today, true, 1)
    expect(locked).toEqual([
      { id: 'h-read', checked: true, streak: 2 },
      { id: 'h-water', checked: false, streak: 1 },
    ])
  })

  function published(date: string, records: string[], extra: Partial<Task>, weekStart = 1) {
    const habit = task('h', { habit: true, recurrence: 'every day', due: { date: '2026-12-31' }, ...extra })
    const rows = records.map((day) => task(occurrenceId('h', day), { series_id: 'h', occurrence_date: day, completed_at: NOW }))
    return shellHabitHistory([habit, ...rows], [], date, false, weekStart)[0]
  }

  it('keeps a weekly check through the configured last day, without filling intervening history', () => {
    for (const recurrence of ['every week', 'every thursday']) {
      const row = published('2026-12-27', ['2026-12-24'], { recurrence })
      expect(row).toMatchObject({ checked: true, state: 'kept', checkedOn: '2026-12-24', cycleEnd: '2026-12-27' })
      expect(row.days?.filter(d => d.state === 'done')).toEqual([{ day: '2026-12-24', state: 'done' }])
      expect(published('2026-12-28', ['2026-12-24'], { recurrence }).checked).toBe(false)
      expect(published('2026-12-27', ['2026-12-24'], { recurrence }, 0).checked).toBe(false)
    }
  })

  it('keeps a met target but offers the next day on the way to a goal', () => {
    const target = { habit_target: 2, habit_period: 'week' } as const
    const dates = ['2026-12-22', '2026-12-24']
    expect(published('2026-12-22', dates.slice(0, 1), target)).toMatchObject({ checked: true, kept: 1, cycleEnd: '2026-12-27' })
    expect(published('2026-12-23', dates.slice(0, 1), target)).toMatchObject({ checked: false, kept: 1 })
    expect(published('2026-12-25', dates, target)).toMatchObject({ checked: true, kept: 2, checkedOn: '2026-12-24' })
    expect(published('2026-12-27', dates, target, 0)).toMatchObject({ checked: false, kept: 0 })
    expect(published('2026-12-28', dates, target)).toMatchObject({ checked: false, kept: 0 })
    expect(published('2026-12-25', dates.slice(0, 1), target).checked).toBe(false)
  })

  it('retains the first of a long month beyond the grid, then drops it on the first day of the year', () => {
    for (const extra of [{ recurrence: 'every month' }, { recurrence: 'every 1st' }, { habit_period: 'month', habit_target: 1 }] as const) {
      const row = published('2026-12-31', ['2026-12-01'], extra)
      expect(row).toMatchObject({ checked: true, checkedOn: '2026-12-01', cycleEnd: '2026-12-31' })
      expect(row.days).toHaveLength(28)
      expect(published('2027-01-01', ['2026-12-01'], extra).checked).toBe(false)
    }
  })

  it('preserves a tiny check beyond the history window without disclosing it while locked', () => {
    const habit = task('h', { habit: true, recurrence: 'every month', due: { date: '2027-01-01' } })
    const record = task(occurrenceId('h', '2026-12-01'), { series_id: 'h', occurrence_date: '2026-12-01', completed_at: NOW, tiny: true })
    const publish = (locked: boolean) => shellHabitHistory([habit, record], [], '2026-12-31', locked)[0]
    expect(publish(false)).toMatchObject({ checkedOn: '2026-12-01', checkedTiny: true })
    expect(publish(true)).toEqual({ id: 'h', checked: true, streak: expect.any(Number) })
  })

  it('respects the anchor for intervals and ignores skips, corrections and future records', () => {
    const due = { date: '2027-01-07' }
    expect(published('2027-01-03', ['2026-12-24'], { recurrence: 'every 2 weeks', due })).toMatchObject({
      checked: true, cycleEnd: '2027-01-03', checkedOn: '2026-12-24',
    })
    expect(published('2027-01-04', ['2026-12-24'], { recurrence: 'every 2 weeks', due }).checked).toBe(false)
    expect(published('2026-12-26', ['2026-12-25'], { recurrence: 'every 3 days' })).toMatchObject({
      checked: true, cycleEnd: '2026-12-27',
    })
    expect(published('2026-12-28', ['2026-12-25'], { recurrence: 'every 3 days' }).checked).toBe(false)
    expect(published('2026-12-31', ['2026-01-01'], { recurrence: 'every year' }).checked).toBe(true)
    expect(published('2026-12-25', ['2026-12-26'], { recurrence: 'every week' }).checked).toBe(false)
    const series = task('h', { habit: true, recurrence: 'every week', due })
    const record = task(occurrenceId('h', '2026-12-24'), { series_id: 'h', occurrence_date: '2026-12-24', completed_at: NOW })
    for (const change of [{ skipped: true }, { deleted_at: NOW }, { completed_at: null }]) {
      expect(shellHabitHistory([series, { ...record, ...change }], [], '2026-12-25', false)[0].checked).toBe(false)
    }
    const [locked] = shellHabitHistory([series, record], [], '2026-12-25', true)
    expect(locked).toEqual({ id: 'h', checked: true, streak: expect.any(Number) })
  })

  it('does not present an avoidance habit as a check-in', () => {
    expect(published('2026-12-25', [], { habit_mode: 'avoid' })).toBeUndefined()
  })

  it('keeps daily, amount and several scheduled days independent', () => {
    for (const recurrence of ['every day', 'every weekday', 'every thursday, friday', 'every 24th, 25th']) {
      expect(published('2026-12-25', ['2026-12-24'], { recurrence }).checked).toBe(false)
    }
    expect(published('2026-12-25', ['2026-12-24'], { recurrence: 'every week', habit_amount: 3 }).checked).toBe(false)
  })
})

describe('external links in a shell', () => {
  afterEach(() => { delete (window as { opentodoShell?: OpenTodoShell }).opentodoShell })

  function click(href: string, target = '') {
    const a = document.createElement('a')
    a.href = href
    if (target) a.target = target
    document.body.append(a)
    // Record whether the shell handled the click, then stop the default: a link left to
    // happy-dom would really load the address, and its network error lands after the test.
    let handled = false
    const settle = (ev: Event) => { handled = ev.defaultPrevented; ev.preventDefault() }
    window.addEventListener('click', settle)
    const e = new MouseEvent('click', { bubbles: true, cancelable: true })
    a.dispatchEvent(e)
    window.removeEventListener('click', settle)
    a.remove()
    return handled
  }

  it('a browser keeps its links: nothing is intercepted', () => {
    const off = installShellLinks(document)
    expect(click('https://maps.example/x', '_blank')).toBe(false)
    off()
  })

  it('a shell with links opens other origins and new-window links in the system browser', () => {
    const openExternal = vi.fn()
    window.opentodoShell = { bridge: 1, platform: 'android', app: '0.10.0', capabilities: ['links'], openExternal }
    const off = installShellLinks(document)
    expect(click('https://maps.example/x')).toBe(true)
    expect(openExternal).toHaveBeenCalledWith('https://maps.example/x')
    expect(click('/inbox')).toBe(false)
    expect(window.open('https://sso.example/login', '_blank')).toBeNull()
    expect(openExternal).toHaveBeenCalledWith('https://sso.example/login')
    off()
  })
})

// widget-saved-view (GitHub issue #3272): saved list views for the Project widget.
describe('the Project widget\'s saved views (widget-saved-view)', () => {
  const view = (id: string, query: string, position: number, extra: Partial<View> = {}) =>
    ({ id, name: `View ${id}`, query, kind: 'list', position, created_at: 0, deleted_at: null, panels: [], ...extra }) as unknown as View
  const label = { id: 'l-today', name: 'today', color: '#000', position: 0, created_at: 0, deleted_at: null } as unknown as Label
  const tasks = [
    task('picked', { labels: ['l-today'], priority: 1 } as Partial<Task>),
    task('other', { labels: [] } as Partial<Task>),
    task('done', { labels: ['l-today'], completed_at: NOW } as Partial<Task>),
  ]
  const ctx = { today: '2026-10-22', labels: [label], projects: [] as Project[] }

  it('lists list views in the sidebar\'s order with their open matches; dashboards, deleted and broken views are left out', () => {
    const views = [view('b', '@today', 1), view('a', 'p1', 0), view('dash', '', 2, { kind: 'dashboard' }), view('gone', '@today', 3, { deleted_at: NOW }), view('bad', '((', 4)]
    const out = shellViews(tasks, views, ctx, false)
    expect(out.map((v) => [v.id, v.name, v.count, v.tasks.map((x) => x.id)])).toEqual([['a', 'View a', 1, ['picked']], ['b', 'View b', 1, ['picked']]])
  })

  it('the Today widget leads with the saved view Today also shows (today-also-shows)', () => {
    const dated = task('dated', { due: { date: '2026-10-22' } } as Partial<Task>)
    const undated = task('undated')
    const w = shellWidget([dated, undated], '2026-10-22', NOW, false, null, [], undefined, [undated, dated])
    expect([w.count, w.tasks.map((x) => x.id)]).toEqual([2, ['undated', 'dated']])
  })

  it('locked: ids and counts only', () => {
    expect(shellViews(tasks, [view('b', '@today', 0)], ctx, true)).toEqual([{ id: 'b', count: 1, tasks: [] }])
  })

  it('names each row\'s project, since a view mixes them (widget-view-project, #3586)', () => {
    const home = { id: 'p-home', name: 'Home', position: 0, created_at: 0, deleted_at: null } as unknown as Project
    const rows = [task('in-home', { labels: ['l-today'], project_id: 'p-home' } as Partial<Task>), task('loose', { labels: ['l-today'] } as Partial<Task>)]
    const [out] = shellViews(rows, [view('b', '@today', 0)], { ...ctx, projects: [home] }, false)
    expect(Object.fromEntries(out.tasks.map((x) => [x.id, x.project ?? null]))).toEqual({ 'in-home': 'Home', loose: null })
  })
})
