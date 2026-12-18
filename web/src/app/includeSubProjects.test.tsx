// @vitest-environment happy-dom
// Include sub-projects (OpenSpec change project-include-subprojects, GitHub issue #3102):
// the project's display panel offers it on the List of a project with sub-projects; while
// on, the List holds the open tasks of every sub-project at any depth, each with its
// project, the sub-project rows offer no arrow, and quick add still adds to the project.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { listDisplayOf, setListDisplay } from '../lib/listDisplay'
import { archiveProject, createProject, createTask, resetDeviceId } from '../lib/ops'
import { saveViewMode } from '../lib/sections'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'
import { rowView } from './surfaces/listParts'
import { flatRow } from '../lib/listGroups'
import type { Project, Task } from '../lib/types'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const titles = () => [...document.querySelectorAll('[data-task-id] [data-row-title]')].map((e) => e.textContent).sort()
const projectOf = (title: string) => [...document.querySelectorAll('[data-task-id]')]
  .find((row) => row.querySelector('[data-row-title]')?.textContent === title)?.querySelector('[data-project]')?.textContent ?? null

async function tree() {
  const work = await createProject({ name: 'Work' })
  const servers = await createProject({ name: 'Servers', parent_id: work })
  const desktop = await createProject({ name: 'Desktop', parent_id: work })
  const machines = await createProject({ name: 'Machines', parent_id: desktop })
  await createTask({ title: 'Plan', project_id: work })
  await createTask({ title: 'Patch', project_id: servers })
  await createTask({ title: 'Image', project_id: machines })
  const done = await createTask({ title: 'Old', project_id: servers })
  await db.tasks.update(done, { completed_at: 1 })
  return { work, servers, desktop, machines }
}

describe('Include sub-projects', () => {
  it('reads as off, and stores a boolean in the personal project prefs', async () => {
    expect(listDisplayOf('project', null).subProjects).toBe(false)
    expect(listDisplayOf('project', { sub_projects: 'yes' }).subProjects).toBe(false)
    expect(listDisplayOf('project', { sub_projects: true }).subProjects).toBe(true)
    expect(listDisplayOf('label', { sub_projects: true }).subProjects).toBeUndefined()
    const p = await createProject({ name: 'Work' })
    await setListDisplay({ kind: 'project', id: p }, { subProjects: true })
    expect((await db.prefs.get(p))?.sub_projects).toBe(true)
    const op = (await db.outbox.toArray()).find((o) => o.entity === 'project_prefs' && o.field === 'sub_projects')
    expect(op?.value).toBe(true)
  })

  it('is off by default; turned on in the panel, the List holds every sub-project\'s open tasks with their project', async () => {
    const { work, desktop } = await tree()
    const r = await render(<TaskListView route={{ view: 'project', id: work }} />)
    await waitFor(() => titles().length === 1, 'the own task')
    expect(titles()).toEqual(['Plan'])
    expect(projectOf('Plan')).toBeNull()

    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-sub-projects]'), 'the option')
    const toggle = document.querySelector<HTMLElement>('[data-display-sub-projects] [role="switch"]')!
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    await click(toggle)
    await waitFor(async () => (await db.prefs.get(work))?.sub_projects === true, 'stored for this project')
    // Every depth, open tasks only; the project's own row keeps no chip, the others name their project.
    await waitFor(() => titles().length === 3, 'the subtree\'s tasks')
    expect(titles()).toEqual(['Image', 'Patch', 'Plan'])
    expect(projectOf('Plan')).toBeNull()
    expect(projectOf('Patch')).toBe('Servers')
    expect(projectOf('Image')).toBe('Machines')
    // The sub-project rows stay, without the arrow that opens them in place.
    expect(document.querySelectorAll('[data-sub-project-row]')).toHaveLength(2)
    expect(document.querySelector('[data-sub-project-toggle]')).toBeNull()

    // A task added to a sub-project joins at once.
    await act(async () => { await createTask({ title: 'Backup', project_id: desktop }) })
    await waitFor(() => titles().includes('Backup'), 'a new sub-project task')
    await r.unmount()
  })

  it('leaves out archived sub-projects, is not offered without sub-projects, and leaves the Board alone', async () => {
    const { work, servers, desktop } = await tree()
    await setListDisplay({ kind: 'project', id: work }, { subProjects: true })
    await archiveProject(desktop)
    const r = await render(<TaskListView route={{ view: 'project', id: work }} />)
    await waitFor(() => titles().length === 2, 'own and Servers tasks')
    expect(titles()).toEqual(['Patch', 'Plan'])
    await r.unmount()

    const leaf = await render(<TaskListView route={{ view: 'project', id: servers }} />)
    await waitFor(() => titles().length === 1, 'the leaf')
    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-panel]'), 'the panel')
    expect(document.querySelector('[data-display-sub-projects]')).toBeNull()
    await leaf.unmount()

    await saveViewMode(work, 'board')
    const board = await render(<TaskListView route={{ view: 'project', id: work }} />)
    await waitFor(() => titles().length >= 1, 'the board')
    expect(titles()).toEqual(['Plan'])
    await board.unmount()
  })
})

describe('Include sub-projects in a native list', () => {
  it('names the project on a sub-project\'s row only', () => {
    const work = { id: 'w', name: 'Work' } as Project
    const servers = { id: 's', name: 'Servers' } as Project
    const input = { today: '2026-12-17', projectMap: new Map([[work.id, work], [servers.id, servers]]), labelMap: new Map(), progress: new Map(), showProject: false, subProjectsOf: work.id }
    const facts = (project_id: string) => rowView(flatRow({ id: project_id + '-t', title: 'T', project_id, labels: [], priority: 4 } as unknown as Task), input).facts.map((f) => f.text)
    expect(facts('s')).toContain('Servers')
    expect(facts('w')).not.toContain('Work')
  })
})
