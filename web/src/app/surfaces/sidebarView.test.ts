// The `sidebar` view (native-tablet-android task 1.2): the web sidebar's entries as data, in its
// order, with its counts and folds; a folded parent hides its children; a locked encrypted
// account gives the destinations and their counts only.
import { describe, expect, it } from 'vitest'
import { buildProjectTree } from '../../lib/projects'
import type { Label, Project, View } from '../../lib/types'
import { sidebarView, type SidebarInput } from './sidebarView'
import { workspaceOfSwitchPath, workspaceSwitchPath } from '../workspaceNav'

const project = (id: string, name: string, parent: string | null = null, position = 0): Project =>
  ({ id, name, color: '#2563eb', position, archived: false, parent_id: parent, created_at: 1, deleted_at: null }) as Project
const label = (id: string, name: string): Label => ({ id, name, color: '#16a34a' }) as Label
const view = (id: string, name: string): View => ({ id, name }) as View

function input(over: Partial<SidebarInput> = {}): SidebarInput {
  const projects = [project('home', 'Home', null, 0), project('garden', 'Garden', 'home', 0), project('work', 'Work', null, 1)]
  return {
    primary: [
      { id: 'inbox', route: { view: 'inbox' }, label: 'Inbox', icon: 'inbox', count: 3 },
      { id: 'today', route: { view: 'today' }, label: 'Today', icon: 'calendar-check', count: 1 },
      { id: 'upcoming', route: { view: 'upcoming' }, label: 'Upcoming', icon: 'calendar-days' },
    ],
    more: [{ id: 'completed', route: { view: 'completed' }, label: 'Completed', icon: 'circle-check-big' }],
    favourites: [{ kind: 'project', id: 'work', item: projects[2] }],
    tree: buildProjectTree(projects),
    collapsed: new Set(),
    projectCounts: new Map([['home', 2], ['garden', 1], ['work', 4]]),
    labels: [label('l1', 'Errands')],
    labelCounts: new Map([['l1', 5]]),
    views: [view('v1', 'Quick wins')],
    viewCounts: new Map([['v1', { ok: true, count: 7 }]]),
    open: { more: false, projects: true, labels: false, filters: true },
    route: '/today',
    locked: false,
    ...over,
  }
}

