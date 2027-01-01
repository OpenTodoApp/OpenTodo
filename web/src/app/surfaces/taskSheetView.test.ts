// The `task-sheet` view (native-task-sheet D1): the iPhone's quick sheet for one task, its date
// picks with the current one selected, its project and priority rows, and nothing to change for
// a done task or one in a project shared read-only.
import { describe, expect, it } from 'vitest'
import type { ResolvedDateTime } from '../../lib/dates'
import type { Project, Task } from '../../lib/types'
import { taskSheetView } from './taskSheetView'

const TODAY = '2026-10-22'
const task = (over: Partial<Task> = {}): Task =>
  ({ id: 't1', title: 'Call the dentist', priority: 4, due: null, completed_at: null, deleted_at: null, project_id: null, ...over }) as Task
const home = { id: 'p1', name: 'Home', color: '#64748b' } as Project

describe('taskSheetView', () => {
  it('offers Today, Tomorrow, Next week and No date, with the task\u2019s own day selected', () => {
    const v = taskSheetView(task({ due: { date: '2026-10-23' } }), { today: TODAY })
    expect(v.picks.map((p) => [p.id, p.selected ?? false])).toEqual([['today', false], ['tomorrow', true], ['next-week', false], ['no-date', false]])
    expect(v.picks[0].task).toEqual({ action: 'reschedule', ids: ['t1'], date: TODAY })
    expect(v.picks[3].task).toEqual({ action: 'clear-date', ids: ['t1'] })
    expect(v.choose?.task).toEqual({ action: 'sheet', ids: ['t1'], sheet: 'date' })
    expect(v).toMatchObject({ id: 't1', title: 'Call the dentist', done: false, route: '/task/t1', when: 'Tomorrow' })
  })

  it('selects No date for a task without one', () => {
    const v = taskSheetView(task(), { today: TODAY })
    expect(v.picks.find((p) => p.selected)?.id).toBe('no-date')
    expect(v.when).toBe('No date')
  })

  it('shows the project with its colour and moves through the web picker; priority as choices', () => {
    const v = taskSheetView(task({ priority: 2 }), { today: TODAY, project: home })
    const [project, priority] = v.rows
    expect(project).toMatchObject({ id: 'project', value: 'Home', color: '#64748b', action: { task: { action: 'sheet', sheet: 'move' } } })
    expect(priority.choices?.map((c) => [c.id, c.selected ?? false])).toEqual([['priority:1', false], ['priority:2', true], ['priority:3', false], ['priority:4', false]])
    expect(priority.choices?.[0].task).toEqual({ action: 'priority', ids: ['t1'], priority: 1 })
    expect(taskSheetView(task(), { today: TODAY }).rows[0].value).toBe('Inbox')
  })

  it('offers no change for a project shared read-only, nor for a done task', () => {
    for (const v of [taskSheetView(task(), { today: TODAY, project: home, readOnly: true }), taskSheetView(task({ completed_at: 5 }), { today: TODAY })]) {
      expect(v.picks).toEqual([])
      expect(v.choose).toBeUndefined()
      expect(v.rows.every((r) => !r.action && !r.choices)).toBe(true)
    }
    expect(taskSheetView(task(), { today: TODAY, readOnly: true }).readOnly).toBe(true)
    expect(taskSheetView(task({ completed_at: 5 }), { today: TODAY }).done).toBe(true)
  })

  it('offers a month calendar to a shell that has one (native-day-picker D1), with the task\u2019s day and the week start', () => {
    const v = taskSheetView(task({ due: { date: '2026-10-29' } }), { today: TODAY, dayPicker: true, dateTime: { weekStart: 0 } as ResolvedDateTime })
    expect(v.dayPicker).toEqual({
      day: '2026-10-29', weekStart: 0, label: 'Choose a date',
      task: { action: 'reschedule', ids: ['t1'] },
      more: { id: 'more', label: 'More options', icon: 'ellipsis', task: { action: 'sheet', ids: ['t1'], sheet: 'date' } },
    })
    expect(taskSheetView(task(), { today: TODAY, dayPicker: true }).dayPicker).toMatchObject({ weekStart: 1 })
    expect(taskSheetView(task(), { today: TODAY, dayPicker: true }).dayPicker?.day).toBeUndefined()
  })

  it('offers no calendar without the capability, nor for a task that cannot change', () => {
    expect(taskSheetView(task(), { today: TODAY }).dayPicker).toBeUndefined()
    expect(taskSheetView(task({ completed_at: 5 }), { today: TODAY, dayPicker: true }).dayPicker).toBeUndefined()
    expect(taskSheetView(task(), { today: TODAY, dayPicker: true, readOnly: true }).dayPicker).toBeUndefined()
  })
})
