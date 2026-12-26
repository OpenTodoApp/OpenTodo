// @vitest-environment happy-dom
// Several people on one task (OpenSpec change multiple-assignees, A · Checks): in a
// shared project the assignee picker toggles each person; the first is the assignee,
// the others co-assignees, and the Who line names everyone.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask } from '../../lib/ops'
import { click } from '../../ui/test-utils'
import { ME, membership, open, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const people = async (id: string) => {
  const t = (await db.tasks.get(id))!
  return [t.assignee_id, ...(t.co_assignees ?? [])].join(',')
}

describe('several assignees', () => {
  it('toggles people with checks, promotes the next when the first is removed, and clears with Unassigned', async () => {
    const team = await createProject({ name: 'House' })
    await membership(team, ME, 'u-bob', 'u-cleo')
    const id = await createTask({ title: 'Paint the hallway', project_id: team })
    const v = await open(id)
    await waitFor(() => !!v.row('assignee'))
    await click(v.valueButton('assignee'))
    await waitFor(() => v.options('assignee').length > 0, 'the assignee picker')
    expect(v.editor()!.querySelector('[aria-multiselectable="true"]')).not.toBeNull()

    await v.pick('assignee', 'u-bob')
    await waitFor(async () => (await people(id)) === 'u-bob', 'bob assigned')
    await v.pick('assignee', 'u-cleo')
    await waitFor(async () => (await people(id)) === 'u-bob,u-cleo', 'cleo added')
    await waitFor(() => v.row('assignee').textContent!.includes('u-bob, u-cleo'), 'the Who line names both')

    await v.pick('assignee', 'u-bob')
    await waitFor(async () => (await people(id)) === 'u-cleo', 'bob removed, cleo first')
    expect((await db.tasks.get(id))!.co_assignees).toEqual([])

    await v.pick('assignee', 'Unassigned')
    await waitFor(async () => (await people(id)) === '', 'everyone cleared')
    await v.unmount()
  })
})
