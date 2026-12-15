// The `find` query (app-intents-engine task 1.1): open tasks by text, project and due day,
// at most 20, by due day then title; a locked account reads nothing.
import { describe, expect, it } from 'vitest'
import { validate } from '../../generated/bridgeSchema'
import type { Project, Task } from '../../lib/types'
import { FIND_MAX, findTasks } from './findQuery'

const project = (id: string, name: string, over: Partial<Project> = {}): Project =>
  ({ id, name, color: '#2563eb', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null, ...over }) as Project
const task = (id: string, title: string, over: Partial<Task> = {}): Task =>
  ({ id, title, project_id: null, parent_id: null, due: null, labels: [], completed_at: null, deleted_at: null, ...over }) as unknown as Task

const projects = [project('home', 'Home'), project('work', 'Work'), project('old', 'Old', { archived: true })]
const tasks = [
  task('t1', 'Call the plumber', { project_id: 'home', due: { date: '2026-12-16' } }),
  task('t2', 'Call Anna', { project_id: 'work', due: { date: '2026-12-15' } }),
  task('t3', 'Café order', { project_id: 'work' }),
  task('t4', 'Call the bank', { completed_at: 1 }),
  task('t5', 'Call the vet', { deleted_at: 1 }),
  task('t6', 'Call archived', { project_id: 'old' }),
  task('t7', 'Inbox call'),
]

describe('findTasks', () => {
  it('finds open tasks whose title holds the words, by due day then title, undated last', () => {
    const r = findTasks({ text: 'call' }, tasks, projects, false)
    expect(r.tasks.map((t) => t.id)).toEqual(['t2', 't1', 't7'])
    expect(r.tasks[0]).toEqual({ id: 't2', title: 'Call Anna', project: 'Work', due: '2026-12-15' })
    expect(r.tasks[2]).toEqual({ id: 't7', title: 'Inbox call' })
    expect(validate('ShellFound', r)).toBeNull()
  })

  it('ignores case and accents', () => {
    expect(findTasks({ text: 'CAFE' }, tasks, projects, false).tasks.map((t) => t.id)).toEqual(['t3'])
  })

  it('narrows by project name and by due day', () => {
    expect(findTasks({ project: 'wor' }, tasks, projects, false).tasks.map((t) => t.id)).toEqual(['t2', 't3'])
    expect(findTasks({ due: '2026-12-16' }, tasks, projects, false).tasks.map((t) => t.id)).toEqual(['t1'])
    expect(findTasks({ text: 'call', project: 'home' }, tasks, projects, false).tasks.map((t) => t.id)).toEqual(['t1'])
  })

  it('finds nothing for an empty query', () => {
    expect(findTasks({}, tasks, projects, false)).toEqual({ tasks: [] })
    expect(findTasks({ text: '  ' }, tasks, projects, false)).toEqual({ tasks: [] })
  })

  it('answers at most 20', () => {
    const many = Array.from({ length: 30 }, (_, i) => task(`m${i}`, `Task ${String(i).padStart(2, '0')}`))
    const r = findTasks({ text: 'task' }, many, projects, false)
    expect(r.tasks).toHaveLength(FIND_MAX)
    expect(validate('ShellFound', r)).toBeNull()
  })

  it('reads nothing on a locked account', () => {
    const r = findTasks({ text: 'call' }, tasks, projects, true)
    expect(r).toEqual({ tasks: [], locked: true })
    expect(validate('ShellFound', r)).toBeNull()
  })
})
