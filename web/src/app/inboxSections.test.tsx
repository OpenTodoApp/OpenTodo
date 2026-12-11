// @vitest-environment happy-dom
// Sections in the Inbox (OpenSpec change inbox-sections; GitHub issue #2495): the Inbox
// offers "+ Add section"; an Inbox section has no project, and the Inbox's tasks group
// under "No section" and their sections, as a project's list does.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, mutate, resetDeviceId } from '../lib/ops'
import { createSection, INBOX_HOME, planTaskToSection } from '../lib/sections'
import { moveTask } from '../lib/move'
import { createTaskAfter } from '../lib/createAfter'
import { compareByPosition } from '../lib/ordering'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'
import { setDueWithUndo } from './undoable'
import { hideBulkToast } from './bulk/toastStore'

beforeEach(async () => {
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})
afterEach(() => { vi.unstubAllGlobals() })

const sectionOf = (root: ParentNode, title: string) =>
  [...root.querySelectorAll('[data-task-id]')].find((el) => el.textContent?.includes(title))?.closest('[data-drop-target^="section:"]')?.getAttribute('data-drop-target')

describe('Inbox sections', () => {
  it('the Inbox offers Add section, and a new section has no project', async () => {
    await createTask({ title: 'Loose end' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => !!r.container.querySelector('[data-add-section]'), 'Add section')
    await click(r.container.querySelector('[data-add-section]')!)
    const input = r.container.querySelector<HTMLInputElement>('input[aria-label="New section name"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Work')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.form!.requestSubmit() })
    await waitFor(async () => (await db.sections.count()) === 1, 'the section saved')
    const [s] = await db.sections.toArray()
    expect(s).toMatchObject({ name: 'Work', project_id: INBOX_HOME })
    await r.unmount()
  })

  it('groups the Inbox by section: No section first, then the section', async () => {
    const work = await createSection(INBOX_HOME, 'Work')
    const a = await createTask({ title: 'Reply to Anna' })
    await createTask({ title: 'Buy stamps' })
    const change = await planTaskToSection(a, work)
    await mutate('task', change.entityId, change.patch)
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => sectionOf(r.container, 'Reply to Anna') === `section:${work}`, 'the task under Work')
    expect(sectionOf(r.container, 'Buy stamps')).toBe('section:')
    expect(r.container.querySelector(`[data-drop-target="section:${work}"]`)!.textContent).toContain('Work')
    await r.unmount()
  })

  it('a task scheduled in the Inbox stays held in its section (inbox-scheduled-held D2)', async () => {
    const work = await createSection(INBOX_HOME, 'Work')
    const a = await createTask({ title: 'Reply to Anna' })
    await createTask({ title: 'Buy stamps' })
    const change = await planTaskToSection(a, work)
    await mutate('task', change.entityId, change.patch)
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => sectionOf(r.container, 'Reply to Anna') === `section:${work}`, 'the task under Work')
    await act(() => setDueWithUndo(a, { date: '2030-01-04' }))
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${a}"][data-held]`), 'the held row')
    expect(sectionOf(r.container, 'Reply to Anna')).toBe(`section:${work}`)
    hideBulkToast()
    await r.unmount()
  })

  it('a task reorders among the tasks of its Inbox section (#2663)', async () => {
    const work = await createSection(INBOX_HOME, 'Work')
    const ids: string[] = []
    for (const title of ['One', 'Two', 'Three']) {
      const id = await createTask({ title })
      const change = await planTaskToSection(id, work)
      await mutate('task', change.entityId, change.patch)
      ids.push(id)
    }
    expect(await moveTask(ids[2], { parent_id: null, section_id: work, at: { before: ids[0] } })).toBe(true)
    const inWork = (await db.tasks.toArray()).filter((t) => t.section_id === work).sort(compareByPosition)
    expect(inWork.map((t) => t.title)).toEqual(['Three', 'One', 'Two'])
  })

  it('Add task below in an Inbox section adds it to that section, under the row (#2663)', async () => {
    const work = await createSection(INBOX_HOME, 'Work')
    const ids: string[] = []
    for (const title of ['One', 'Two']) {
      const id = await createTask({ title })
      const change = await planTaskToSection(id, work)
      await mutate('task', change.entityId, change.patch)
      ids.push(id)
    }
    const anchor = (await db.tasks.get(ids[0]))!
    await createTaskAfter(anchor, ids[0], 'Between')
    const inWork = (await db.tasks.toArray()).filter((t) => t.section_id === work).sort(compareByPosition)
    expect(inWork.map((t) => t.title)).toEqual(['One', 'Between', 'Two'])
  })

  it('a section of another project cannot take an Inbox task', async () => {
    const other = await createSection('p-other', 'Elsewhere')
    const a = await createTask({ title: 'Loose' })
    await expect(planTaskToSection(a, other)).rejects.toThrow()
  })
})
