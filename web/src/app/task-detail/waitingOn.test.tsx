// @vitest-environment happy-dom
// People outside the app (OpenSpec change people-outside-the-app, C · inside Assignee):
// the assignee picker offers the names already used under "Not in the app" and takes a
// new one; picking one makes the task wait on them and takes the members off, and
// picking a member ends the wait. A personal task reaches it from the Add menu.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask, updateTask } from '../../lib/ops'
import { logicalToday } from '../../lib/dates'
import { click, type } from '../../ui/test-utils'
import { ME, membership, open, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const row = async (id: string) => (await db.tasks.get(id))!

describe('waiting on someone outside the app', () => {
  it('in a shared project: a name used before, then a member, then a new name', async () => {
    const team = await createProject({ name: 'House' })
    await membership(team, ME, 'u-bob')
    const ladder = await createTask({ title: 'Return the ladder', project_id: team })
    await updateTask(ladder, { waiting_on: 'Marco', waiting_since: '2026-01-02' })
    const id = await createTask({ title: 'Boiler quote', project_id: team, assignee_id: 'u-bob' })
    const v = await open(id)
    await click(v.valueButton('assignee'))
    await waitFor(() => v.options().some((o) => o.includes('Marco')), 'Marco suggested')
    expect(v.editor()!.textContent).toContain('Not in the app')

    await v.pick('assignee', 'Marco')
    await waitFor(async () => (await row(id)).waiting_on === 'Marco', 'waiting on Marco')
    const t = await row(id)
    expect([t.assignee_id, t.co_assignees, t.waiting_since]).toEqual([null, [], logicalToday()])
    await waitFor(() => v.row('assignee').textContent!.includes('Waiting on Marco'), 'the Who line says it')

    // A pick outside the app closes the picker, as a single choice does.
    await waitFor(() => !v.editor(), 'the picker closed')
    await click(v.valueButton('assignee'))
    await v.pick('assignee', 'u-bob')
    await waitFor(async () => (await row(id)).assignee_id === 'u-bob', 'bob assigned')
    expect([(await row(id)).waiting_on, (await row(id)).waiting_since]).toEqual(['', null])

    const input = v.editor()!.querySelector('input') as HTMLInputElement
    await type(input, 'Giulia')
    await v.pick('assignee', 'Giulia')
    await waitFor(async () => (await row(id)).waiting_on === 'Giulia', 'a new name')
    expect((await row(id)).assignee_id).toBeNull()
    await v.unmount()
  })

  it('in a personal project: from the Add menu, beside Show in Assigned to me', async () => {
    const mine = await createProject({ name: 'Errands' })
    const id = await createTask({ title: 'Get the drill back', project_id: mine })
    const v = await open(id)
    await v.add('Waiting on someone')
    await waitFor(() => !!v.editor()?.querySelector('[data-waiting-on]'), 'the waiting picker')
    expect(v.editor()!.textContent).toContain('Show in Assigned to me')
    const input = v.editor()!.querySelector('[data-waiting-on] input') as HTMLInputElement
    await type(input, 'Luca')
    await v.pick('assignee', 'Luca')
    await waitFor(async () => (await row(id)).waiting_on === 'Luca', 'waiting on Luca')
    await v.unmount()
  })
})
