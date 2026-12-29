// @vitest-environment happy-dom
// Task details in a side panel (OpenSpec change task-side-panel): with "Open tasks: In a
// side panel" every list keeps the task beside it from 1024 px. The panel follows the
// cursor while open, never closes by itself, stays closed once closed until a task is
// opened again, and can be resized; the page stays the default and narrow screens keep it.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logicalToday } from '../lib/dates'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { readTaskOpen, setTaskOpen } from '../lib/userPrefs'
import { click, flush, key, minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { FilterView } from './FilterView'
import { closePanelIfStale, PANEL_WIDTH_KEY, resetPanel, SIDE_PANEL_CLOSED_KEY } from './panel'
import { PanelHost } from './PanelHost'
import { TaskListView } from './TaskListView'
import type { ListRoute } from './task-list/useListModel'

const original = window.matchMedia
let width = 1280
function viewport(px: number) {
  width = px
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? true : /pointer:\s*coarse/.test(q) ? false : minWidthPx(q) <= width,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  setCurrentUserId('me')
  localStorage.clear()
  resetPanel()
  history.replaceState(null, '', '/')
  document.documentElement.style.removeProperty('--task-panel-w')
  viewport(1280)
})
afterEach(() => {
  window.matchMedia = original
  resetPanel()
  vi.unstubAllGlobals()
})

/** Enter as a browser presses it: the keydown, then, on a focused button nobody stopped, its click (detail 0). */
async function enter() {
  const el = (document.activeElement ?? document.body) as HTMLElement
  const down = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
  await act(async () => { el.dispatchEvent(down) })
  if (!down.defaultPrevented && el.tagName === 'BUTTON') await act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })) })
}

const emptyPane = () => document.querySelector<HTMLElement>('[data-split-empty]')
const docked = () => document.querySelector<HTMLElement>('[data-detail-variant="panel"]')?.getAttribute('data-detail-for') ?? null
const row = (title: string) => [...document.querySelectorAll<HTMLElement>('li[data-task-id]')].find((li) => li.querySelector('[data-row-title]')?.textContent === title)!
const here = () => document.activeElement ?? document.body

async function list(route: ListRoute, panel = true) {
  await setTaskOpen(panel ? 'panel' : 'page')
  const project = route.view === 'project' ? route.id : null
  const due = route.view === 'today' ? { due: { date: logicalToday() } } : {}
  const a = await createTask({ title: 'Order the tiles', project_id: project, ...due })
  const b = await createTask({ title: 'Call the plumber', project_id: project, ...due })
  const r = await render(<><TaskListView route={route} /><PanelHost user={{ id: 'me' }} /></>)
  await waitFor(() => document.querySelectorAll('li[data-task-id]').length === 2, 'two rows')
  await flush()
  return { a, b, r }
}

describe('the preference', () => {
  it('reads empty as the side panel and unknown values as the page (calm-precise-desktop D6)', () => {
    expect(readTaskOpen(null)).toBe('panel')
    expect(readTaskOpen({ task_open: '' })).toBe('panel')
    expect(readTaskOpen({ task_open: 'sideways' })).toBe('page')
    expect(readTaskOpen({ task_open: 'panel' })).toBe('panel')
    expect(readTaskOpen({ task_open: 'page' })).toBe('page')
  })

  it('"As a page" keeps the page: Enter opens the task page and nothing docks', async () => {
    const { r } = await list({ view: 'today' }, false)
    expect(emptyPane()).toBeNull()
    await key(document.body, 'j')
    await enter()
    await waitFor(() => location.pathname.startsWith('/task/'), 'the task page')
    expect(docked()).toBeNull()
    await r.unmount()
  })
})

