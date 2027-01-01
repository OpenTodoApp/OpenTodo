// The Projects tab as a native list (native-projects D1): one card per top-level project with the
// web card's numbers, the places whose feature is on, New project and the header's menu.
import { describe, expect, it } from 'vitest'
import { validate } from '../../generated/bridgeSchema'
import type { Project, Task } from '../../lib/types'
import { projectsView } from './projectsView'

const project = (id: string, over: Partial<Project> = {}) => ({ id, name: id, color: '#d97706', parent_id: null, position: 1, deleted_at: null, archived: false, ...over }) as Project
const task = (id: string, projectId: string, over: Partial<Task> = {}) => ({ id, title: id, project_id: projectId, parent_id: null, completed_at: null, deleted_at: null, due: null, ...over }) as Task

describe('projectsView', () => {
  it('draws each top-level project as the web card does', () => {
    const projects = [project('Home'), project('Kitchen', { parent_id: 'Home' }), project('Groceries', { position: 2 })]
    const tasks = [task('Get quotes', 'Kitchen', { due: { date: '2026-10-22' } }), task('Paint', 'Home')]
    const summaries = new Map([['Home', { open: 7, done: 2 }], ['Groceries', { open: 5, done: 0, area: true }]])
    const v = projectsView({ projects, tasks, summaries, favourite: (id) => id === 'Home', places: [{ id: 'notes', label: 'Notes', icon: 'notebook-pen', route: { view: 'notes' } }] })
    expect(validate('ShellListView', v)).toBeNull()
    expect(v.sections).toEqual([])
    expect(v.projects?.map((c) => [c.name, c.count, c.done, c.total, c.next])).toEqual([
      ['Home', '2 of 9', 2, 9, 'Get quotes'],
      ['Groceries', '5 open tasks', undefined, undefined, undefined],
    ])
    expect(v.projects?.[0]).toMatchObject({ route: '/project/Home', favourite: true, mark: '#f97316' })
    expect(v.projects?.[0].menu.map((m) => m.project)).toEqual([{ action: 'favourite', id: 'Home', on: false }, { action: 'archive', id: 'Home' }])
    expect(v.projects?.[1].menu[0].project).toEqual({ action: 'favourite', id: 'Groceries', on: true })
    expect(v.places).toEqual([{ id: 'notes', label: 'Notes', icon: 'notebook-pen', route: '/notes' }])
    expect(v.create?.label).toBe('New project')
    expect(v.projectMenu?.map((m) => m.project.action)).toEqual(['template', 'archived'])
  })

  it('says so when there is no project yet, and gives the title alone while locked', () => {
    const empty = projectsView({ projects: [], tasks: [], summaries: new Map(), favourite: () => false, places: [] })
    expect(empty.empty?.title).toBe('No projects yet')
    const locked = projectsView({ projects: [project('Home')], tasks: [], summaries: new Map(), favourite: () => false, places: [], locked: true })
    expect(locked).toMatchObject({ locked: true, title: 'Projects' })
    expect(locked.projects).toBeUndefined()
  })
})
