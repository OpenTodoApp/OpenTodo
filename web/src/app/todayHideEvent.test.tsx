// @vitest-environment happy-dom
// Hide one calendar event, or its series, from Today (OpenSpec change today-hide-event):
// from the event's popover in Today's agenda, with Undo, on this device only; Today's
// menu brings hidden events back. Nothing is written to the op log.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta, setMeta, useDatabase } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { HIDDEN_EVENTS_META_KEY, isHidden, normalizeHidden } from '../lib/hiddenEvents'
import { hideEvent } from '../lib/hideEvent'
import { createTask, resetDeviceId } from '../lib/ops'
import type { CalendarEvent, CalendarSubscription } from '../lib/types'
import { setTodayEventsShown } from '../lib/userPrefs'
import { click, render, waitFor } from '../ui/test-utils'
import { bulkToast, hideBulkToast } from './bulk/toastStore'
import { resetTodayAgendaFetch } from './calendar/TodayAgenda'
import { resetPanel } from './panel'
import { navigate } from './router'
import { TaskListView } from './TaskListView'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 22, 10, 0))
  useDatabase(`today-hide-event-${Date.now()}-${n++}`)
  resetDeviceId()
  resetTodayAgendaFetch()
  hideBulkToast()
  vi.stubGlobal('fetch', vi.fn(async (url: unknown) => String(url).includes('/api/v1/settings/') ? json({ enabled: false }) : json({ error: { code: 'feeds_disabled', message: 'off' } }, 404)))
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const work: CalendarSubscription = { id: 'work', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() }
const ev = (id: string, summary: string, date: string, start: string, end: string, uid = id): CalendarEvent => ({
  id, subscriptionId: 'work', uid, summary, location: '', allDay: false, free: false, start: { date, time: start }, end: { date, time: end },
})
const ooo = ev('ooo', 'Out of office', '2026-10-22', '09:00', '10:00')
const allHands = ev('ah-22', 'All-hands', '2026-10-22', '15:00', '16:00', 'all-hands')
const allHandsNext = ev('ah-29', 'All-hands', '2026-10-29', '15:00', '16:00', 'all-hands')

async function openToday(events: CalendarEvent[]) {
  await db.calendarSubscriptions.bulkPut([work])
  await db.calendarEvents.bulkPut(events)
  await setMeta('calendar.events.window', { from: '2026-09-24', to: '2026-11-19', fetchedAt: Date.now() })
  await setTodayEventsShown(true)
  await createTask({ title: 'Write the report', due: { date: '2026-10-22' } })
  navigate({ view: 'today' })
  const r = await render(<TaskListView route={{ view: 'today' }} />)
  await waitFor(() => !!r.container.querySelector('[data-task-id]') && !!document.querySelector('[data-today-agenda]'))
  return r
}
const shown = (id: string) => !!document.querySelector(`[data-today-agenda] [data-agenda-event="${id}"]`)

describe('hiding an event from Today', () => {
  it('Hide from Today leaves the agenda, offers Undo, writes no op; Show hidden events brings it back', async () => {
    const r = await openToday([ooo, allHands])
    const ops = await db.outbox.count()
    await click(document.querySelector<HTMLElement>('[data-agenda-event="ooo"]')!)
    await waitFor(() => !!document.querySelector('[data-hide-event-one]'))
    // A single event offers one action, not the series.
    expect(document.querySelector('[data-hide-event-series]')).toBeNull()
    expect(document.querySelector('[data-hide-event-one]')!.textContent).toBe('Hide from Today')
    await click(document.querySelector<HTMLElement>('[data-hide-event-one]')!)
    await waitFor(() => !shown('ooo'))
    expect(shown('ah-22')).toBe(true)
    expect(bulkToast()?.label).toBe('Hidden from Today')
    expect(await db.outbox.count()).toBe(ops)
    // Undo puts it back.
    bulkToast()!.action!.run()
    await waitFor(() => shown('ooo'))

    await click(document.querySelector<HTMLElement>('[data-agenda-event="ooo"]')!)
    await waitFor(() => !!document.querySelector('[data-hide-event-one]'))
    await click(document.querySelector<HTMLElement>('[data-hide-event-one]')!)
    await waitFor(() => !shown('ooo'))
    await click(document.querySelector<HTMLButtonElement>('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-show-hidden-events]'))
    await click(document.querySelector<HTMLElement>('[data-show-hidden-events]')!)
    await waitFor(() => shown('ooo'))
    await r.unmount()
  })

  it('a repeating event offers Hide this one and Hide all in this series', async () => {
    const r = await openToday([ooo, allHands, allHandsNext])
    await click(document.querySelector<HTMLElement>('[data-agenda-event="ah-22"]')!)
    await waitFor(() => !!document.querySelector('[data-hide-event-series]'))
    expect(document.querySelector('[data-hide-event-one]')!.textContent).toBe('Hide this one')
    await click(document.querySelector<HTMLElement>('[data-hide-event-series]')!)
    await waitFor(() => !shown('ah-22'))
    expect(isHidden(normalizeHidden(await getMeta(HIDDEN_EVENTS_META_KEY, null)), allHandsNext)).toBe(true)
    await r.unmount()
  })
})

describe('the hidden list', () => {
  it('forgets occurrences of past days and reads anything malformed as empty', async () => {
    useDatabase(`today-hide-event-list-${n++}`)
    await hideEvent(ooo, '2026-10-21', false)
    await hideEvent(allHands, '2026-10-22', false)
    const h = normalizeHidden(await getMeta(HIDDEN_EVENTS_META_KEY, null))
    expect(h.events.map((e) => e.id)).toEqual(['ah-22'])
    expect(normalizeHidden('x')).toEqual({ events: [], series: [] })
    expect(normalizeHidden({ events: [{ id: 1 }], series: [2, 'a'] })).toEqual({ events: [], series: ['a'] })
  })
})
