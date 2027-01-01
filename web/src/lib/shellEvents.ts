// Today's calendar events for the day widget (OpenSpec change iphone-widget-events D1): the
// timed events Today's agenda shows, from the device's cache of the calendars connected to
// OpenTodo, as wall times on today in the device's zone, each with its calendar's colour.
// Nothing from the phone's own calendar.
import { eventBlocks, formatTime } from './calendar'
import { hiddenIn, readCalendarsHidden } from './calendarVisibility'
import { isHidden, type HiddenEvents } from './hiddenEvents'
import type { ShellWidgetEvent } from '../generated/bridge'
import type { CalendarEvent, CalendarSubscription, UserPrefs } from './types'

const MAX = 30

/** As Today's agenda (today-agenda D4, calendars-per-workspace, today-hide-event): enabled calendars, not hidden here. */
export function shellEvents(events: readonly CalendarEvent[], subs: readonly CalendarSubscription[], prefs: Partial<UserPrefs> | undefined, workspace: string, hidden: HiddenEvents, today: string, zone?: string): ShellWidgetEvent[] {
  const byId = new Map(subs.map((s) => [s.id, s]))
  const off = hiddenIn(readCalendarsHidden(prefs), workspace)
  const shown = events.filter((ev) => byId.get(ev.subscriptionId)?.enabled !== false && !off.has(ev.subscriptionId) && !isHidden(hidden, ev))
  return eventBlocks(shown, today, zone).slice(0, MAX).map((b) => {
    const colour = widgetHex(byId.get(b.event.subscriptionId)?.color)
    return {
      title: b.event.summary.slice(0, 200),
      start: formatTime(b.start),
      end: formatTime(b.end),
      ...(colour ? { color: colour } : {}),
    }
  })
}

function widgetHex(color: string | undefined): string | undefined {
  if (!color) return undefined
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toUpperCase()
  if (/^#[0-9a-f]{3}$/i.test(color)) return ('#' + [...color.slice(1)].map((c) => c + c).join('')).toUpperCase()
  return undefined
}
