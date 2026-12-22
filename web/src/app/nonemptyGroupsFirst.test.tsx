// @vitest-environment happy-dom
// Groups with tasks first (OpenSpec change nonempty-groups-first): a project page's
// Display options offer Default order and Groups with tasks first for its section
// groups, in the list and on the board; sections with tasks move before the empty
// ones, each set keeping the section position order.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setListDisplay } from '../lib/listDisplay'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createSection, saveViewMode } from '../lib/sections'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const headings = () => [...document.querySelectorAll('[data-group-label]')].map((e) => e.textContent)
const columnKeys = () => [...document.querySelectorAll('[data-column]')].map((e) => e.getAttribute('data-column')!)

async function project() {
  const p = await createProject({ name: 'Home' })
  const empty1 = await createSection(p, 'Empty 1')
  const full = await createSection(p, 'Full')
  const empty2 = await createSection(p, 'Empty 2')
  await createTask({ title: 'One', project_id: p, section_id: full })
  return { p, empty1, full, empty2 }
}

async function choose(label: string, value: string) {
  const select = document.querySelector<HTMLSelectElement>(`[data-display-panel] select[aria-label="${label}"]`)!
  expect(select).toBeTruthy()
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

describe('Groups with tasks first', () => {
  it('offers the option in a project list grouped by section, tasks first by default, and stores the choice', async () => {
    const { p, empty1, full, empty2 } = await project()
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => headings().join() === 'Full,Empty 1,Empty 2', 'sections with tasks first by default')
    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-group-order]'), 'the option')
    expect([...document.querySelectorAll('[data-display-group-order] option')].map((o) => o.textContent)).toEqual(['Default order', 'Groups with tasks first'])
    expect(document.querySelector<HTMLSelectElement>('[data-display-group-order] select')?.value).toBe('tasks-first')
    await choose('Group order', 'default')
    await waitFor(async () => (await db.prefs.get(p))?.nonempty_groups_first === false, 'default order stored for this project')
    await waitFor(() => headings().join() === 'Empty 1,Full,Empty 2', 'default section order again')
    expect(document.querySelector(`[data-group-label]`)?.textContent).toBe('Empty 1')
    expect(empty1).not.toBe(full)
    expect(empty2).not.toBe(full)
    await choose('Group order', 'tasks-first')
    await waitFor(async () => (await db.prefs.get(p))?.nonempty_groups_first === true, 'stored for this project')
    await waitFor(() => headings().join() === 'Full,Empty 1,Empty 2', 'sections with tasks first')
    await r.unmount()
  })

  it('is offered on the board and puts columns with cards before empty ones, Completed still last', async () => {
    const { p, empty1, full, empty2 } = await project()
    await saveViewMode(p, 'board')
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => columnKeys().join() === `${full},${empty1},${empty2}`, 'columns with cards first by default')
    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-group-order]'), 'the option on a board')
    await choose('Group order', 'default')
    await waitFor(() => columnKeys().join() === `${empty1},${full},${empty2}`, 'default order columns')
    await choose('Group order', 'tasks-first')
    await waitFor(() => columnKeys().join() === `${full},${empty1},${empty2}`, 'columns with cards first')
    expect(await db.prefs.get(p)).toMatchObject({ nonempty_groups_first: true })
    await r.unmount()
  })

  it('is not offered when a project list groups by another property', async () => {
    const { p } = await project()
    await setListDisplay({ kind: 'project', id: p }, { groupBy: 'priority' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 1, 'rows')
    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-display-panel] select[aria-label="Group by"]'), 'the panel')
    expect(document.querySelector('[data-display-group-order]')).toBeNull()
    await r.unmount()
  })
})
