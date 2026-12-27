// @vitest-environment happy-dom
// Completed tasks kept in a project's list (OpenSpec project-completed-section,
// issue #145; shown unless hidden, completed-everywhere): a closed Completed group at the end,
// completing moves a task into it and reopening brings it back.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { createProject, createTask, resetDeviceId, setTaskCompleted } from '../lib/ops'
import { createSection, loadProjectCompleted, prefKeys, saveViewMode } from '../lib/sections'
import { click, render, mockFetch, noPublicLinks, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'
import { setListDisplay } from '../lib/listDisplay'

// The project header asks the server for its public links.
beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})


const group = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-completed-group]')
const titlesIn = (el: Element | null) => [...(el?.querySelectorAll('[data-task-id]') ?? [])].map((e) => e.textContent?.match(/Milk|Eggs|Bread|Apples/)?.[0])
const toggleOf = (c: HTMLElement) => group(c)!.querySelector<HTMLButtonElement>('button[aria-expanded]')!

async function groceries() {
  const pid = await createProject({ name: 'Groceries' })
  const milk = await createTask({ title: 'Milk', project_id: pid })
  const eggs = await createTask({ title: 'Eggs', project_id: pid })
  const bread = await createTask({ title: 'Bread', project_id: pid })
  await createTask({ title: 'Apples', project_id: pid })
  await setTaskCompleted(milk, true)
  // Eggs is completed after Milk: a later millisecond.
  const at = Date.now()
  await waitFor(() => Date.now() > at, 'the next millisecond')
  await setTaskCompleted(eggs, true)
  return { pid, milk, eggs, bread }
}

describe('Completed group in a project', () => {
  it('hidden: completed tasks stay out of the list', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: false })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => r.container.textContent!.includes('Apples'))
    expect(group(r.container)).toBeNull()
    expect(r.container.textContent).not.toContain('Milk')
    await r.unmount()
  })

  it('shows a closed Completed group with the count; opening it lists the newest completion first', async () => {
    const { pid } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null)
    expect(group(r.container)!.textContent).toContain('Completed')
    expect(group(r.container)!.textContent).toContain('2')
    // The count is read as completed tasks, not open ones.
    expect(group(r.container)!.querySelector('[data-group-count] .sr-only')?.textContent).toBe('2 completed tasks')
    expect(toggleOf(r.container).getAttribute('aria-expanded')).toBe('false')
    expect(titlesIn(group(r.container))).toEqual([])
    await click(toggleOf(r.container))
    await waitFor(() => titlesIn(group(r.container)).length === 2)
    expect(titlesIn(group(r.container))).toEqual(['Eggs', 'Milk'])
    await r.unmount()
  })

  it("follows the project's Order by (completed-follows-order, issue #3086)", async () => {
    const { pid } = await groceries()
    // Newest first is Eggs, Milk; Z to A by name is Milk, Eggs.
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    await setListDisplay({ kind: 'project', id: pid }, { sortBy: 'title', sortDir: 'desc' })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null)
    await click(toggleOf(r.container))
    await waitFor(() => titlesIn(group(r.container)).length === 2)
    expect(titlesIn(group(r.container))).toEqual(['Milk', 'Eggs'])
    // Back to manual order: newest completion first, as before.
    await act(() => setListDisplay({ kind: 'project', id: pid }, { sortBy: 'position', sortDir: 'asc' }))
    await waitFor(() => titlesIn(group(r.container))[0] === 'Eggs', 'newest first')
    expect(titlesIn(group(r.container))).toEqual(['Eggs', 'Milk'])
    await r.unmount()
  })

  it('completing moves a task into the group, reopening it there brings it back', async () => {
    const { pid, bread, milk } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null)
    await click(toggleOf(r.container))
    await setTaskCompleted(bread, true)
    await waitFor(() => titlesIn(group(r.container))[0] === 'Bread')
    const reopen = group(r.container)!.querySelector<HTMLElement>(`[data-task-id="${milk}"] [role="checkbox"], [data-task-id="${milk}"] button[aria-label^="Reopen"]`)!
    expect(reopen).toBeTruthy()
    await click(reopen)
    await waitFor(() => !titlesIn(group(r.container)).includes('Milk'))
    expect((await db.tasks.get(milk))!.completed_at).toBeNull()
    expect(titlesIn(r.container.querySelector('[data-list-page]')).filter((x) => x === 'Milk')).toHaveLength(1)
    await r.unmount()
  })

  it('replaces the per-section "n completed" of a section whose tasks are all done', async () => {
    const pid = await createProject({ name: 'Groceries' })
    const done = await createSection(pid, 'Done')
    const id = await createTask({ title: 'Milk', project_id: pid, section_id: done })
    await setTaskCompleted(id, true)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: false })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => r.container.querySelector('[data-reveal-completed]') !== null)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    await waitFor(() => group(r.container) !== null)
    expect(r.container.querySelector('[data-reveal-completed]')).toBeNull()
    await r.unmount()
  })

  it('is switched in Display options, one choice for the list and the board, which starts without its column', async () => {
    const { pid } = await groceries()
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null, 'shown by default')
    const select = () => document.querySelector<HTMLSelectElement>('[data-display-panel] select[aria-label="Completed tasks"]')
    const open = async () => {
      if (!select()) await click(r.container.querySelector('[data-display-trigger]')!)
      await waitFor(() => select() !== null, 'the panel')
    }
    const choose = (value: string) => act(async () => { select()!.value = value; select()!.dispatchEvent(new Event('change', { bubbles: true })) })
    await saveViewMode(pid, 'board')
    await waitFor(() => r.container.querySelector('[data-board]') !== null, 'the board')
    expect(r.container.querySelector('[data-column-completed]')).toBeNull()
    await open()
    expect(select()!.value).toBe('hide')
    expect(document.querySelector('[data-display-completed-in-place]')).toBeNull()
    await choose('show')
    await waitFor(() => r.container.querySelector('[data-column-completed]') !== null, 'the Completed column')
    await choose('hide')
    await waitFor(() => r.container.querySelector('[data-column-completed]') === null, 'the column leaves')
    await saveViewMode(pid, 'list')
    await waitFor(() => r.container.querySelector('[data-hidden-note]') !== null, 'hidden in the list too')
    expect(group(r.container)).toBeNull()
    expect((await db.prefs.get(pid))!.completed).toBe('hidden')
    await r.unmount()
  })

  it('keeps what this device chose before the choice was synced, until a choice is made', async () => {
    const { pid } = await groceries()
    await setMeta(prefKeys.completed(pid), false)
    expect(await loadProjectCompleted(pid)).toEqual({ list: false, board: false, inPlace: false })
    await setMeta(prefKeys.completed(pid), true)
    await setMeta(prefKeys.inPlace(pid), true)
    expect(await loadProjectCompleted(pid)).toEqual({ list: true, board: true, inPlace: true })
    expect(await db.outbox.filter((o) => o.entity === 'project_prefs').count()).toBe(0)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: false, completedInPlace: false })
    expect(await loadProjectCompleted(pid)).toEqual({ list: false, board: false, inPlace: false })
  })
})

