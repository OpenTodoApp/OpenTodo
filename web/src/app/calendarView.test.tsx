// @vitest-environment happy-dom
// Calendar is one destination (OpenSpec change ux-overhaul, time-blocking "Day
// and Week calendar views"): it remembers Day or Week per device, renders through
// the page template, and its planning list lives in the shell's panel slot.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTaskOpen } from '../lib/userPrefs'
import { readCalendarMode } from '../lib/calendarMode'
import { db, setMeta } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { click, flush, key, render, minWidthPx, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { PlanView } from './PlanView'
import { panelOccupant, resetPanel } from './panel'
import { PanelHost } from './PanelHost'
import { parseRoute } from './router'
import { setServerRowClick } from '../lib/rowClickPref'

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
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})


describe('one Calendar destination', () => {
  it('remembers Day or Week for /calendar and renders the range controls in the page header', async () => {
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => localStorage.getItem('ot.calendar.mode') === 'week', 'the mode remembered')
    expect(localStorage.getItem('ot.calendar.mode')).toBe('week')
    expect(readCalendarMode()).toBe('week')
    expect(parseRoute('/calendar')).toEqual({ view: 'week' })
    expect(r.container.querySelector('[data-calendar-page="week"]')).toBeTruthy()
    // The page fills the column and its grid scrolls: on a phone the add button's room is at the end of that scroller (phone-fab-scroll-room).
    expect(r.container.querySelector('[data-calendar-page="week"]')!.classList.contains('page-fill')).toBe(true)
    expect(r.container.querySelector('[data-calendar-scroller]')!.classList.contains('add-room-end')).toBe(true)

    const header = r.container.querySelector('[data-page-header]')!
    expect(header).toBeTruthy()
    expect(r.container.querySelectorAll('h1')).toHaveLength(1)
    expect(header.querySelector('[role="group"][aria-label="Range"]')).toBeTruthy()
    expect(header.querySelector('[role="group"][aria-label="Calendar range"] [aria-pressed="true"]')?.textContent).toBe('Week')
    expect(header.querySelector('[data-help-screen="calendar"]')).toBeTruthy()

    await r.rerender(<CalendarView mode="day" />)
    await waitFor(() => readCalendarMode() === 'day', 'Day remembered')
    expect(readCalendarMode()).toBe('day')
    expect(parseRoute('/calendar')).toEqual({ view: 'day' })
    await r.unmount()
  })

  it('Plan from a list opens the planning list in the panel slot, with a picker for its source', async () => {
    await createTask({ title: 'Renew passport' })
    const home = await createProject({ name: 'Home' })
    await createTask({ title: 'Paint the fence', project_id: home })
    const r = await render(<><CalendarView mode="day" /><PanelHost /></>)
    await waitFor(() => !!r.container.querySelector('[data-page-header] button[aria-label="More actions"]'), 'the page header')
    expect(document.querySelector('[data-panel-frame]')).toBeNull()

    await click(r.container.querySelector('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Plan from a list')), 'the actions menu')
    const plan = [...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent?.includes('Plan from a list'))!
    expect(plan).toBeTruthy()
    await click(plan)
    await waitFor(() => { const o = panelOccupant(); return o?.kind === 'custom' && o.key === 'calendar-plan' }, 'the planning list in the panel')
    expect(panelOccupant()).toMatchObject({ kind: 'custom', key: 'calendar-plan' })
    await waitFor(() => document.querySelector('[data-panel-frame="calendar-plan"] [data-tray-task]') !== null)
    const frame = document.querySelector('[data-panel-frame="calendar-plan"]')!
    // Inbox is the default source; the picker is the design-system Combobox.
    expect([...frame.querySelectorAll('[data-tray-task]')].map((b) => b.textContent)).toEqual(['Renew passport'])
    const source = frame.querySelector('button[aria-label="Plan from"]')!
    expect(source.textContent).toContain('Inbox')
    await click(source)
    await waitFor(() => document.querySelector('[role="option"]') !== null)
    await click([...document.querySelectorAll('[role="option"]')].find((e) => e.textContent?.trim() === 'Home')!)
    await waitFor(() => [...frame.querySelectorAll('[data-tray-task]')].map((b) => b.textContent).join() === 'Paint the fence')
    expect(localStorage.getItem('opentodo.calendar.tray')).toBe(`project:${home}`)

    // Escape empties the slot; the menu item reads "Plan from a list" again.
    await key(document.body, 'Escape')
    await waitFor(() => panelOccupant() === null)
    expect(document.querySelector('[data-panel-frame]')).toBeNull()
    await r.unmount()
  })
})

