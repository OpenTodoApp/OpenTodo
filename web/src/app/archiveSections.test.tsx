// @vitest-environment happy-dom
// Archive sections (OpenSpec change archive-sections, GitHub issue #2622): "Archive section"
// in the section menu takes the section and its tasks out of the project's list and board,
// into a folded "Archived sections" group at the end of the list; "Unarchive" brings it
// back. The tasks themselves are unchanged and stay in Today and every other list.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { tasksForView } from '../lib/listGroups'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createSection, saveViewMode } from '../lib/sections'
import { todayISO as localToday } from '../lib/dateParts'
import { archiveSectionUndoable } from '../lib/undoActions'
import { setListDisplay } from '../lib/listDisplay'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { sectionMenuGroups } from './Sections'
import { TaskListView } from './TaskListView'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const titles = () => [...document.querySelectorAll('[data-task-id] [data-row-title]')].map((e) => e.textContent).sort()
const text = () => document.body.textContent ?? ''

async function project() {
  const p = await createProject({ name: 'Home' })
  const doing = await createSection(p, 'Doing')
  const done = await createSection(p, 'Old stuff')
  await createTask({ title: 'Paint', project_id: p, section_id: doing })
  await createTask({ title: 'Fence', project_id: p, section_id: done, due: { date: localToday() } })
  return { p, doing, done }
}

describe('section menu', () => {
  const noop = { rename: () => {}, move: () => {}, remove: () => {}, archive: () => {} }
  const section = (archived_at: number | null) => ({ id: 's1', name: 'Doing', project_id: 'p1', position: 0, created_at: 0, deleted_at: null, archived_at, _clock: { ts: 0, device: 'd' } }) as never
  const labels = (archived_at: number | null) => sectionMenuGroups('Doing', { first: true, last: true, layout: 'list', count: 1 }, { ...noop, section: section(archived_at) })
    .flatMap((g) => g.items).map((i) => i.label)

  it('offers Archive section on a section and Unarchive on an archived one, before Delete', () => {
    expect(labels(null)).toEqual(['Rename', 'Appearance', 'Archive section', 'Delete section'])
    expect(labels(5)).toEqual(['Rename', 'Appearance', 'Unarchive', 'Delete section'])
  })
})

describe('Archive sections', () => {
  it('writes archived_at with Undo, never touches the tasks, and Unarchive clears it', async () => {
    const { done } = await project()
    const before = await db.tasks.toArray()
    const res = await archiveSectionUndoable(done, true, 1000)
    expect(res.label).toBe('Section archived')
    expect((await db.sections.get(done))?.archived_at).toBe(1000)
    expect(await db.tasks.toArray()).toEqual(before)
    // Archiving it again changes nothing.
    expect((await archiveSectionUndoable(done, true)).entry).toBeNull()
    await archiveSectionUndoable(done, false)
    expect((await db.sections.get(done))?.archived_at ?? null).toBeNull()
  })

  it('moves the section and its tasks into a folded group at the end of the list; open, Unarchive is in its menu', async () => {
    const { p, done } = await project()
    await archiveSectionUndoable(done, true)
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => text().includes('Archived sections'), 'the archived group')
    expect(titles()).toEqual(['Paint'])
    expect(text()).not.toContain('Old stuff')
    const toggle = [...document.querySelectorAll<HTMLElement>('[data-group-toggle]')].find((b) => b.textContent?.includes('Archived sections'))!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await click(toggle)
    await waitFor(() => titles().length === 2, 'its tasks')
    expect(titles()).toEqual(['Fence', 'Paint'])
    expect(text()).toContain('Old stuff')
    // The archived section's tasks follow the group, after the project's own.
    const order = [...document.querySelectorAll('[data-task-id] [data-row-title]')].map((e) => e.textContent)
    expect(order).toEqual(['Paint', 'Fence'])
    await click(document.querySelector<HTMLElement>('button[aria-label="Section menu for Old stuff"]')!)
    await waitFor(() => !!document.querySelector('[data-menu-label="Unarchive"]'), 'Unarchive in its menu')
    await click(document.querySelector<HTMLElement>('[data-menu-label="Unarchive"]')!)
    await waitFor(async () => !(await db.sections.get(done))?.archived_at, 'unarchived')
    await waitFor(() => !text().includes('Archived sections'), 'the group gone')
    await r.unmount()
  })

  it('leaves the list under another grouping and the board, but not Today', async () => {
    const { p, done } = await project()
    await archiveSectionUndoable(done, true)
    await setListDisplay({ kind: 'project', id: p }, { groupBy: 'none' })
    const list = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => titles().length === 1 && text().includes('Archived sections'), 'the flat list')
    expect(titles()).toEqual(['Paint'])
    await list.unmount()

    await saveViewMode(p, 'board')
    const board = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => titles().length === 1, 'the board')
    expect(titles()).toEqual(['Paint'])
    expect(text()).not.toContain('Old stuff')
    await board.unmount()

    const today = tasksForView({ view: 'today' }, await db.tasks.toArray(), await db.projects.toArray(), localToday())
    expect(today.map((x) => x.title)).toEqual(['Fence'])
  })
})
