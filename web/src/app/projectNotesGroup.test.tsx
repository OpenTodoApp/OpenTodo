// @vitest-environment happy-dom
// A project's notes on its page, and Notes on a project back to its open tasks
// (OpenSpec change project-notes-together).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createNote } from '../lib/noteOps'
import { createProject, createTask, mutate, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Project } from '../lib/types'
import { flush, render, waitFor } from '../ui/test-utils'
import { ProjectTasksLink } from './notes/NotesPage'
import ProjectNotesGroup, { PROJECT_NOTES_SHOWN, projectNotes } from './ProjectNotesGroup'
import { navigate } from './router'

let run = 0
beforeEach(async () => {
  useDatabase(`project-notes-${run++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
  localStorage.clear()
  navigate({ view: 'inbox' })
})
afterEach(() => { document.body.innerHTML = '' })

const titles = (c: ParentNode) => [...c.querySelectorAll('[data-note-title]')].map((b) => b.textContent)

async function dinner(): Promise<Project> {
  const id = await createProject({ name: 'Birthday dinner' })
  return (await db.projects.get(id)) as Project
}

describe('the Notes group on a project page', () => {
  it('lists the project\'s notes, leaves out shelved ones and other projects\' notes', async () => {
    const p = await dinner()
    const other = await createProject({ name: 'Work' })
    await createNote({ title: 'Topics for the evening', project_id: p.id })
    const shelved = await createNote({ title: 'Old menu', project_id: p.id })
    await mutate('note', shelved, { shelved_at: 1 })
    await createNote({ title: 'Standup', project_id: other })
    const { container } = await render(<ProjectNotesGroup project={p} />)
    await waitFor(() => !!container.querySelector('[data-project-notes]'), 'the group')
    expect(titles(container)).toEqual(['Topics for the evening'])
    expect(container.querySelector('[data-group-count]')?.textContent).toContain('1')
  })

  it('draws nothing when the project has no notes', async () => {
    const p = await dinner()
    const { container } = await render(<ProjectNotesGroup project={p} />)
    await flush()
    expect(container.querySelector('[data-project-notes]')).toBeNull()
  })

  it('Make task makes a task in the project and keeps the note', async () => {
    const p = await dinner()
    const note = await createNote({ title: 'Topics for the evening', project_id: p.id })
    const { container } = await render(<ProjectNotesGroup project={p} />)
    await waitFor(() => !!container.querySelector('[data-note-menu]'), 'the row menu')
    await act(async () => { container.querySelector<HTMLButtonElement>('[data-note-menu]')!.click() })
    await waitFor(() => !!document.querySelector('[data-note-make-task]'), 'Make task')
    await act(async () => { document.querySelector<HTMLElement>('[data-note-make-task]')!.click() })
    await waitFor(async () => (await db.tasks.toArray()).some((t) => t.project_id === p.id && !t.deleted_at), 'the task')
    expect((await db.notes.get(note))?.deleted_at).toBeFalsy()
    expect(titles(container)).toEqual(['Topics for the evening'])
  })

  it('a viewer sees the notes without Make task or New note', async () => {
    const p = await dinner()
    await createNote({ title: 'Topics for the evening', project_id: p.id })
    await db.memberships.put({ projectId: p.id, role: 'viewer', ownerId: 'u2', members: [] })
    const { container } = await render(<ProjectNotesGroup project={p} />)
    await waitFor(() => !!container.querySelector('[data-project-notes]'), 'the group')
    await act(async () => { container.querySelector<HTMLButtonElement>('[data-note-menu]')!.click() })
    await waitFor(() => !!document.querySelector('[data-note-pin]'), 'the row menu')
    expect(document.querySelector('[data-note-make-task]')).toBeNull()
    expect(container.querySelector('[data-project-notes-new]')).toBeNull()
  })

  it('shows the newest few and Show all opens Notes on the project', async () => {
    const p = await dinner()
    for (let i = 0; i < PROJECT_NOTES_SHOWN + 3; i++) await createNote({ title: `Note ${i}`, project_id: p.id })
    expect(projectNotes(await db.notes.toArray(), p.id)).toHaveLength(PROJECT_NOTES_SHOWN + 3)
    const { container } = await render(<ProjectNotesGroup project={p} />)
    await waitFor(() => !!container.querySelector('[data-project-notes-all]'), 'Show all')
    expect(titles(container)).toHaveLength(PROJECT_NOTES_SHOWN)
    await act(async () => { container.querySelector<HTMLButtonElement>('[data-project-notes-all]')!.click() })
    expect(location.pathname).toBe('/notes')
    expect(JSON.parse(localStorage.getItem('opentodo.notes.tokens') ?? '[]')).toEqual([{ key: 'in', id: p.id, name: 'Birthday dinner' }])
  })
})

describe('Notes on a project, back to its tasks', () => {
  it('counts the project\'s open tasks and opens the project', async () => {
    const p = await dinner()
    await createTask({ title: 'Buy the present', project_id: p.id })
    await createTask({ title: 'Load the car', project_id: p.id })
    const done = await createTask({ title: 'Book the table', project_id: p.id })
    await mutate('task', done, { completed_at: 1 })
    const tasks = await db.tasks.toArray()
    const byId = new Map([[p.id, p]])
    const { container } = await render(<ProjectTasksLink tokens={[{ key: 'in', id: p.id, name: p.name }]} tasks={tasks} projectById={byId} />)
    const link = container.querySelector<HTMLAnchorElement>(`[data-notes-project-tasks="${p.id}"]`)!
    expect(link.textContent).toContain('2 open tasks')
    await act(async () => { link.click() })
    expect(location.pathname).toContain(p.id)
  })

  it('is not drawn for two projects or none open', async () => {
    const p = await dinner()
    const byId = new Map([[p.id, p]])
    const none = await render(<ProjectTasksLink tokens={[{ key: 'in', id: p.id, name: p.name }]} tasks={[]} projectById={byId} />)
    expect(none.container.querySelector('[data-notes-project-tasks]')).toBeNull()
    const two = await render(<ProjectTasksLink tokens={[{ key: 'in', id: p.id, name: p.name }, { key: 'in', id: 'x', name: 'X' }]} tasks={await db.tasks.toArray()} projectById={byId} />)
    expect(two.container.querySelector('[data-notes-project-tasks]')).toBeNull()
  })
})