// Subscribed calendars in Day and Week (OpenSpec change calendar-feeds, tasks 6.2
// and 6.3): events share lanes and the overlap marker with task blocks, never count
// toward capacity, are read-only, and hide with a per-device toolbar toggle.
describe('calendar events', () => {
  const sub = { id: 'sub1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() }
  const sync = { id: 'ev1', subscriptionId: 'sub1', uid: 'u1', summary: 'Team sync', location: 'Room 4', start: { date: '2026-10-14', time: '10:00' }, end: { date: '2026-10-14', time: '11:00' }, allDay: false, free: false }
  const offsite = { id: 'ev2', subscriptionId: 'sub1', uid: 'u2', summary: 'Offsite', location: '', start: { date: '2026-10-14' }, end: { date: '2026-10-16' }, allDay: true, free: false }

  async function seed(fetchedAt = Date.now(), window = { from: '2026-09-01', to: '2026-11-30' }) {
    await db.calendarSubscriptions.put(sub)
    await db.calendarEvents.bulkPut([sync, offsite])
    await setMeta('calendar.events.window', { ...window, fetchedAt })
  }

  it('lays out an event next to a task with the overlap marker, without counting it', async () => {
    await seed()
    await createTask({ title: 'Call Ana', due: { date: '2026-10-14', time: '10:30' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') !== null && r.container.querySelector('[data-block]') !== null)
    const ev = r.container.querySelector('[data-event="ev1"]')!
    expect(ev.hasAttribute('data-overlap')).toBe(true)
    expect(r.container.querySelector('[data-block]')!.hasAttribute('data-overlap')).toBe(true)
    expect([...ev.childNodes].filter((n) => !(n as Element).hasAttribute?.('aria-hidden')).map((n) => n.textContent).join('')).toBe('Team sync, 10:00 to 11:00, Room 4, Work')
    expect(r.container.querySelector('[data-capacity]')!.textContent).toContain('30m / 8h')
    // The all-day strip shows the two-day event on this day.
    expect(r.container.querySelector('[data-all-day="2026-10-14"] [data-event-chip="ev2"]')?.textContent).toBe('Offsite')
    await r.unmount()
  })

  it('is read-only: dragging writes nothing, Tab reaches it and Enter opens the details', async () => {
    await seed()
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') !== null)
    const before = await db.outbox.count()
    const ev = r.container.querySelector<HTMLButtonElement>('[data-event="ev1"]')!
    ev.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientY: 10 }))
    window.dispatchEvent(new PointerEvent('pointermove', { clientY: 200 }))
    window.dispatchEvent(new PointerEvent('pointerup', { clientY: 200 }))
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- it proves that nothing is written, and no event marks "no write"
    await flush(30)
    expect(await db.outbox.count()).toBe(before)
    expect(ev.tabIndex).toBe(0)
    ev.focus()
    await click(ev)
    await waitFor(() => document.querySelector('[data-event-details]') !== null)
    expect(document.querySelector('[data-event-details]')!.textContent).toContain('Room 4')
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => document.querySelector('[data-event-details]') === null)

    const axe = (await import('axe-core')).default
    for (const theme of ['light', 'dark']) {
      document.documentElement.dataset.theme = theme
      const res = await axe.run(r.container, { rules: { 'color-contrast': { enabled: false } } })
      expect(res.violations.map((v) => v.id)).toEqual([])
    }
    delete document.documentElement.dataset.theme
    await r.unmount()
  })

  it('the Calendars toggle hides events on this device and survives a reload of the view', async () => {
    await seed()
    let r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') !== null)
    await click(r.container.querySelector('[data-calendars-menu]')!)
    await waitFor(() => document.querySelector('[role="menu"] [data-calendars-toggle]') !== null, 'the Calendars menu')
    const toggle = document.querySelector('[role="menu"] [data-calendars-toggle]')!
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await click(toggle)
    await waitFor(() => r.container.querySelector('[data-event="ev1"]') === null)
    expect(r.container.querySelector('[data-event-chip]')).toBeNull()
    await r.unmount()
    r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-calendars-menu]')?.classList.contains('text-muted') === true)
    expect(r.container.querySelector('[data-event="ev1"]')).toBeNull()
    await r.unmount()
  })

  it('says how old the cache is, and when days are outside it offline', async () => {
    await seed(Date.now() - 60 * 60 * 1000)
    let r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-calendars-status]') !== null)
    expect(r.container.querySelector('[data-calendars-status]')!.textContent).toBe('Calendars as of 11:00')
    expect(r.container.querySelector('[data-event="ev1"]')).toBeTruthy()
    await r.unmount()

    await setMeta('calendar.events.window', { from: '2026-12-01', to: '2026-12-31', fetchedAt: Date.now() })
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-calendars-status]') !== null)
    expect(r.container.querySelector('[data-calendars-status]')!.textContent).toBe('Calendars unavailable offline for these days')
    vi.restoreAllMocks()
    await r.unmount()
  })

  it('names a calendar sync account that stopped syncing, linking to its settings (issue 3044)', async () => {
    await seed()
    const since = new Date(2026, 9, 14, 9, 5).getTime()
    await db.calendarSubscriptions.put({ ...sub, managed: true, connectionId: 'c1', connectionName: 'Fastmail', syncState: 'failed', syncedAt: since })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector('[data-calendars-status="sync"]') !== null)
    const line = r.container.querySelector('[data-calendars-status="sync"]')!
    expect(line.textContent).toBe('Fastmail hasn’t synced since 09:05')
    expect(line.getAttribute('href')).toBe('/settings/integrations/calendars')
    await r.unmount()
    await db.calendarSubscriptions.put({ ...sub, managed: true, connectionId: 'c1', connectionName: 'Fastmail', syncedAt: since })
    const ok = await render(<CalendarView mode="day" />)
    await waitFor(() => ok.container.querySelector('[data-event="ev1"]') !== null)
    expect(ok.container.querySelector('[data-calendars-status="sync"]')).toBeNull()
    await ok.unmount()
  })
})

