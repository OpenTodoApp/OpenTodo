// @vitest-environment happy-dom
// The Inbox as list | detail (OpenSpec change inbox-split): from 1024 px the task under
// the cursor shows beside the list, from 1440 px "No task selected" stands in while there
// is none (task-list-width D4),
// Enter opens the task's page, P processes the Inbox, and each row says where its task
// came from. Narrower, the Inbox is a plain list and a task opens as its page.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTaskOpen } from '../lib/userPrefs'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import { click, flush, key, mockFetch, noPublicLinks, render, waitFor, minWidthPx } from '../ui/test-utils'
import { resetPanel } from './panel'
import { PanelHost } from './PanelHost'
import { TaskListView } from './TaskListView'
import { selectTask } from './signals'

const original = window.matchMedia
let width = 1440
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
  resetPanel()
  localStorage.clear()
  history.replaceState(null, '', '/')
  viewport(1440)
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

const pane = () => document.querySelector<HTMLElement>('[data-split-empty]')
const docked = () => document.querySelector<HTMLElement>('[data-detail-variant="panel"]')?.getAttribute('data-detail-for') ?? null
const row = (title: string) => [...document.querySelectorAll<HTMLElement>('li[data-task-id]')].find((li) => li.querySelector('[data-row-title]')?.textContent === title)!

async function inbox() {
  const a = await createTask({ title: 'Look into a standing desk' })
  const b = await createTask({ title: 'Re: offer for the attic', origin: { kind: 'email', id: '<m1@example.org>' } })
  const r = await render(<><TaskListView route={{ view: 'inbox' }} /><PanelHost user={{ id: 'me' }} /></>)
  await waitFor(() => document.querySelectorAll('li[data-task-id]').length === 2, 'two rows')
  await flush()
  return { a, b, r }
}

describe('Inbox split', () => {
  it('shows "No task selected" beside the list, then the task under the cursor', async () => {
    const { a, b, r } = await inbox()
    await waitFor(() => !!pane(), 'the empty pane')
    expect(pane()!.textContent).toContain('No task selected')
    expect(pane()!.textContent).toContain('process all 2, one at a time')
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const first = docked()
    expect([a, b]).toContain(first)
    expect(pane()).toBeNull()
    await key(document.activeElement ?? document.body, 'j')
    await waitFor(() => docked() !== first, 'the next task docked')
    // Esc empties the pane and clears the cursor.
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => !!pane(), 'the empty pane again')
    expect(document.querySelector('li[aria-current="true"]')).toBeNull()
    await r.unmount()
  })

  it('a task selected before the list has loaded docks once its row arrives', async () => {
    // The cursor is often set before the rows load (a return from the task page, a notification).
    await createTask({ title: 'Look into a standing desk' })
    const dentist = await createTask({ title: 'Book the dentist' })
    selectTask.set(dentist)
    const r = await render(<><TaskListView route={{ view: 'inbox' }} /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => docked() === dentist, 'the selected task beside the list')
    await r.unmount()
  })

  it('ticking rows opens nothing: the pane stays empty until the ticks clear', async () => {
    const { r } = await inbox()
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    const cursor = docked()
    await key(document.activeElement ?? document.body, 'x')
    await waitFor(() => !!pane(), 'the empty pane while ticking')
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => docked() === cursor, 'the cursor task back beside the list')
    await r.unmount()
  })

  it('a click shows the task beside the list, and Enter opens its page', async () => {
    const { b, r } = await inbox()
    await click(row('Re: offer for the attic').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === b, 'the clicked task docked')
    await enter()
    await waitFor(() => location.pathname === `/task/${b}`, 'the task page')
    await r.unmount()
  })

  it('The cursor beside the docked task: focus on the row does not reveal its actions over the title (inbox-row-polish D1)', async () => {
    const { b, r } = await inbox()
    await click(row('Re: offer for the attic').querySelector('[data-row-open]')!)
    await waitFor(() => docked() === b, 'the clicked task docked')
    const li = row('Re: offer for the attic')
    expect(li.contains(document.activeElement)).toBe(true)
    const cluster = li.querySelector<HTMLElement>('[data-row-actions]')
    if (cluster) {
      expect(cluster.contains(document.activeElement)).toBe(false)
      expect(cluster.className).not.toMatch(/group-focus-within/)
    }
    await r.unmount()
  })

  it('says how much is left to sort, and Process is the primary action with P', async () => {
    const { r } = await inbox()
    expect(document.querySelector('header')!.textContent).toContain('2 to sort')
    const process = document.querySelector<HTMLButtonElement>('[data-triage-start]')!
    expect(process.className).toContain('primary')
    expect(process.textContent).toContain('Process')
    await key(document.body, 'p')
    await waitFor(() => location.pathname === '/triage', 'the triage page')
    await r.unmount()
  })

  it('a row is the list row: no source line, the origin at its end (rows-one-system D1)', async () => {
    const { r } = await inbox()
    expect(document.querySelector('[data-row-source]')).toBeNull()
    expect(row('Re: offer for the attic').querySelector('[data-row-trailing] [data-origin="email"]')).toBeTruthy()
    expect(row('Look into a standing desk').querySelector('[data-row-trailing] [data-origin]')).toBeNull()
    await r.unmount()
  })

  it('between 1024 and 1440 px the pane is there only while a task is under the cursor', async () => {
    viewport(1280)
    const { a, b, r } = await inbox()
    expect(pane()).toBeNull()
    expect(docked()).toBeNull()
    await key(document.body, 'j')
    await waitFor(() => docked() !== null, 'a docked task')
    expect([a, b]).toContain(docked())
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => docked() === null, 'the docked task gone')
    expect(pane()).toBeNull()
    expect(document.querySelector('li[aria-current="true"]')).toBeNull()
    await r.unmount()
  })

  it('below 1024 px the Inbox is a plain list and a task opens as its page', async () => {
    viewport(900)
    const { a, b, r } = await inbox()
    expect(pane()).toBeNull()
    await key(document.body, 'j')
    await waitFor(() => !!document.querySelector('li[aria-current="true"]'), 'the cursor row')
    expect(docked()).toBeNull()
    const id = document.querySelector<HTMLElement>('li[aria-current="true"]')!.dataset.taskId!
    expect([a, b]).toContain(id)
    await enter()
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })
})

// These tests open tasks as pages: the side panel became the default with calm-precise-desktop (D6).
beforeEach(async () => { await setTaskOpen('page') })
