// @vitest-environment happy-dom
// A task in Someday has no date, yet its date sheet offers Clear, which brings it back
// without a date, and Someday again does the same (#3606).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createTask, parkTask, resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { TaskDateSheet } from './TaskDateSheet'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

async function parked() {
  const id = await createTask({ title: 'Paint the fence' })
  await parkTask(id)
  const task = (await db.tasks.get(id))!
  expect(task.start).toBe('someday')
  return task
}

describe('the date sheet of a task in Someday (#3606)', () => {
  it('offers Clear, which takes the task out of Someday with no date', async () => {
    const task = await parked()
    const r = await render(<TaskDateSheet task={task} schedule onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-date-clear]'), 'Clear')
    await click(document.querySelector('[data-date-clear]')!)
    await waitFor(async () => !(await db.tasks.get(task.id))?.start, 'out of Someday')
    expect((await db.tasks.get(task.id))?.due ?? null).toBeNull()
    await r.unmount()
  })

  it('takes the task out of Someday when Someday is picked again', async () => {
    const task = await parked()
    const r = await render(<TaskDateSheet task={task} schedule onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-date-choice="someday"]'), 'Someday')
    await click(document.querySelector('[data-date-choice="someday"]')!)
    await waitFor(async () => !(await db.tasks.get(task.id))?.start, 'out of Someday')
    await r.unmount()
  })
})