describe('Click a task to: Open details (calendar-click-open, GitHub issue #3161)', () => {
  afterEach(() => setServerRowClick('select'))
  const mouseClick = (el: Element, detail: number) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })) })

  it('a click on a block opens the task; under Select it only selects', async () => {
    history.replaceState(null, '', '/day/2026-10-14')
    const id = await createTask({ title: 'Call the bank', due: { date: '2026-10-14', time: '15:00' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => !!r.container.querySelector(`[data-block="${id}"]`), 'the block')
    const block = () => r.container.querySelector(`[data-block="${id}"]`)!
    await mouseClick(block(), 1)
    expect(location.pathname).toBe('/day/2026-10-14')
    expect(block().getAttribute('aria-pressed') ?? block().className).toMatch(/true|ring/)

    setServerRowClick('open')
    // The second click of a double-click opens nothing of its own.
    await mouseClick(block(), 2)
    expect(location.pathname).toBe('/day/2026-10-14')
    await mouseClick(block(), 1)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })

  it('a click on a Month row opens the task', async () => {
    setServerRowClick('open')
    history.replaceState(null, '', '/month/2026-10-14')
    const id = await createTask({ title: 'Pay rent', due: { date: '2026-10-16' } })
    const r = await render(<MonthView />)
    await waitFor(() => !!r.container.querySelector(`[data-month-task="${id}"]`), 'the row')
    await mouseClick(r.container.querySelector(`[data-month-task="${id}"]`)!, 1)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })

  it('a click on a Plan row opens the task', async () => {
    setServerRowClick('open')
    history.replaceState(null, '', '/plan/2026-10-14')
    const id = await createTask({ title: 'Book the hall', due: { date: '2026-10-15' } })
    const r = await render(<PlanView date="2026-10-14" />)
    await waitFor(() => !!r.container.querySelector(`[data-plan-task="${id}"]`), 'the row')
    await mouseClick(r.container.querySelector(`[data-plan-task="${id}"]`)!, 1)
    await waitFor(() => location.pathname === `/task/${id}`, 'the task page')
    await r.unmount()
  })
})