describe('the side panel', () => {
  it('by default takes no room until a task is chosen, then docks it (calm-panel-room)', async () => {
    viewport(1500)
    const a = await createTask({ title: 'Order the tiles', due: { date: logicalToday() } })
    await createTask({ title: 'Call the plumber', due: { date: logicalToday() } })
    const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => document.querySelectorAll('li[data-task-id]').length === 2, 'two rows')
    await flush()
    expect((await db.userPrefs.get('me'))?.task_open ?? '').toBe('')
    expect(emptyPane()).toBeNull()
    expect(docked()).toBeNull()
    await click(row('Order the tiles').querySelector<HTMLElement>('[data-row-open]')!)
    await waitFor(() => docked() === a, 'the chosen task beside the list')
    await r.unmount()
  })

  it('shows "No task selected", then follows the cursor', async () => {
    const { a, b, r } = await list({ view: 'today' })
    // The choice is an ordinary op on the user's prefs row, so it syncs (D1).
    expect((await db.userPrefs.get('me'))?.task_open).toBe('panel')
    expect((await db.outbox.toArray()).some((o) => o.entity === 'user_prefs' && o.field === 'task_open' && o.value === 'panel')).toBe(true)
    await waitFor(() => !!emptyPane(), 'the empty pane')
    expect(emptyPane()!.textContent).toContain('Select a task to see its details here.')
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const first = docked()
    expect([a, b]).toContain(first)
    await key(here(), 'j')
    await waitFor(() => docked() !== null && docked() !== first, 'the next task')
    expect(location.search).toContain(`task=${docked()}`)
    await r.unmount()
  })

  it('switching tasks never empties the panel, even for a frame (GitHub issue 383)', async () => {
    const { a, b, r } = await list({ view: 'today' })
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === a, 'the first task docked')
    let gone = 0
    const watch = new MutationObserver(() => { if (!docked()) gone++ })
    watch.observe(document.body, { childList: true, subtree: true })
    await click(row('Call the plumber').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === b, 'the second task docked')
    await key(here(), 'k')
    await waitFor(() => docked() === a, 'back to the first')
    watch.disconnect()
    expect(gone).toBe(0)
    await r.unmount()
  })

  it('the first task after changing lists never empties the slot (GitHub issue 442)', async () => {
    const home = 'p1', work = 'p2'
    await db.projects.bulkPut([
      { id: home, name: 'House', color: '#808080', parent_id: null, order: 0, created_at: 1, deleted_at: null },
      { id: work, name: 'Work', color: '#808080', parent_id: null, order: 1, created_at: 1, deleted_at: null },
    ] as never)
    const { a, r } = await list({ view: 'project', id: home })
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === a, 'docked in the first project')
    // Another list: the shell closes the stale occupant on navigation, so the slot shows its empty pane.
    const c = await createTask({ title: 'Book the venue', project_id: work })
    history.replaceState(null, '', `/project/${work}`)
    await r.rerender(<><TaskListView route={{ view: 'project', id: work }} /><PanelHost user={{ id: 'me' }} /></>)
    await act(async () => { closePanelIfStale(location.pathname) })
    await waitFor(() => !!emptyPane() && !!row('Book the venue'), 'the empty pane beside the other list')
    let gone = 0
    const watch = new MutationObserver(() => { if (!emptyPane() && !document.querySelector('[data-detail-for]')) gone++ })
    watch.observe(document.body, { childList: true, subtree: true })
    await click(row('Book the venue').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === c, 'the task docked')
    watch.disconnect()
    expect(gone).toBe(0)
    expect(document.querySelector('[data-detail-variant="panel"]')!.className).not.toContain('panel-enter')
    await r.unmount()
  })

  it('the panel body holds its absolutely placed descendants, so a long task never scrolls the page (GitHub issue 395)', async () => {
    const { a, r } = await list({ view: 'today' })
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === a, 'the task docked')
    // The scroll container must be their containing block: a static one let screen-reader
    // labels far down a long task hang below the window and add a second, page-wide scroll.
    const body = document.querySelector<HTMLElement>('[data-detail-variant="panel"] [data-panel-body]')!
    expect(body.className).toMatch(/\boverflow-y-auto\b/)
    expect(body.className).toMatch(/\brelative\b/)
    // The same thin scrollbar as the sidebar and the page (consistent-scrollbars).
    expect(body.classList.contains('ui-scroller')).toBe(true)
    await r.unmount()
  })

  it('a click on a title shows the task instead of editing it in place', async () => {
    const { b, r } = await list({ view: 'today' })
    await click(row('Call the plumber').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === b, 'the clicked task docked')
    expect(document.querySelector('[data-inline-editor]')).toBeNull()
    expect(location.pathname).toBe('/')
    await r.unmount()
  })

  it('never closes by itself: Escape on the list keeps the task', async () => {
    const { r } = await list({ view: 'today' })
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const shown = docked()
    await key(here(), 'Escape')
    await waitFor(() => document.querySelector('li[aria-current="true"]') === null, 'Escape took the cursor off the list')
    expect(document.querySelector('li[aria-current="true"]')).toBeNull()
    expect(docked()).toBe(shown)
    await r.unmount()
  })

  it('stays closed once closed, until Enter opens a task again; a second Enter opens its page', async () => {
    const { r } = await list({ view: 'today' })
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    await click(document.querySelector('[data-detail-variant="panel"] [data-panel-header] [data-overlay-close]')!)
    await waitFor(() => docked() === null && !emptyPane(), 'the panel closed')
    expect(localStorage.getItem(SIDE_PANEL_CLOSED_KEY)).toBe('1')
    await key(here(), 'j')
    await key(here(), 'k')
    await waitFor(() => document.querySelector('li[aria-current="true"]') !== null, 'the cursor on the list')
    expect(docked()).toBeNull()
    expect(emptyPane()).toBeNull()
    const cursor = document.querySelector('li[aria-current="true"]')!.getAttribute('data-task-id')
    await enter()
    await waitFor(() => docked() === cursor, 'reopened with the cursor task')
    expect(localStorage.getItem(SIDE_PANEL_CLOSED_KEY)).toBeNull()
    await enter()
    await waitFor(() => location.pathname === `/task/${cursor}`, 'the task page')
    await r.unmount()
  })

  it('remembers being closed across a remount', async () => {
    localStorage.setItem(SIDE_PANEL_CLOSED_KEY, '1')
    const { r } = await list({ view: 'today' })
    await key(document.body, 'j')
    await waitFor(() => document.querySelector('li[aria-current="true"]') !== null, 'the cursor on the list')
    expect(docked()).toBeNull()
    expect(emptyPane()).toBeNull()
    await r.unmount()
  })

  it('Escape inside the panel closes it', async () => {
    const { r } = await list({ view: 'today' })
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const close = document.querySelector<HTMLElement>('[data-detail-variant="panel"] [data-overlay-close]')!
    close.focus()
    await key(close, 'Escape')
    await waitFor(() => docked() === null, 'closed')
    expect(localStorage.getItem(SIDE_PANEL_CLOSED_KEY)).toBe('1')
    await r.unmount()
  })

  it('the empty pane has its own Close', async () => {
    const { r } = await list({ view: 'today' })
    await waitFor(() => !!emptyPane(), 'the empty pane')
    await click(emptyPane()!.querySelector('[data-side-panel-close]')!)
    await waitFor(() => !emptyPane(), 'closed')
    await r.unmount()
  })

  it('applies to projects too', async () => {
    const project = 'p1'
    await db.projects.put({ id: project, name: 'House', color: '#808080', parent_id: null, order: 0, created_at: 1, deleted_at: null } as never)
    const { a, r } = await list({ view: 'project', id: project })
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === a, 'docked in the project')
    await r.unmount()
  })

  it('the Inbox keeps the side panel with its own empty pane and Escape keeps the task', async () => {
    const { r } = await list({ view: 'inbox' })
    await waitFor(() => !!emptyPane(), 'the empty pane')
    expect(emptyPane()!.textContent).toContain('process all 2')
    expect(emptyPane()!.querySelector('[data-side-panel-close]')).not.toBeNull()
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const shown = docked()
    await key(here(), 'Escape')
    await waitFor(() => document.querySelector('li[aria-current="true"]') === null, 'Escape took the cursor off the list')
    expect(docked()).toBe(shown)
    await r.unmount()
  })

  it('from 600 to 899 px a task opens as a sheet over the list (tablet-layouts D2)', async () => {
    viewport(899)
    const { r } = await list({ view: 'today' })
    expect(emptyPane()).toBeNull()
    await key(document.body, 'j')
    await enter()
    await waitFor(() => !!docked(), 'the task in the sheet')
    expect(location.pathname).not.toMatch(/^\/task\//)
    expect(new URLSearchParams(location.search).get('task')).toBe(docked())
    await r.unmount()
  })

  it('a phone-width window keeps the task page', async () => {
    viewport(599)
    const { r } = await list({ view: 'today' })
    await key(document.body, 'j')
    await enter()
    await waitFor(() => location.pathname.startsWith('/task/'), 'the task page')
    expect(docked()).toBeNull()
    await r.unmount()
  })

  it('the Filter view docks its results', async () => {
    await setTaskOpen('panel')
    const a = await createTask({ title: 'Plan sprint', priority: 1 })
    const r = await render(<><FilterView initialQuery="p1" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!row('Plan sprint'), 'the result')
    await click(row('Plan sprint').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === a, 'docked beside the results')
    await r.unmount()
  })
})

