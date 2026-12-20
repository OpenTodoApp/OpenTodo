import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createProject, createSubtask, createTask, resetDeviceId, setTaskCompleted } from './ops'
import { copySubtasks } from './copySubtasks'

// Copy subtasks to a project (OpenSpec change copy-subtasks, #2738).

let n = 0
beforeEach(() => {
  useDatabase(`copy-subtasks-${Date.now()}-${n++}`)
  resetDeviceId()
})

async function recipes() {
  const p = await createProject({ name: 'Recipes' })
  const lasagna = await createTask({ title: 'Lasagna', project_id: p })
  for (const title of ['Ground beef', 'Tomato sauce', 'Cheese']) await createSubtask(lasagna, title)
  const pork = await createTask({ title: 'Roast pork', project_id: p })
  await createSubtask(pork, 'Pork roast')
  await createSubtask(pork, ' cheese ')
  const done = await createSubtask(pork, 'Potatoes')
  await setTaskCompleted(done, true)
  return { p, lasagna, pork }
}

const topTitles = async (projectId: string | null) => (await db.tasks.toArray())
  .filter((tk) => (tk.project_id ?? null) === projectId && !tk.parent_id && !tk.deleted_at).sort((a, b) => a.position - b.position).map((tk) => tk.title)

describe('copySubtasks', () => {
  it('makes a new project of the open subtasks, one per title, and leaves the sources', async () => {
    const { p, lasagna, pork } = await recipes()
    const before = (await db.tasks.toArray()).length
    const r = await copySubtasks([lasagna, pork], { newProject: 'Shopping' })
    const shopping = await db.projects.get(r.projectId as string)
    expect(shopping?.name).toBe('Shopping')
    expect(await topTitles(r.projectId)).toEqual(['Ground beef', 'Tomato sauce', 'Cheese', 'Pork roast'])
    expect(r.count).toBe(4)
    expect(r.label).toBe('Copied 4 subtasks to Shopping')
    expect(r.entry).not.toBeNull()
    expect((await db.tasks.toArray()).length).toBe(before + 4)
    expect(await topTitles(p)).toEqual(['Lasagna', 'Roast pork'])
  })

  it('adds only what an existing project does not have open yet', async () => {
    const { lasagna } = await recipes()
    const list = await createProject({ name: 'Groceries' })
    await createTask({ title: 'cheese', project_id: list })
    const r = await copySubtasks([lasagna], { projectId: list, name: 'Groceries' })
    expect(await topTitles(list)).toEqual(['cheese', 'Ground beef', 'Tomato sauce'])
    expect(r.label).toBe('Copied 2 subtasks to Groceries')
  })
})