describe('sidebarView', () => {
  it('lists the destinations, then More, Favourites, Projects, Labels and Views in the sidebar order', () => {
    const v = sidebarView(input())
    expect(v.destinations.map((d) => d.title)).toEqual(['Inbox', 'Today', 'Upcoming'])
    expect(v.destinations[0]).toMatchObject({ route: '/', count: 3, icon: 'inbox' })
    expect(v.destinations[0].a11y).toMatch(/^Inbox, 3 open tasks$/)
    expect(v.groups.map((g) => [g.id, g.folded])).toEqual([['more', true], ['favourites', undefined], ['projects', false], ['labels', true], ['filters', false]])
    expect(v.groups[2].entries.map((e) => [e.title, e.depth ?? 0, e.folded])).toEqual([['Home', 0, false], ['Garden', 1, undefined], ['Work', 0, undefined]])
    expect(v.groups[1].entries[0]).toMatchObject({ title: 'Work', count: 4, hue: expect.any(String) })
    expect(v.groups[4].entries[0]).toMatchObject({ title: 'Quick wins', count: 7 })
    expect(v.selected).toBe('/today')
    expect(v.menu.map((m) => m.id)).toEqual(['projects', 'labels', 'settings'])
  })

  it('leaves out the children of a folded parent, which keeps its rolled-up count', () => {
    const v = sidebarView(input({ collapsed: new Set(['home']), projectCounts: new Map([['home', 3], ['work', 4]]) }))
    const projects = v.groups.find((g) => g.id === 'projects')!.entries
    expect(projects.map((e) => e.title)).toEqual(['Home', 'Work'])
    expect(projects[0]).toMatchObject({ folded: true, count: 3 })
  })

  it('gives a locked encrypted account its destinations and counts, and no names', () => {
    const v = sidebarView(input({ locked: true }))
    expect(v.locked).toBe(true)
    expect(v.groups).toEqual([])
    expect(v.destinations.map((d) => d.count)).toEqual([3, 1, undefined])
    expect(JSON.stringify(v)).not.toMatch(/Home|Work|Errands|Quick wins/)
  })

  it('carries the sync line only while the sync needs attention, locked or not (native-sidebar-sync)', () => {
    expect(sidebarView(input()).status).toBeUndefined()
    expect(sidebarView(input({ sync: null })).status).toBeUndefined()
    const sync = { severity: 'warning' as const, text: 'Offline · 2 pending', name: 'Offline · 2 pending. Last synced 10:02' }
    expect(sidebarView(input({ sync })).status).toEqual({ severity: 'warning', text: 'Offline · 2 pending', a11y: 'Offline · 2 pending. Last synced 10:02' })
    expect(sidebarView(input({ locked: true, sync: { severity: 'error', text: 'Locked', name: 'Locked. Unlock it' } })).status).toMatchObject({ severity: 'error', text: 'Locked' })
  })

  it('marks no entry when the route is not in the sidebar', () => {
    expect(sidebarView(input({ route: '/task/t1' })).selected).toBeUndefined()
    expect(sidebarView(input({ route: '/project/garden' })).selected).toBe('/project/garden')
  })

  it('leaves out an empty Favourites, Labels and Views group, as the web sidebar does', () => {
    const v = sidebarView(input({ favourites: [], labels: [], views: [], more: [] }))
    expect(v.groups.map((g) => g.id)).toEqual(['projects'])
  })

  it('lists the other workspaces first, under the current one, then Manage workspaces (#3537, #4125)', () => {
    const list = [{ id: 'w1', name: 'Personal', color: '', default: true }, { id: 'w2', name: 'Family', color: '#16a34a', default: false }]
    // One workspace: the group still names it and leads to Manage workspaces, where another is made (#4125).
    const one = sidebarView(input({ workspaces: { list: list.slice(0, 1), current: 'w1', all: false } })).groups[0]
    expect(one).toMatchObject({ id: 'workspaces', title: 'Workspace: Personal' })
    expect(one.entries.map((e) => [e.title, e.route])).toEqual([['Manage workspaces', '/settings/workspaces']])
    const v = sidebarView(input({ workspaces: { list, current: 'w1', all: false } }))
    expect(v.groups[0]).toMatchObject({ id: 'workspaces', title: 'Workspace: Personal' })
    expect(v.groups[0].folded).toBeUndefined()
    expect(v.groups[0].entries.map((e) => [e.title, e.route, e.icon ?? e.hue])).toEqual([
      ['All workspaces', '/workspaces/*', 'layers'], ['Family', '/workspaces/w2', expect.stringMatching(/^#/)], ['Manage workspaces', '/settings/workspaces', 'settings']])
    const all = sidebarView(input({ workspaces: { list, current: 'w1', all: true } }))
    expect(all.groups[0].title).toBe('Workspace: All workspaces')
    expect(all.groups[0].entries.map((e) => [e.title, e.icon ?? 'hue'])).toEqual([['Personal', 'circle'], ['Family', 'hue'], ['Manage workspaces', 'settings']])
    expect(sidebarView(input({ locked: true, workspaces: { list, current: 'w1', all: false } })).groups).toEqual([])
  })

  it('reads back the workspace a switch route names, and nothing else', () => {
    expect(workspaceOfSwitchPath(workspaceSwitchPath('a b'))).toBe('a b')
    expect(workspaceOfSwitchPath(workspaceSwitchPath('*'))).toBe('*')
    expect(workspaceOfSwitchPath('/workspaces/w1/activity')).toBeNull()
    expect(workspaceOfSwitchPath('/today')).toBeNull()
  })
})
