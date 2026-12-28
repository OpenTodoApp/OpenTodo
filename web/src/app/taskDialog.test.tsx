// @vitest-environment happy-dom
// Task details in a dialog (OpenSpec change task-dialog): with "Open tasks: In a dialog"
// a task opened from a list shows in a centred dialog over the list from 1024 px; Escape
// and a click on the scrim close it, and a narrower window keeps the task page.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logicalToday } from '../lib/dates'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { readTaskOpen, setTaskOpen } from '../lib/userPrefs'
import { click, flush, key, minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { PanelHost } from './PanelHost'
import { TaskListView } from './TaskListView'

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
  viewport(1280)
})
afterEach(() => {
  window.matchMedia = original
  resetPanel()
  vi.unstubAllGlobals()
})

const dialog = () => document.querySelector<HTMLElement>('[data-task-dialog]')
const shown = () => dialog()?.querySelector('[data-detail-variant="dialog"]')?.getAttribute('data-detail-for') ?? null
const row = (title: string) => [...document.querySelectorAll<HTMLElement>('li[data-task-id]')].find((li) => li.querySelector('[data-row-title]')?.textContent === title)!

async function today() {
  await setTaskOpen('dialog')
  const a = await createTask({ title: 'Order the tiles', due: { date: logicalToday() } })
  await createTask({ title: 'Call the plumber', due: { date: logicalToday() } })
  const r = await render(<><TaskListView route={{ view: 'today' }} /><PanelHost user={{ id: 'me' }} /></>)
  await waitFor(() => document.querySelectorAll('li[data-task-id]').length === 2, 'two rows')
  await flush()
  return { a, r }
}

describe('the dialog', () => {
  it('reads "dialog" as a choice of its own', () => {
    expect(readTaskOpen({ task_open: 'dialog' })).toBe('dialog')
  })

  it('opens the task over the list and closes with Escape', async () => {
    const { a, r } = await today()
    expect((await db.outbox.toArray()).some((o) => o.entity === 'user_prefs' && o.field === 'task_open' && o.value === 'dialog')).toBe(true)
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => shown() === a, 'the task in the dialog')
    expect(location.pathname).toBe('/')
    expect(location.search).toContain(`task=${a}`)
    expect(document.querySelectorAll('li[data-task-id]').length).toBe(2)
    expect(document.querySelector('[data-split-empty]')).toBeNull()
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => dialog() === null, 'the dialog closed')
    expect(location.search).not.toContain('task=')
    await r.unmount()
  })

  it('closes on a click outside the card', async () => {
    const { a, r } = await today()
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => shown() === a, 'the task in the dialog')
    await act(async () => { dialog()!.parentElement!.click() })
    await waitFor(() => dialog() === null, 'the dialog closed')
    await r.unmount()
  })

  it('opens a double-clicked task in the dialog, not its page (#3808)', async () => {
    const { a, r } = await today()
    const open = row('Order the tiles').querySelector<HTMLElement>('[data-row-open]')!
    await act(async () => { open.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 })) })
    await waitFor(() => shown() === a, 'the task in the dialog')
    expect(location.pathname).toBe('/')
    await r.unmount()
  })

  it('keeps the task page below 1024 px', async () => {
    viewport(900)
    const { r } = await today()
    await click(row('Order the tiles').querySelector('[data-row-open]')!)
    await waitFor(() => location.pathname.startsWith('/task/'), 'the task page')
    expect(dialog()).toBeNull()
    await r.unmount()
  })
})
