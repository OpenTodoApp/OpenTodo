// Today's agenda of calendar events (OpenSpec change today-agenda): the day's events
// from subscribed calendars, read from the device cache Day and Week fill, shown before
// Today's list when the account turned it on (D1, D5). Read-only: every event opens the
// calendar's details popover (D6). The per-device "Calendars" toggle of the grid does
// not apply here; disabled subscriptions and calendars hidden in the workspace never show
// (D4, calendars-per-workspace). One event, or its series, can be hidden from Today on
// this device from its popover (today-hide-event).
import { Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import { allDayEvents, eventBlocks, formatTime as toHHMM, type EventBlock } from '../../lib/calendar'
import { cachedWindow, covers, eventsStatus, refreshEvents, STALE_MS, type DayRange } from '../../lib/calendarFeeds'
import { formatTime as formatWallTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useCachedEventsWindow, useVisibleCalendarEvents } from '../../lib/liveData'
import { useUserPrefsRow } from '../../lib/localData'
import { useOnline } from '../../lib/online'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import type { CalendarEvent, CalendarSubscription } from '../../lib/types'
import { todayEventsShown } from '../../lib/userPrefs'
import { hiddenCount, isHidden, useHiddenEvents } from '../../lib/hiddenEvents'
import { hueFor } from '../../ui'
import { useEventDetails } from '../CalendarEvents'
import { CalendarStatus } from './CalendarStatus'
import { useNowMinutes } from './useNowMinutes'
import { resettable } from '../../lib/moduleState'

/** When Today's last fetch failed on this device (D3): no new attempt from Today for STALE_MS. */
let lastMiss = -Infinity

/** Tests start without a remembered failure. */
export function resetTodayAgendaFetch(): void {
  lastMiss = -Infinity
}
resettable('todayAgenda', resetTodayAgendaFetch)

/** Make sure the cache holds a fresh copy of today, at most one failed attempt per STALE_MS (D3). */
async function askForToday(range: DayRange): Promise<void> {
  if (performance.now() - lastMiss < STALE_MS) return
  const win = await cachedWindow()
  if (covers(win, range) && Date.now() - win!.fetchedAt < STALE_MS) return
  if (!(await refreshEvents(range))) lastMiss = performance.now()
}

export interface TodayCalendar {
  /** The device knows a subscribed calendar: the condition of the grid's Calendars toggle (D3). */
  available: boolean
  allDay: CalendarEvent[]
  timed: EventBlock[]
  subMap: Map<string, CalendarSubscription>
  status: ReturnType<typeof eventsStatus> | null
  fetchedAt?: number
}

/** Hide this one, or the series, in Today's event popover (today-hide-event), loaded when the popover opens. */
const HideEventActions = lazy(() => import('./HideEventActions'))
/** The faces of the saved people in an event (people-briefing D2), loaded while People is on. */
const EventFaces = lazy(() => import('../people/EventFaces'))

/**
 * Today's events of enabled subscriptions. While `active` (Today is open) it asks for a fresh
 * copy when the option is on or the device knows a subscription (D3), so a server without
 * calendar feeds sees no request from a device that never had one.
 */
export function useTodayCalendar(active: boolean, shown: boolean, today: string, zone?: string): TodayCalendar {
  const { subs, subMap, events } = useVisibleCalendarEvents()
  const win = useCachedEventsWindow()
  const ask = active && (shown || subs.length > 0)
  useEffect(() => {
    if (ask) void askForToday({ from: today, to: today })
  }, [ask, today])
  return useMemo(() => ({
    available: subs.length > 0,
    allDay: allDayEvents(events, today),
    timed: eventBlocks(events, today, zone),
    subMap,
    status: subs.length === 0 ? null : eventsStatus(win, { from: today, to: today }),
    fetchedAt: win?.fetchedAt,
  }), [events, subs, subMap, win, today, zone])
}

/**
 * Today's agenda for TaskListView: the calendar data and the menu item's state, undefined
 * while not offered (not Today, or no subscription known, D3), else whether the account turned it on (D1).
 */
export function useTodayAgenda(active: boolean, today: string, zone?: string): { cal: TodayCalendar; toggle: boolean | undefined } {
  const shown = todayEventsShown(useUserPrefsRow())
  const all = useTodayCalendar(active, shown, today, zone)
  // The events this device hid from Today (today-hide-event D1).
  const hidden = useHiddenEvents()
  const cal = useMemo(() => (hiddenCount(hidden) === 0 ? all : {
    ...all, allDay: all.allDay.filter((ev) => !isHidden(hidden, ev)), timed: all.timed.filter((b) => !isHidden(hidden, b.event)),
  }), [all, hidden])
  return { cal, toggle: active && cal.available ? shown : undefined }
}

/** One event as a button that toggles the calendar's details popover. */
export function AgendaEvent({ ev, sub, zone, className, data, children, extra, hide }: {
  ev: CalendarEvent
  /** Today's agenda: the popover offers to hide the event on this day (today-hide-event). */
  hide?: string
  sub?: CalendarSubscription
  zone?: string
  className: string
  data: Record<string, string | boolean | undefined>
  children: ReactNode
  /** Hidden text after the visible content (WCAG 2.5.3 Label in Name). */
  extra: (string | false | undefined)[]
}) {
  const details = useEventDetails(ev, sub, zone, hide ? ((close) => <Suspense fallback={null}><HideEventActions ev={ev} today={hide} onDone={close} /></Suspense>) : undefined)
  const rest = extra.filter(Boolean).join(', ')
  return (
    <>
      <button ref={details.ref} type="button" aria-haspopup="dialog" aria-expanded={details.open} data-hue={hueFor(sub?.color)} {...data}
        onClick={details.toggle}
        className={`${className} min-w-0 text-start focus-visible:outline-2 focus-visible:outline-focus`}>
        {children}
        {rest && <span className="sr-only">{`, ${rest}`}</span>}
      </button>
      {details.popover}
    </>
  )
}

/** The calendar's shapes (calendar-feeds "Events drawn in Day and Week"): a hatched event block, or a dashed outline when free. */
function shape(free: boolean, past: boolean): string {
  if (free) return `rounded-chip border border-dashed ${past ? 'ui-event-past' : 'border-hue-solid text-hue'}`
  return `ui-block ui-block--row ui-block--event${past ? ' ui-event-past' : ''}`
}

/** All-day chips, then timed rows in start order (today-agenda). Shared by Today and Upcoming. */
export function AgendaEvents({ allDay, timed, subMap, zone, hide }: {
  allDay: CalendarEvent[]
  timed: EventBlock[]
  subMap: Map<string, CalendarSubscription>
  zone?: string
  /** Today's agenda: each event's popover offers to hide it from this day on this device (today-hide-event). */
  hide?: string
}) {
  const now = useNowMinutes()
  const faces = usePeopleEnabled() && !!hide
  return (
    <>
      {allDay.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" data-agenda-all-day>
          {allDay.map((ev) => {
            const sub = subMap.get(ev.subscriptionId)
            return (
              <li key={ev.id} className="min-w-0 max-w-full">
                <AgendaEvent ev={ev} sub={sub} zone={zone} hide={hide} data={{ 'data-agenda-event': ev.id, 'data-free': ev.free || undefined }}
                  className={`flex max-w-full items-center gap-1 px-2 py-0.5 text-meta ${shape(ev.free, false)}`}
                  extra={[t('All day'), sub?.name, ev.free && t('Shown as free')]}>
                  {!ev.free && <span aria-hidden className="ui-block-dot" />}
                  <span className="truncate">{ev.summary || t('Busy')}</span>
                </AgendaEvent>
              </li>
            )
          })}
        </ul>
      )}
      {timed.length > 0 && (
        <ul className="space-y-1" data-agenda-timed>
          {timed.map((b) => {
            const ev = b.event
            const sub = subMap.get(ev.subscriptionId)
            const past = b.end <= now
            return (
              <li key={b.id}>
                <AgendaEvent ev={ev} sub={sub} zone={zone} hide={hide} data={{ 'data-agenda-event': ev.id, 'data-free': ev.free || undefined, 'data-past': past || undefined }}
                  className={`flex w-full items-center gap-2 px-2 py-1 text-meta ${shape(ev.free, past)}`}
                  extra={[sub?.name, ev.free && t('Shown as free'), past && t('Ended')]}>
                  {!ev.free && <span aria-hidden className="ui-block-dot" />}
                  <span className="shrink-0 whitespace-nowrap tabular-nums">{formatWallTime(toHHMM(b.start))}–{formatWallTime(toHHMM(b.end))}</span>
                  <span className="min-w-0 truncate font-medium">{ev.summary || t('Busy')}</span>
                  {ev.location && <span className="min-w-0 flex-1 truncate text-hint">{ev.location}</span>}
                  {faces && <Suspense fallback={null}><EventFaces ev={ev} /></Suspense>}
                </AgendaEvent>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

/**
 * The agenda block (D6): all-day chips, then timed rows in start order, then the
 * freshness line (D7). Nothing at all on a day without events.
 */
export function TodayAgenda({ cal, today, zone, online }: { cal: TodayCalendar; today?: string; zone?: string; online?: boolean }) {
  const deviceOnline = useOnline()
  if (cal.allDay.length === 0 && cal.timed.length === 0) return null
  return (
    <section aria-label={t('Calendar events today')} className="mb-3 space-y-1.5" data-today-agenda>
      <AgendaEvents allDay={cal.allDay} timed={cal.timed} subMap={cal.subMap} zone={zone} hide={today} />
      <div className="empty:hidden"><CalendarStatus status={cal.status} online={online ?? deviceOnline} fetchedAt={cal.fetchedAt} subs={cal.subMap.values()} /></div>
    </section>
  )
}
