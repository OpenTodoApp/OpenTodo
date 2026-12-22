// @vitest-environment happy-dom
// A popover a row opens (the Schedule picker) is drawn outside the row, but React passes its
// events up to the row: a double-click in the picker opened the task's details (#3293).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { setTaskOpen } from '../../lib/userPrefs'
import { minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../../ui/test-utils'
import { PanelHost } from '../PanelHost'
import { closeTaskPanel, resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import { SavedViewRoute } from '../SavedViewView'
import { FilterView } from '../FilterView'
import { createView } from '../../lib/views'
import { openedTask, resetTaskPage } from '../taskPage.testkit'

let width: number
let coarse: boolean
beforeEach(async () => {
  mockFetch(noPublicLinks)
  width = 1440
  coarse = false
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? !coarse : /pointer:\s*coarse/.test(q) ? coarse : minWidthPx(q) <= width,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {},
  }))
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => width })
  await db.delete()
  await db.open()
  resetDeviceId()
  setCurrentUserId('me')
  localStorage.clear()
  resetPanel()
  resetTaskPage()
})
afterEach(() => {
  resetPanel()
  vi.unstubAllGlobals()
})

const row = (id: string) => document.querySelector<HTMLElement>(`li[data-task-id="${id}"]`)!
const title = (id: string) => row(id).querySelector<HTMLElement>('[data-row-title]')!
const action = (id: string, name: string) => row(id).querySelector<HTMLElement>(`[data-row-action="${name}"]`)
const editor = () => document.querySelector<HTMLInputElement>('[data-inline-title]')
const panel = () => document.querySelector('[data-detail-for]')?.getAttribute('data-detail-for') ?? null
const menuItem = (id: string) => document.querySelector<HTMLElement>(`[role="menuitem"][data-action="${id}"]`)

async function click(el: Element, { pointerType = 'mouse', at = 1_000 } = {}) {
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType, pointerId: 1, button: 0 }))
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType, pointerId: 1, button: 0 }))
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    Object.defineProperty(event, 'timeStamp', { value: at })
    el.dispatchEvent(event)
  })
}
const key = (k: string, target: Element | null = document.activeElement) => act(async () => {
  (target ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: k }))
})

async function list(view: 'project' | 'inbox' = 'project') {
  const project = view === 'project' ? await createProject({ name: 'House' }) : ''
  const fields = project ? { project_id: project } : {}
  const a = await createTask({ title: 'Order the tiles', ...fields })
  const b = await createTask({ title: 'Call the plumber', ...fields })
  const c = await createTask({ title: 'Paint the hall', ...fields })
  const r = await render(<main><TaskListView route={project ? { view: 'project', id: project } : { view: 'inbox' }} /><PanelHost user={{ id: 'me' }} /></main>)
  await waitFor(() => !!row(a) && !!row(b) && !!row(c), 'task rows')
  return { a, b, c, r }
}

describe('the Schedule picker of a row (#3293)', () => {
  it('a double-click inside it neither opens the task nor reaches the row', async () => {
    const { b, r } = await list('inbox')
    await click(action(b, 'schedule')!)
    await waitFor(() => !!document.querySelector('[role="dialog"]'), 'the Schedule picker')
    const picker = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(row(b).contains(picker)).toBe(false)
    const target = picker.querySelector('input') ?? picker
    await act(async () => {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }))
      target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }))
    })
    expect(openedTask()).toBeNull()
    expect(panel()).toBeNull()
    await r.unmount()
  })

  it('a double-click on the row itself still opens the task', async () => {
    const { b, r } = await list('inbox')
    await act(async () => { title(b).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 })) })
    await waitFor(() => openedTask() === b, 'the task page')
    await r.unmount()
  })
})