describe('completed subtasks in the Completed group (completed-subtasks-nested, issue #2736)', () => {
  it('lists a completed subtask under its completed parent, and one whose parent is open as its own row naming the parent', async () => {
    const pid = await createProject({ name: 'Move' })
    const trip = await createTask({ title: 'Pack boxes', project_id: pid })
    const tape = await createTask({ title: 'Buy tape', project_id: pid, parent_id: trip })
    const call = await createTask({ title: 'Call back', project_id: pid, parent_id: await createTask({ title: 'Book van', project_id: pid }) })
    // Each completion in a later millisecond, so the newest-first order never falls to a tie.
    const later = (t = Date.now()) => waitFor(() => Date.now() > t, 'the next millisecond')
    await setTaskCompleted(tape, true)
    await later()
    await setTaskCompleted(call, true)
    await later()
    await setTaskCompleted(trip, true)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null)
    await click(toggleOf(r.container))
    await waitFor(() => group(r.container)!.querySelectorAll('[data-task-id]').length === 3)
    const rows = [...group(r.container)!.querySelectorAll<HTMLElement>('[data-task-id]')]
    expect(rows.map((e) => [e.getAttribute('data-task-id'), e.getAttribute('data-depth')])).toEqual([[trip, '0'], [tape, '1'], [call, '0']])
    // The group still counts every completed task.
    expect(group(r.container)!.querySelector('[data-group-count] .sr-only')?.textContent).toBe('3 completed tasks')
    expect(rows[2].querySelector('[data-breadcrumb]')?.textContent).toContain('Book van')
    expect(rows[1].querySelector('[data-breadcrumb]')).toBeNull()
    await r.unmount()
  })
})

describe('ticking completed tasks (issue #2964)', () => {
  const ctrlClick = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ctrlKey: true })) })
  const status = (c: HTMLElement) => c.querySelector('[data-selection-bar] [role="status"]')?.textContent
  const titleOf = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-task-id="${id}"] [data-row-title]`)!

  it('counts the ticked tasks of the Completed group in the selection bar', async () => {
    const { pid, milk, eggs } = await groceries()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null)
    await click(toggleOf(r.container))
    await waitFor(() => titlesIn(group(r.container)).length === 2)
    await ctrlClick(titleOf(r.container, milk))
    await ctrlClick(titleOf(r.container, eggs))
    await waitFor(() => status(r.container) === '2 selected', 'two selected')
    await r.unmount()
  })

  it('counts a ticked completed task revealed in its section', async () => {
    const pid = await createProject({ name: 'Groceries' })
    const done = await createSection(pid, 'Done')
    const id = await createTask({ title: 'Milk', project_id: pid, section_id: done })
    await setTaskCompleted(id, true)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: false })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => r.container.querySelector('[data-reveal-completed]') !== null)
    await click(r.container.querySelector('[data-reveal-completed]')!)
    await waitFor(() => !!r.container.querySelector(`[data-revealed-completed] [data-task-id="${id}"]`), 'the revealed row')
    await ctrlClick(titleOf(r.container, id))
    await waitFor(() => status(r.container) === '1 selected', 'one selected')
    await r.unmount()
  })
})
