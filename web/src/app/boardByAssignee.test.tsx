// @vitest-environment happy-dom
// A shared project's board by assignee (OpenSpec change board-by-assignee): Unassigned
// then one column per member, a drop on a column assigns (or unassigns) with Undo, and
// the Columns choice is offered only where the project is shared with others.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { boardColumnChoices } from '../lib/desk'
import { assigneeColumns, boardPeople, isFieldColumn } from '../lib/listGroups'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Membership, Project, Task } from '../lib/types'
import { undoBatch } from '../lib/undo'
import { dropUndoable } from '../lib/undoActions'
import { render } from '../ui/test-utils'
import { BoardView } from './BoardView'

const members = (projectId: string): Membership => ({
  projectId, role: 'owner', ownerId: 'me', members: [
    { userId: 'me', name: 'Me', email: 'me@example.com', role: 'owner' },
    { userId: 'ana', name: 'Ana', email: 'ana@example.com', role: 'editor' },
    { userId: 'bo', name: '', email: 'bo@example.com', role: 'editor' },
  ],
})

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  await setCurrentUserId('me')
})
afterEach(() => { document.body.innerHTML = '' })

async function home() {
  const pid = await createProject({ name: 'Home' })
  await db.memberships.put(members(pid))
  const tasks = await Promise.all(['Dishes', 'Laundry', 'Bins'].map((title) => createTask({ title, project_id: pid })))
  return { pid, tasks }
}

describe('columns by assignee', () => {
  it('Unassigned first, then the members in order; a former member\'s task is unassigned for the board', () => {
    const t = (id: string, assignee_id: string | null) => ({ id, title: id, assignee_id }) as Task
    const map = new Map([['p', members('p')]])
    const people = boardPeople('p', map)
    expect(people).toEqual([{ id: 'me', name: 'Me' }, { id: 'ana', name: 'Ana' }, { id: 'bo', name: 'bo@example.com' }])
    const cols = assigneeColumns([{ key: '', section: null, tasks: [t('a', 'ana'), t('b', null), t('c', 'gone'), t('d', 'me')], roots: [] }], people)
    expect(cols.map((c) => [c.key, c.cards.map((x) => x.id)])).toEqual([
      ['assignee:', ['b', 'c']], ['assignee:me', ['d']], ['assignee:ana', ['a']], ['assignee:bo', []],
    ])
    expect(cols.every((c) => isFieldColumn(c.key))).toBe(true)
    expect(boardPeople('unshared', map)).toEqual([])
  })

  it('is a choice only on a project shared with others', () => {
    expect(boardColumnChoices(false, false)).toEqual(['sections'])
    expect(boardColumnChoices(false, true)).toEqual(['sections', 'assignee'])
    expect(boardColumnChoices(true, true)).toEqual(['sections', 'status', 'assignee'])
  })

  it('names each column, takes drops and adds no task or section', async () => {
    const { pid } = await home()
    const project = (await db.projects.get(pid)) as Project
    const map = new Map([[pid, (await db.memberships.get(pid))!]])
    const cols = assigneeColumns([{ key: '', section: null, tasks: (await db.tasks.toArray()) as Task[], roots: [] }], boardPeople(pid, map))
    const r = await render(<BoardView project={project} columns={cols} editable addingTo={null} setAddingTo={() => {}} projects={[project]} labels={[]} renderCard={(tk) => <li key={tk.id}>{tk.title}</li>} />)
    const none = r.container.querySelector('[data-column="assignee:"]')!
    expect(none.getAttribute('data-task-drop')).toBe('assignee:')
    expect(none.getAttribute('aria-label')).toContain('Unassigned, 3 open tasks')
    expect(r.container.querySelector('[data-column="assignee:ana"]')!.getAttribute('aria-label')).toContain('Ana')
    expect(r.container.querySelector('[data-column-add]')).toBeNull()
    expect(r.container.querySelector('[data-drop-target^="section:"]')).toBeNull()
    await r.unmount()
  })
})

describe('a drop on an assignee column', () => {
  it('assigns the tasks to the member in one step with Undo, and Unassigned clears them', async () => {
    const { tasks } = await home()
    const r = await dropUndoable('assignee:ana', tasks.slice(0, 2))
    expect(r?.label).toBe('Assigned to Ana')
    expect((await db.tasks.bulkGet(tasks)).map((x) => x?.assignee_id ?? null)).toEqual(['ana', 'ana', null])
    await undoBatch(r!.entry!.id)
    expect((await db.tasks.bulkGet(tasks)).map((x) => x?.assignee_id ?? null)).toEqual([null, null, null])
    await dropUndoable('assignee:me', [tasks[0]])
    expect((await db.tasks.get(tasks[0]))?.assignee_id).toBe('me')
    const off = await dropUndoable('assignee:', [tasks[0]])
    expect(off?.label).toBe('Unassigned')
    expect((await db.tasks.get(tasks[0]))?.assignee_id ?? null).toBeNull()
  })

  it('writes nothing for someone who is not a member of the task\'s project', async () => {
    const { tasks } = await home()
    const own = await createTask({ title: 'Mine', project_id: await createProject({ name: 'Solo' }) })
    const r = await dropUndoable('assignee:ana', [own])
    expect(r?.entry).toBeNull()
    expect((await db.tasks.get(own))?.assignee_id ?? null).toBeNull()
    expect((await db.tasks.get(tasks[0]))?.assignee_id ?? null).toBeNull()
  })
})
