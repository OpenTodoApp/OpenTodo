// @vitest-environment happy-dom
// The date-only tasks of Day and Week (GitHub issue 775, time-blocking "Unscheduled lane
// on a touch screen", calm-calendar D2): on a phone one folded line of chips and "+N",
// the choice kept on this device; with a mouse three rows and "+N", and nothing drawn
// for a range without date-only tasks; the strips and lanes scroll in a capped region;
// the now line stays in the hour grid, below the sticky header.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { LANE_FOLD_KEY, laneShape } from './calendar/laneFold'
import { resetPanel } from './panel'

const original = window.matchMedia
/** A phone: a coarse pointer and a 390 px window. */
function phone() {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('pointer: coarse') || q.includes('max-width'), media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

/** A computer: a fine pointer and a wide window. */
function desktop() {
  window.matchMedia = ((q: string) => ({
    matches: false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  window.matchMedia = original
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

describe('laneShape', () => {
  it('folds every non-empty lane until the device chooses "open"', () => {
    expect(laneShape(0, null)).toEqual({ toggle: false, open: true })
    expect(laneShape(1, null)).toEqual({ toggle: true, open: false })
    expect(laneShape(6, null)).toEqual({ toggle: true, open: false })
    expect(laneShape(6, 'open')).toEqual({ toggle: true, open: true })
    expect(laneShape(1, 'closed')).toEqual({ toggle: true, open: false })
    expect(laneShape(0, 'closed')).toEqual({ toggle: false, open: true })
  })
})

describe('the unscheduled lane on a phone (issue 775)', () => {
  it('folds six tasks into one line of chips, opens on a tap and remembers the choice', async () => {
    phone()
    for (let i = 0; i < 6; i++) await createTask({ title: `Loose ${i}`, due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector('[data-lane-toggle="2026-10-14"]'), 'the fold header')
    const toggle = r.container.querySelector<HTMLButtonElement>('[data-lane-toggle="2026-10-14"]')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toContain('Unscheduled')
    expect(toggle.querySelectorAll('[data-lane-chip]')).toHaveLength(6)
    expect(r.container.querySelectorAll('[data-lane-task]')).toHaveLength(0)
    // Folded, the header is still inside the lane's drop target.
    expect(toggle.closest('[data-drop-lane="2026-10-14"]')).toBeTruthy()
    // The strips and lanes sit in one capped scroll region of the sticky header.
    const region = r.container.querySelector<HTMLElement>('[data-lane-region]')!
    expect(region.style.maxHeight).toContain('min(')
    expect(region.className).toContain('overflow-y-auto')

    await click(toggle)
    await waitFor(() => r.container.querySelectorAll('[data-lane-task]').length === 6, 'the rows shown')
    expect(r.container.querySelector('[data-lane-toggle="2026-10-14"]')!.getAttribute('aria-expanded')).toBe('true')
    expect(localStorage.getItem(LANE_FOLD_KEY)).toBe('open')
    await r.unmount()

    // Reopened on this device: still open.
    const again = await render(<CalendarView mode="day" />)
    await waitFor(() => again.container.querySelectorAll('[data-lane-task]').length === 6, 'open after a reload')
    await click(again.container.querySelector<HTMLButtonElement>('[data-lane-toggle]')!)
    await waitFor(() => again.container.querySelectorAll('[data-lane-task]').length === 0, 'folded again')
    expect(localStorage.getItem(LANE_FOLD_KEY)).toBe('closed')
    await again.unmount()
  })

  it('folds a short lane too', async () => {
    phone()
    await createTask({ title: 'Loose', due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector('[data-lane-toggle="2026-10-14"]'))
    expect(r.container.querySelectorAll('[data-lane-task]')).toHaveLength(0)
    await r.unmount()
  })

  it('shows three rows and "+3" with a fine pointer on a wide window, the rest on this device until folded', async () => {
    desktop()
    for (let i = 0; i < 6; i++) await createTask({ title: `Loose ${i}`, due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelectorAll('[data-lane-task]').length === 3)
    expect(r.container.querySelector('[data-lane-toggle]')).toBeNull()
    expect(r.container.querySelector('[data-lane-region]')).toBeNull()
    const more = r.container.querySelector<HTMLButtonElement>('[data-lane-more="2026-10-14"]')!
    expect(more.textContent).toBe('+3 more')
    await click(more)
    await waitFor(() => r.container.querySelectorAll('[data-lane-task]').length === 6, 'all six')
    await r.unmount()
  })

  it('counts all-day events and tasks in one limit of three rows, with one "+N more"', async () => {
    desktop()
    await db.calendarSubscriptions.put({ id: 'sub1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() })
    await db.calendarEvents.bulkPut([0, 1].map((i) => ({ id: `ad${i}`, subscriptionId: 'sub1', uid: `u${i}`, summary: `Holiday ${i}`, location: '', start: { date: '2026-10-14' }, end: { date: '2026-10-15' }, allDay: true, free: false })))
    await setMeta('calendar.events.window', { from: '2026-09-01', to: '2026-11-30', fetchedAt: Date.now() })
    for (let i = 0; i < 2; i++) await createTask({ title: `Loose ${i}`, due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelectorAll('[data-event-chip]').length === 2 && r.container.querySelectorAll('[data-lane-task]').length === 1)
    expect(r.container.querySelector('[data-all-day-more]')).toBeNull()
    expect(r.container.querySelector('[data-lane-more="2026-10-14"]')!.textContent).toBe('+1 more')
    await r.unmount()
  })

  it('draws no all-day row for a range without date-only tasks', async () => {
    desktop()
    await createTask({ title: 'Timed', due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector('[data-block]'))
    expect(r.container.querySelector('[data-drop-lane]')).toBeNull()
    expect(r.container.textContent).not.toContain('Unscheduled')
    expect(r.container.textContent).not.toContain('all day')
    await r.unmount()
  })

  it('draws the now line inside the hour grid, its own layer below the sticky header', async () => {
    phone()
    await createTask({ title: 'Loose', due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector('[data-now-line]'))
    const grid = r.container.querySelector('[data-calendar-grid]')!
    expect(grid.contains(r.container.querySelector('[data-now-line]'))).toBe(true)
    expect(grid.className).toContain('isolate')
    expect(grid.contains(r.container.querySelector('[data-drop-lane]'))).toBe(false)
    await r.unmount()
  })
})
