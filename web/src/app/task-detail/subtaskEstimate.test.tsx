// @vitest-environment happy-dom
// The estimate of a task's subtasks in its Subtasks heading (OpenSpec change
// subtask-estimate-total, GitHub issue 3787): every depth, what is left, the task's
// own estimate left out, and nothing when no subtask has an estimate.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { completeTask, createTask, resetDeviceId, deleteTask, updateTask } from '../../lib/ops'
import { subtaskEstimate } from '../../lib/subtasks'
import type { Task } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { Subtasks } from './Subtasks'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const get = async (id: string) => (await db.tasks.get(id)) as Task
const line = () => document.querySelector('[data-subtask-estimate]')?.textContent ?? null

async function deployment() {
  const root = await createTask({ title: 'Server deployment' })
  await updateTask(root, { estimate_minutes: 30 })
  const a = await createTask({ title: 'Provision', parent_id: root })
  await updateTask(a, { estimate_minutes: 60 })
  const a1 = await createTask({ title: 'Firewall', parent_id: a })
  await updateTask(a1, { estimate_minutes: 45 })
  const b = await createTask({ title: 'Deploy', parent_id: root })
  await updateTask(b, { estimate_minutes: 120 })
  const c = await createTask({ title: 'Announce', parent_id: root })
  return { root, a, a1, b, c }
}

describe('subtask estimate (issue 3787)', () => {
  it('adds the subtasks at every depth and leaves out the task’s own estimate', async () => {
    const { root, a, b } = await deployment()
    const tasks = await db.tasks.toArray()
    expect(subtaskEstimate(root, tasks)).toEqual({ total: 225, left: 225 })
    expect(subtaskEstimate(a, tasks)).toEqual({ total: 45, left: 45 })
    expect(subtaskEstimate(b, tasks)).toBeNull()
  })

  it('counts completed subtasks in the total, not in what is left, and drops deleted ones', async () => {
    const { root, a1, b } = await deployment()
    await completeTask(a1)
    await deleteTask(b)
    expect(subtaskEstimate(root, await db.tasks.toArray())).toEqual({ total: 105, left: 60 })
  })

  it('reads in the Subtasks heading', async () => {
    const { root, a, b, c, a1 } = await deployment()
    const items = await Promise.all([a, b, c].map(get))
    const r = await render(<Subtasks task={await get(root)} items={items} progress={{ done: 0, total: 3 }} readOnly={false} boxed onToggle={() => {}} />)
    await waitFor(() => line() === '3h 45m estimated', 'the total')
    await completeTask(a1)
    await waitFor(() => line() === '3h left of 3h 45m', 'what is left')
    await r.unmount()
  })

  it('shows nothing when no subtask has an estimate', async () => {
    const root = await createTask({ title: 'Plan trip' })
    const items = [await get(await createTask({ title: 'Book hotel', parent_id: root }))]
    const r = await render(<Subtasks task={await get(root)} items={items} progress={{ done: 0, total: 1 }} readOnly={false} boxed onToggle={() => {}} />)
    expect(line()).toBeNull()
    await r.unmount()
  })
})