describe('Week on a phone (ux-overhaul, time-blocking "Week on a phone")', () => {
  const original = window.matchMedia
  afterEach(() => { window.matchMedia = original })
  it('lists the days vertically with their tasks and renders no seven-column grid below 640 px', async () => {
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 390, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    await createTask({ title: 'Timed one', due: { date: '2026-10-15', time: '09:30' }, estimate_minutes: 30 })
    await createTask({ title: 'Loose one', due: { date: '2026-10-15' } })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => !!r.container.querySelector('[data-week-agenda]') && r.container.querySelectorAll('[data-agenda-task]').length === 2)
    // The empty days fold into one line per run (calm-calendar): the 15th has tasks, the days around it do not.
    expect([...r.container.querySelectorAll('[data-week-agenda] > section')].map((e) => e.getAttribute('data-agenda-empty') ?? e.getAttribute('data-agenda-day')))
      .toEqual(['2026-10-11 2026-10-12 2026-10-13 2026-10-14', '2026-10-15', '2026-10-16 2026-10-17'])
    expect(r.container.querySelector('[data-drop-day]')).toBeNull()
    const rows = [...r.container.querySelectorAll('[data-agenda-day="2026-10-15"] [data-agenda-task]')].map((b) => b.textContent)
    expect(rows[0]).toContain('all day')
    expect(rows[0]).toContain('Loose one')
    expect(rows[1]).toContain('Timed one')
    expect(rows[1]).toMatch(/9:30|09:30/)
    // Tapping selects, Enter opens the task as its page.
    const timed = r.container.querySelector<HTMLButtonElement>('[data-agenda-day="2026-10-15"] [data-agenda-task]:last-child')!
    await click(timed)
    expect(timed.className).toContain('ring-accent')
    await key(timed, 'Enter')
    await waitFor(() => location.pathname.startsWith('/task/'))
    await r.unmount()
  })
})

describe('Week as a time grid on a phone (#2724)', () => {
  const original = window.matchMedia
  afterEach(() => { window.matchMedia = original })
  const touch = (el: Element, type: 'touchstart' | 'touchend', x: number, y: number) => {
    const ev = new Event(type, { bubbles: true }) as Event & Record<string, unknown>
    const point = [{ clientX: x, clientY: y }]
    Object.assign(ev, type === 'touchstart' ? { touches: point, changedTouches: point } : { touches: [], changedTouches: point })
    el.dispatchEvent(ev)
  }
  it('shows three days from the anchor as a time grid, and a swipe moves three days', async () => {
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 390, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    await setMeta('calendar.grid', { phoneWeekGrid: true })
    const timed = await createTask({ title: 'Timed one', due: { date: '2026-10-15', time: '09:30' }, estimate_minutes: 30 })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.querySelector(`[data-block="${timed}"]`) !== null, 'the block in the grid')
    expect([...r.container.querySelectorAll<HTMLElement>('[data-drop-day]')].map((c) => c.dataset.dropDay)).toEqual(['2026-10-14', '2026-10-15', '2026-10-16'])
    expect(r.container.querySelector('[data-week-agenda]')).toBeNull()
    expect(r.container.querySelector('[aria-label="Next days"]')).toBeTruthy()
    const scroller = r.container.querySelector('[data-calendar-scroller]')!
    // Mostly vertical: a scroll, not a swipe.
    touch(scroller, 'touchstart', 300, 300)
    touch(scroller, 'touchend', 220, 100)
    await flush()
    expect(location.pathname).not.toContain('2026-10-17')
    touch(scroller, 'touchstart', 300, 300)
    touch(scroller, 'touchend', 150, 310)
    await waitFor(() => location.pathname.includes('2026-10-17'), 'three days on')
    await r.unmount()
  })
})

