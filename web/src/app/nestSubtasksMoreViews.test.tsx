// @vitest-environment happy-dom
// Nest subtasks on Anytime, Someday and Assigned to me (OpenSpec change
// nest-subtasks-more-views): their Display options offer only Nest subtasks, off by
// default, stored per view in the user's synced preferences, and a matching subtask
// goes under its parent in the same project group while a child whose parent is not
// listed names it.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { setListDisplay } from '../lib/listDisplay'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { click, key, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { resetCollapsedGroups } from './collapsedGroups'
import { TaskListView } from './TaskListView'

let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  mockFetch(noPublicLinks)
  useDatabase(`nest-subtasks-more-views-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  resetCollapsedGroups()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetCollapsedGroups()
})

const titles = () => [...document.querySelectorAll('[data-task-id] [data-row-title]')].map((e) => e.textContent?.trim())
const panel = () => document.querySelector('[data-display-panel]')
const prefs = async () => ((await db.userPrefs.get('me')) ?? {}) as unknown as Record<string, unknown>
async function show(view: 'anytime' | 'someday' | 'assigned') {
  const r = await render(<TaskListView route={{ view }} userId="u1" />)
  mounted.push(r)
  return r
}
async function openPanel() {
  await click(document.querySelector('[data-display-trigger]')!)
  await waitFor(() => !!panel(), 'the panel')
}

const views = [
  { view: 'anytime', field: 'anytime_subtasks', extra: {}, name: 'Anytime' },
  { view: 'someday', field: 'someday_subtasks', extra: { start: 'someday' }, name: 'Someday' },
  { view: 'assigned', field: 'assigned_subtasks', extra: { assignee_id: 'u1' }, name: 'Assigned to me' },
] as const

describe.each(views)('$name', ({ view, field, extra }) => {
  it('offers only Nest subtasks, off by default, and nests the subtask under its parent when turned on', async () => {
    const project = await createProject({ name: 'Home' })
    const parent = await createTask({ title: 'Plan trip', project_id: project, ...extra })
    await createTask({ title: 'Book flights', project_id: project, parent_id: parent, ...extra })
    await show(view)
    await waitFor(() => titles().length === 2, 'rows')
    expect(document.querySelector('[aria-level="2"]')).toBeNull()
    await openPanel()
    expect(panel()!.querySelector('[data-display-subtasks] [role="switch"]')).not.toBeNull()
    expect(panel()!.querySelector('[data-display-subtasks] [role="switch"]')!.getAttribute('aria-checked')).toBe('false')
    // The view's grouping and order are fixed: no Group by, Order by, Rows, Show on rows or More options.
    expect(panel()!.querySelector('select[aria-label="Group by"]')).toBeNull()
    expect(panel()!.querySelector('select[aria-label="Order by"]')).toBeNull()
    expect(panel()!.querySelector('[data-display-row-layout]')).toBeNull()
    expect(panel()!.querySelector('[data-display-props]')).toBeNull()
    expect(panel()!.querySelector('[data-display-more]')).toBeNull()
    expect(panel()!.querySelector('[data-display-reset]')).toBeNull()
    expect(await prefs()).not.toHaveProperty(field)

    await click(panel()!.querySelector('[data-display-subtasks] [role="switch"]')!)
    await waitFor(() => !!document.querySelector('[aria-level="2"]'), 'nested row')
    expect(document.querySelector('[aria-level="2"]')!.textContent).toContain('Book flights')
    expect((await prefs())[field]).toBe('nested')
    // Each view keeps its own choice.
    for (const other of views.filter((v) => v.field !== field)) expect((await prefs())[other.field] ?? '').toBe('')
  })

  it('folds the parent with Left and hides its subtask on this device', async () => {
    const project = await createProject({ name: 'Home' })
    const parent = await createTask({ title: 'Plan trip', project_id: project, ...extra })
    await createTask({ title: 'Book flights', project_id: project, parent_id: parent, ...extra })
    await setListDisplay({ kind: view }, { subtasks: true })
    await show(view)
    await waitFor(() => !!document.querySelector('[aria-level="2"]'), 'nested row')
    await key(document.body, 'j')
    await key(document.body, 'ArrowLeft')
    await waitFor(() => titles().join() === 'Plan trip', 'folded')
  })
})

describe('the shared behaviour', () => {
  it('keeps a child whose parent is not listed as its own row, naming the parent', async () => {
    const project = await createProject({ name: 'Home' })
    // A child parked in Someday under a parent that is not (an undated child of a dated parent leaves Anytime, anytime-follows-dated-parent).
    const parent = await createTask({ title: 'Plan trip', project_id: project })
    await createTask({ title: 'Book flights', project_id: project, parent_id: parent, start: 'someday' })
    await setListDisplay({ kind: 'someday' }, { subtasks: true })
    await show('someday')
    await waitFor(() => titles().includes('Book flights'), 'the child')
    expect(titles()).toEqual(['Book flights'])
    expect(document.querySelector('[data-breadcrumb]')?.textContent).toContain('Plan trip')
    expect(document.body.textContent).not.toMatch(/Plan trip.*Book flights/)
  })

  it('Reset clears Nest subtasks for that view only and moves focus to the first control', async () => {
    const project = await createProject({ name: 'Home' })
    const parent = await createTask({ title: 'Plan trip', project_id: project })
    await createTask({ title: 'Book flights', project_id: project, parent_id: parent })
    await setListDisplay({ kind: 'anytime' }, { subtasks: true })
    await setListDisplay({ kind: 'someday' }, { subtasks: true })
    await show('anytime')
    await waitFor(() => !!document.querySelector('[aria-level="2"]'), 'nested row')
    await openPanel()
    await waitFor(() => !!panel()!.querySelector('[data-display-reset]'), 'Reset offered')
    await click(panel()!.querySelector('[data-display-reset]')!)
    await waitFor(async () => (await prefs()).anytime_subtasks === '', 'Reset stored')
    await waitFor(() => document.querySelector('[aria-level="2"]') === null, 'flat again')
    await waitFor(() => !panel()!.querySelector('[data-display-reset]'), 'Reset gone')
    expect((await prefs()).someday_subtasks).toBe('nested')
    await waitFor(() => document.activeElement?.getAttribute('aria-label') === 'Completed tasks', 'focus on Completed tasks')
    await key(document.body, 'Escape')
  })
})
