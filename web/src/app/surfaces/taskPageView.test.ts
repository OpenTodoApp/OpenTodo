// The `task-page` view (native-task-page D1): the native task page's base, its web rows, its
// subtasks with their circles, and nothing to change for a done task or a read-only project.
import { describe, expect, it } from 'vitest'
import { validate } from '../../generated/bridgeSchema'
import type { Label, Project, Task } from '../../lib/types'
import { notesAreNative, taskPageView, type TaskPageInput } from './taskPageView'

const TODAY = '2026-10-22'
const task = (over: Partial<Task> = {}): Task =>
  ({ id: 't1', title: 'Get three quotes', description: 'Ask Marco.', priority: 2, due: { date: TODAY }, completed_at: null, deleted_at: null, project_id: 'p1', labels: ['l1'], ...over }) as Task
const home = { id: 'p1', name: 'Home', color: '#64748b' } as Project
const label = { id: 'l1', name: 'calls', color: '#2563eb' } as Label
const sub = (id: string, done = false) => ({ id, title: `Sub ${id}`, priority: 4, completed_at: done ? 1 : null, deleted_at: null, parent_id: 't1' }) as Task
const input = (over: Partial<TaskPageInput> = {}): TaskPageInput =>
  ({ today: TODAY, project: home, labels: [label], subtasks: [sub('s1', true), sub('s2')], reminders: 1, comments: 3, attachments: 2, ...over })

describe('taskPageView', () => {
  it('gives the base of the task page in the contract, the sheet\u2019s picks and the web rows', () => {
    const v = taskPageView(task(), input())
    expect(validate('ShellTaskPage', v)).toBeNull()
    expect(v).toMatchObject({ id: 't1', title: 'Get three quotes', notes: 'Ask Marco.', notesNative: true, route: '/task/t1', priority: 2, when: 'Today' })
    expect(v.picks.find((p) => p.selected)?.id).toBe('today')
    expect(v.schedule.map((r) => [r.id, r.value])).toEqual([['reminders', '1 reminder'], ['repeat', 'Doesn’t repeat']])
    expect(v.schedule[0].action?.task).toEqual({ action: 'page', ids: [], route: '/task/t1' })
    expect(v.details.map((r) => r.id)).toEqual(['project', 'priority', 'labels'])
    expect(v.details[2].action?.task).toEqual({ action: 'sheet', ids: ['t1'], sheet: 'labels' })
    expect(v.labels).toEqual([{ name: 'calls', color: '#3b82f6' }])
    expect(v.more.map((r) => [r.id, r.value])).toEqual([['attachments', '2'], ['activity', '3 comments'], ['all', '']])
    expect(v.words.progress).toBe('1 of 2')
  })

  it('offers Repeat as a menu of the task panel\u2019s presets, Doesn\u2019t repeat and Custom\u2026 (native-repeat D1)', () => {
    const repeat = (t: Task) => taskPageView(t, input()).schedule.find((r) => r.id === 'repeat')!
    const none = repeat(task({ due: { date: '2026-10-22' } }))
    expect(none.action).toBeUndefined()
    expect(none.choices?.map((c) => [c.id, c.label, c.selected ?? false])).toEqual([
      ['repeat:daily', 'Every day', false], ['repeat:weekdays', 'Every weekday', false], ['repeat:weekly', 'Every week on Thursday', false],
      ['repeat:monthly', 'Every month on day 22', false], ['repeat:yearly', expect.stringContaining('Every year on'), false],
      ['repeat:none', 'Doesn\u2019t repeat', true], ['repeat:custom', 'Custom\u2026', false],
    ])
    expect(none.choices?.[2].task).toEqual({ action: 'repeat', ids: ['t1'], rule: 'every thursday' })
    expect(none.choices?.[5].task).toEqual({ action: 'repeat', ids: ['t1'] })
    expect(none.choices?.[6].task).toEqual({ action: 'page', ids: [], route: '/task/t1' })
    expect(repeat(task({ recurrence: 'every day' })).choices?.find((c) => c.selected)?.id).toBe('repeat:daily')
    expect(repeat(task({ recurrence: 'every 3 days' })).choices?.find((c) => c.selected)?.id).toBe('repeat:custom')
    expect(validate('ShellTaskPage', taskPageView(task(), input()))).toBeNull()
  })

  it('offers Reminder as a menu of the presets, a reminder the task has checked and removed when picked again (native-reminders D1)', () => {
    const reminders = (t: Task, list: TaskPageInput['reminderList']) => taskPageView(t, input({ reminderList: list })).schedule.find((r) => r.id === 'reminders')!
    const none = reminders(task(), [])
    expect(none.action).toBeUndefined()
    expect(none.choices?.map((c) => [c.id, c.selected ?? false])).toEqual([
      ['remind:relative:0', false], ['remind:relative:-10', false], ['remind:relative:-30', false], ['remind:relative:-60', false], ['remind:relative:-1440', false], ['remind:custom', false],
    ])
    expect(none.choices?.[3].task).toEqual({ action: 'remind', ids: ['t1'], offset: -60 })
    expect(none.choices?.[5].task).toEqual({ action: 'page', ids: [], route: '/task/t1' })
    const some = reminders(task({ deadline: '2026-10-30' }), [{ id: 'r1', kind: 'relative', offset_minutes: -30 }])
    expect(some.choices?.find((c) => c.selected)).toMatchObject({ id: 'remind:relative:-30', task: { action: 'unremind', ids: ['t1'], reminder: 'r1' } })
    expect(some.choices?.find((c) => c.id === 'remind:deadline:-1440')?.task).toEqual({ action: 'remind', ids: ['t1'], offset: -1440, from: 'deadline' })
    expect(some.choices).toHaveLength(8)
    expect(validate('ShellTaskPage', taskPageView(task({ deadline: '2026-10-30' }), input({ reminderList: [] })))).toBeNull()
    // Without the list the row still opens the web page.
    expect(taskPageView(task(), input()).schedule[0].action?.task).toEqual({ action: 'page', ids: [], route: '/task/t1' })
  })

  it('lets each subtask be ticked or reopened', () => {
    const v = taskPageView(task(), input())
    expect(v.subtasks.map((s) => [s.id, s.done, s.toggle?.action])).toEqual([['s1', true, 'reopen'], ['s2', false, 'complete']])
    expect(v.subtasks[1].route).toBe('/task/s2')
  })

  it('changes nothing in a project shared read-only, and no date or notes for a done task', () => {
    const ro = taskPageView(task(), input({ readOnly: true }))
    expect(validate('ShellTaskPage', ro)).toBeNull()
    expect(ro.readOnly).toBe(true)
    expect(ro.picks).toEqual([])
    expect(ro.notesNative).toBe(false)
    expect(ro.details.every((r) => !r.action && !r.choices)).toBe(true)
    expect(ro.subtasks.every((s) => !s.toggle)).toBe(true)
    expect(ro.menu.map((m) => m.id)).toEqual(['more'])
    const done = taskPageView(task({ completed_at: 5 }), input())
    expect(done.done).toBe(true)
    expect(done.picks).toEqual([])
    expect(done.notesNative).toBe(false)
  })

  it('keeps notes with drawings, tables or pictures in the web editor', () => {
    expect(notesAreNative('Plain **bold** and a [link](https://x.y)\n- a list')).toBe(true)
    expect(notesAreNative('```drawing\n{}\n```')).toBe(false)
    expect(notesAreNative('| a | b |\n|---|---|')).toBe(false)
    expect(notesAreNative('![photo](att:1)')).toBe(false)
  })
})