describe('surfaces (surfaces-v2, time-blocking "Filled blocks")', () => {
  it('dims blocks and lane rows of days before today, and a past block still moves with the arrows', async () => {
    const past = await createTask({ title: 'Yesterday call', due: { date: '2026-10-13', time: '10:00' }, estimate_minutes: 30 })
    const now = await createTask({ title: 'Today call', due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 30 })
    const loose = await createTask({ title: 'Yesterday loose', due: { date: '2026-10-13' } })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.querySelector(`[data-block="${past}"]`) !== null && r.container.querySelector(`[data-lane-task="${loose}"]`) !== null)
    const block = r.container.querySelector<HTMLElement>(`[data-block="${past}"]`)!
    expect(block.className).toContain('ui-block')
    expect(block.className).toContain('ui-block--past')
    expect(r.container.querySelector(`[data-block="${now}"]`)!.className).not.toContain('ui-block--past')
    expect(r.container.querySelector(`[data-lane-task="${loose}"]`)!.className).toContain('ui-block--past')
    // Dimmed is not disabled: the selected past block moves fifteen minutes with Down.
    await click(block)
    await key(document.body, 'ArrowDown')
    await waitFor(async () => (await db.tasks.get(past))?.due?.time === '10:15', 'moved fifteen minutes')
    expect((await db.tasks.get(past))!.due).toEqual({ date: '2026-10-13', time: '10:15' })
    await r.unmount()
  })

  it('shows three all-day events then "+2"; expanding shows all five, survives a reload and leaves other days alone', async () => {
    await db.calendarSubscriptions.put({ id: 'sub1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() })
    const allDay = (i: number, date: string) => ({ id: `ad${date}${i}`, subscriptionId: 'sub1', uid: `u${date}${i}`, summary: `Holiday ${i}`, location: '', start: { date }, end: { date: date === '2026-10-15' ? '2026-10-16' : '2026-10-17' }, allDay: true, free: false })
    await db.calendarEvents.bulkPut([...[0, 1, 2, 3, 4].map((i) => allDay(i, '2026-10-15')), ...[0, 1, 2, 3].map((i) => allDay(i, '2026-10-16'))])
    await setMeta('calendar.events.window', { from: '2026-09-01', to: '2026-11-30', fetchedAt: Date.now() })
    const chips = (root: ParentNode, d: string) => root.querySelectorAll(`[data-all-day="${d}"] [data-event-chip]`).length
    let r = await render(<CalendarView mode="week" />)
    await waitFor(() => chips(r.container, '2026-10-15') === 3)
    expect(r.container.querySelector('[data-all-day-more="2026-10-15"]')!.textContent).toBe('+2')
    await click(r.container.querySelector('[data-all-day-more="2026-10-15"]')!)
    await waitFor(() => chips(r.container, '2026-10-15') === 5)
    expect(r.container.querySelector('[data-all-day-more="2026-10-15"]')!.getAttribute('aria-expanded')).toBe('true')
    // The sixteenth keeps its own cap.
    expect(chips(r.container, '2026-10-16')).toBe(3)
    await r.unmount()
    r = await render(<CalendarView mode="week" />)
    await waitFor(() => chips(r.container, '2026-10-15') === 5)
    expect(chips(r.container, '2026-10-16')).toBe(3)
    await r.unmount()
  })

  it('the Week draws one now line, in today\'s column', async () => {
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.querySelector('[data-now-line]') !== null)
    const lines = r.container.querySelectorAll('[data-now-line]')
    expect(lines).toHaveLength(1)
    expect(lines[0].closest('[data-drop-day]')!.getAttribute('data-drop-day')).toBe('2026-10-14')
    await r.unmount()
  })
})

describe('calendar block duration sizing (issue #2669)', () => {
  it('sizes task blocks proportionally to their estimate_minutes', async () => {
    const m15 = await createTask({ title: 'Quick check', due: { date: '2026-10-14', time: '09:00' }, estimate_minutes: 15 })
    const m30 = await createTask({ title: 'Standup', due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 30 })
    const m45 = await createTask({ title: 'Review', due: { date: '2026-10-14', time: '11:00' }, estimate_minutes: 45 })
    const m90 = await createTask({ title: 'Deep work', due: { date: '2026-10-14', time: '13:00' }, estimate_minutes: 90 })
    const r = await render(<CalendarView mode="day" />)
    await waitFor(() => r.container.querySelector(`[data-block="${m90}"]`) !== null)
    const heightOf = (id: string) => r.container.querySelector<HTMLElement>(`[data-block="${id}"]`)!.style.height
    expect(heightOf(m15)).toBe('20px') // clamped to MIN_BLOCK_MINUTES (25 * 0.8)
    expect(heightOf(m30)).toBe('24px')
    expect(heightOf(m45)).toBe('36px')
    expect(heightOf(m90)).toBe('72px')
    await r.unmount()
  })
})

// GitHub issue 3072: the head of a day around its lane takes a date-only task too.
describe('Week: a lane task dropped on another day\'s head', () => {
  it('moves to that day and stays date-only', async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: '2026-10-14' } })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => !!r.container.querySelector(`[data-lane-task="${id}"]`), 'the lane task')
    const head = () => r.container.querySelector('[data-day-header="2026-10-16"], [data-day-strip="2026-10-16"]')
    expect(head()).toBeTruthy()
    // The pointer is over the day's head, outside its dashed lane.
    document.elementFromPoint = () => head()
    const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10 }
    const task = r.container.querySelector(`[data-lane-task="${id}"]`)!
    await act(async () => { task.dispatchEvent(new PointerEvent('pointerdown', init)) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 60 })) })
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 60 })) })
    await waitFor(async () => (await db.tasks.get(id))?.due?.date === '2026-10-16', 'the new day')
    expect((await db.tasks.get(id))!.due).toEqual({ date: '2026-10-16' })
    await r.unmount()
  })
})

// These tests open tasks as pages: the side panel became the default with calm-precise-desktop (D6).
beforeEach(async () => { await setTaskOpen('page') })
