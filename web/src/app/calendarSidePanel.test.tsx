// @vitest-environment happy-dom
// The calendar and "Open tasks: In a side panel" (OpenSpec change calendar-side-panel,
// GitHub issue #3161): from the side panel's width a task opened in Day, Week, Month or
// Plan, and in a project's Calendar layout, shows in the shell's panel slot in place of
// the planning list; closing it brings the planning list back if it was open. Narrower
// screens and the other preferences keep opening the page.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { saveViewMode } from '../lib/sections'
import { setServerRowClick } from '../lib/rowClickPref'
import { setCurrentUserId } from '../lib/sharing'
import { setTaskOpen } from '../lib/userPrefs'
import { click, minWidthPx, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { PLAN_OPEN_KEY } from './calendar/PlanPanel'
import { panelOccupant, resetPanel } from './panel'
import { PanelHost } from './PanelHost'
import { TaskListView } from './TaskListView'

const original = window.matchMedia
const maxWidthPx = (q: string) => { const m = /max-width:\s*([\d.]+)(px|rem)/.exec(q)!; return Number(m[1]) * (m[2] === 'rem' ? 16 : 1) }
function viewport(px: number) {
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? true : /pointer:\s*coarse/.test(q) ? false
      : /max-width/.test(q) ? px <= maxWidthPx(q) : minWidthPx(q) <= px,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  // Calendar events answer 404 (no subscriptions); the header's public links, none.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  setCurrentUserId('me')
  resetPanel()
  localStorage.clear()
  viewport(1280)
  setServerRowClick('open')
})
afterEach(() => {
  window.matchMedia = original
  setServerRowClick('select')
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const mouseClick = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
const docked = () => document.querySelector<HTMLElement>('[data-detail-variant="panel"]')?.getAttribute('data-detail-for') ?? null
const planShown = () => { const o = panelOccupant(); return o?.kind === 'custom' && o.key === 'calendar-plan' }

describe('the calendar with the side panel (calendar-side-panel)', () => {
  it('a task opened in Day replaces the planning list, and closing it brings the list back', async () => {
    await setTaskOpen('panel')
    localStorage.setItem(PLAN_OPEN_KEY, '1')
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(planShown, 'the planning list')
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe('/day/2026-10-14')
    expect(document.querySelector('[data-panel-frame="calendar-plan"]')).toBeNull()

    await click(document.querySelector('[data-detail-variant="panel"] [data-panel-header] [data-overlay-close]')!)
    await waitFor(planShown, 'the planning list back')
    expect(docked()).toBeNull()
    await r.unmount()
  })

  it('without the planning list, closing the task leaves the slot empty', async () => {
    await setTaskOpen('panel')
    history.replaceState(null, '', '/month/2026-10-14')
    const id = await createTask({ title: 'Pay rent', due: { date: '2026-10-16' } })
    const r = await render(<><MonthView /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-month-task="${id}"]`), 'the row')
    await mouseClick(r.container.querySelector(`[data-month-task="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe('/month/2026-10-14')
    await click(document.querySelector('[data-detail-variant="panel"] [data-panel-header] [data-overlay-close]')!)
    await waitFor(() => panelOccupant() === null, 'the slot empty')
    expect(document.querySelector('[data-split-empty]')).toBeNull()
    await r.unmount()
  })

  it('in a project\'s Calendar layout too', async () => {
    await setTaskOpen('panel')
    localStorage.setItem('ot.calendar.mode', 'day')
    const home = await createProject({ name: 'Home' })
    await saveViewMode(home, 'calendar')
    history.replaceState(null, '', `/project/${home}`)
    const id = await createTask({ title: 'Fix the door', project_id: home, due: { date: '2026-10-14', time: '10:00' } })
    const r = await render(<><TaskListView route={{ view: 'project', id: home }} /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    // The calendar keeps the slot for the planning list: no "No task selected" beside it.
    expect(document.querySelector('[data-split-empty]')).toBeNull()
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => docked() === id, 'the task in the side panel')
    expect(location.pathname).toBe(`/project/${home}`)
    await r.unmount()
  })

  it('a phone still opens the task page', async () => {
    await setTaskOpen('panel')
    viewport(390)
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })

  it('the page preference still opens the task page', async () => {
    await setTaskOpen('page')
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r2 = await render(<><CalendarView mode="day" /><PanelHost user={{ id: 'me' }} /></>)
    await waitFor(() => !!r2.container.querySelector(`[data-block="${id}"]`), 'the block')
    await mouseClick(r2.container.querySelector(`[data-block="${id}"]`)!)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    expect(docked()).toBeNull()
    await r2.unmount()
  })
})