describe('the resize handle', () => {
  it('widens with ← and resets with Home, kept on this device', async () => {
    const { r } = await list({ view: 'today' })
    await waitFor(() => !!emptyPane(), 'the empty pane')
    const handle = emptyPane()!.querySelector<HTMLElement>('[data-panel-resize]')!
    expect(handle.getAttribute('role')).toBe('separator')
    expect(handle.getAttribute('aria-label')).toBe('Resize the task panel')
    handle.focus()
    await key(handle, 'ArrowLeft', { shiftKey: true })
    const stored = Number(localStorage.getItem(PANEL_WIDTH_KEY))
    expect(stored).toBeGreaterThanOrEqual(22 * 16)
    expect(document.documentElement.style.getPropertyValue('--task-panel-w')).toBe(`${stored}px`)
    await key(handle, 'Home')
    expect(localStorage.getItem(PANEL_WIDTH_KEY)).toBeNull()
    expect(document.documentElement.style.getPropertyValue('--task-panel-w')).toBe('')
    await r.unmount()
  })

  it('applies the stored width when a split opens', async () => {
    localStorage.setItem(PANEL_WIDTH_KEY, '640')
    const { r } = await list({ view: 'today' })
    await waitFor(() => !!emptyPane(), 'the empty pane')
    expect(document.documentElement.style.getPropertyValue('--task-panel-w')).toBe('640px')
    await r.unmount()
  })
})
