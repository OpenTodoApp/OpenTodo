// @vitest-environment happy-dom
// The calendar's chrome on a phone (OpenSpec change phone-calendar-chrome, time-blocking
// "Calendar chrome on a phone", calm-calendar): below 768 px the row under the bar holds
// Previous, a segmented Day/Week/Month and Next; Today is in the bar, Quarter and Plan and
// the Calendars toggle are items of the page's menu.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { PageActions, usePageBar } from '../ui'
import { click, key, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { resetPanel } from './panel'

const original = window.matchMedia
/** Below 768 px: no `min-width` query matches. */
function phone() {
  window.matchMedia = ((q: string) => ({
    matches: !q.includes('min-width'), media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

/** The shell's phone bar, as far as the page's menu goes. */
function Bar() {
  const bar = usePageBar()
  return bar ? <div data-phone-bar><PageActions actions={bar.actions} overflow={bar.overflow} /></div> : null
}

const names = (root: Element) => [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  // Wednesday 14 October 2026.
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  history.replaceState(null, '', '/week')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  window.matchMedia = original
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

describe('the calendar on a phone', () => {
  it('has one row under the bar: Previous, Day/Week/Month and Next; Today in the bar; Quarter and Plan in the menu', async () => {
    phone()
    const r = await render(<><Bar /><CalendarView mode="week" date="2026-10-14" /></>)
    const row = r.container.querySelector('[data-page-header] [data-page-actions]')!
    expect(names(row)).toEqual(['Previous week', 'Day', 'Week', 'Month', 'Next week'])
    const group = row.querySelector('[role="group"][aria-label="Calendar range"]')!
    expect(group.querySelector('[aria-pressed="true"]')!.textContent).toBe('Week')
    expect(names(r.container.querySelector('[data-phone-bar]')!)).toContain('Today')
    // By keyboard: the arrows move along the segments, Enter chooses; the anchor date is kept.
    const day = group.querySelector<HTMLButtonElement>('button')!
    day.focus()
    await key(day, 'ArrowRight')
    expect(document.activeElement!.textContent).toBe('Week')
    await key(document.activeElement!, 'ArrowRight')
    expect(document.activeElement!.textContent).toBe('Month')
    await click(document.activeElement as HTMLElement)
    expect(location.pathname).toBe('/month/2026-10-14')
    await r.unmount()
  })

  it('opens Plan from the page’s menu, with no segment pressed there', async () => {
    phone()
    const r = await render(<><Bar /><CalendarView mode="week" date="2026-10-14" /></>)
    await click(r.container.querySelector('[data-phone-bar] button[aria-label="More actions"]')!)
    await waitFor(() => document.querySelector('[data-calendar-range-item="plan"]') !== null, 'the range items')
    expect(document.querySelector('[data-calendar-range-item="plan"]')!.getAttribute('aria-checked')).toBe('false')
    await click(document.querySelector<HTMLElement>('[data-calendar-range-item="plan"]')!)
    expect(location.pathname).toBe('/plan/2026-10-14')
    await r.unmount()
  })

  it('moves in time from the row, and Today from the bar', async () => {
    phone()
    const r = await render(<><Bar /><MonthView date="2026-11-18" /></>)
    const row = r.container.querySelector('[data-page-header] [data-page-actions]')!
    expect(names(row)).toEqual(['Previous month', 'Day', 'Week', 'Month', 'Next month'])
    await click(row.querySelector('button[aria-label="Next month"]')!)
    expect(location.pathname).toBe('/month/2026-12-18')
    await click([...r.container.querySelectorAll('[data-phone-bar] button')].find((b) => b.textContent === 'Today')!)
    expect(location.pathname).toBe('/month')
    await r.unmount()
  })

  it('keeps the Calendars toggle in the page’s menu', async () => {
    phone()
    await db.calendarSubscriptions.put({ id: 'sub1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() })
    await db.calendarEvents.put({ id: 'ev1', subscriptionId: 'sub1', uid: 'u1', summary: 'Team sync', location: '', start: { date: '2026-10-14', time: '10:00' }, end: { date: '2026-10-14', time: '11:00' }, allDay: false, free: false })
    await setMeta('calendar.events.window', { from: '2026-09-01', to: '2026-11-30', fetchedAt: Date.now() })
    const r = await render(<><Bar /><CalendarView mode="day" date="2026-10-14" /></>)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') !== null, 'the event')
    expect(r.container.querySelector('[data-page-header] [data-calendars-toggle]')).toBeNull()
    await click(r.container.querySelector('[data-phone-bar] button[aria-label="More actions"]')!)
    await waitFor(() => document.querySelector('[role="menu"] [data-calendars-toggle]') !== null, 'the menu item')
    const item = document.querySelector<HTMLElement>('[role="menu"] [data-calendars-toggle]')!
    expect(item.textContent).toBe('Calendars')
    expect(item.getAttribute('aria-checked')).toBe('true')
    await click(item)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') === null, 'the event hidden')
    await r.unmount()
  })

  it('from 768 px shows the switch of three and the Calendars button', async () => {
    const r = await render(<CalendarView mode="week" date="2026-10-14" />)
    const header = r.container.querySelector('[data-page-header]')!
    expect([...header.querySelectorAll('[role="group"][aria-label="Calendar range"] button')].map((b) => b.textContent)).toEqual(['Day', 'Week', 'Month'])
    expect(header.querySelector('[data-calendar-range]')).toBeNull()
    await r.unmount()
  })
})
