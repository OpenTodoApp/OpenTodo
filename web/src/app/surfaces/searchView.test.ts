// The `search` view (native-search task 1.2): tasks by title and notes as native rows, open
// first, then projects and labels; nothing for an empty text; a locked account reads nothing.
import { describe, expect, it } from 'vitest'
import { validate } from '../../generated/bridgeSchema'
import type { Label, Project, Task } from '../../lib/types'
import type { RowInput } from './listParts'
import { SEARCH_TASKS, searchView } from './searchView'

const project = (id: string, name: string, over: Partial<Project> = {}): Project =>
  ({ id, name, color: 'blue', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null, ...over }) as Project
const label = (id: string, name: string): Label => ({ id, name, color: 'green', position: 0, created_at: 1, deleted_at: null }) as Label
const task = (id: string, title: string, over: Partial<Task> = {}): Task =>
  ({ id, title, project_id: null, parent_id: null, due: null, labels: [], priority: 4, completed_at: null, deleted_at: null, ...over }) as unknown as Task

const projects = [project('home', 'Home renovation'), project('work', 'Work'), project('old', 'Old quotes', { archived: true })]
const labels = [label('l1', 'quick')]
const tasks = [
  task('t1', 'Get three quotes for the kitchen', { project_id: 'home', due: { date: '2026-12-31' } }),
  task('t2', 'Quotes from last year', { completed_at: 1 }),
  task('t3', 'Call the builder', { description: 'Ask for the quote by Friday' }),
  task('t4', 'Quote for the roof', { deleted_at: 1 }),
  task('t5', 'Quote archived', { project_id: 'old' }),
  task('t6', 'Quote the tiles'),
]
const input: RowInput = { today: '2026-12-30', projectMap: new Map(projects.map((p) => [p.id, p])), labelMap: new Map(labels.map((l) => [l.id, l])), progress: new Map() }

describe('searchView', () => {
  it('lists open tasks first, closer matches first, then done ones; notes match too', () => {
    const r = searchView('quot', tasks, projects, labels, input, false)
    expect(r.tasks.map((t) => t.id)).toEqual(['t1', 't6', 't3', 't2'])
    expect(r.tasks[0]).toMatchObject({ title: 'Get three quotes for the kitchen', route: '/task/t1', done: false })
    expect(r.tasks[0]!.facts.some((f) => f.kind === 'project' && f.text === 'Home renovation')).toBe(true)
    expect(r.tasks[3]).toMatchObject({ id: 't2', done: true })
    expect(validate('ShellSearchResults', r)).toBeNull()
  })

  it('lists matching projects and labels, never archived ones', () => {
    const r = searchView('qu', tasks, projects, labels, input, false)
    expect(r.places).toEqual([{ kind: 'label', name: 'quick', route: '/label/l1', color: expect.stringMatching(/^#/) }])
    expect(searchView('home', tasks, projects, labels, input, false).places).toEqual([{ kind: 'project', name: 'Home renovation', route: '/project/home', color: expect.stringMatching(/^#/) }])
  })

  it('ignores case and accents', () => {
    expect(searchView('QUÔTES', tasks, projects, labels, input, false).tasks.map((t) => t.id)).toContain('t1')
  })

  it('answers nothing for an empty text and only `locked` on a locked account', () => {
    expect(searchView('  ', tasks, projects, labels, input, false)).toMatchObject({ tasks: [], places: [] })
    const locked = searchView('quot', tasks, projects, labels, input, true)
    expect(locked).toMatchObject({ tasks: [], places: [], locked: true })
    expect(validate('ShellSearchResults', locked)).toBeNull()
  })

  it('carries at most the contract bound of rows', () => {
    const many = Array.from({ length: 50 }, (_, i) => task(`m${i}`, `Quote ${i}`))
    expect(searchView('quote', many, projects, labels, input, false).tasks).toHaveLength(SEARCH_TASKS)
  })
})
