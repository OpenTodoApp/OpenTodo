// Hiding an event from Today (OpenSpec change today-hide-event): the write, kept apart
// from the read in hiddenEvents.ts so it loads with the popover's actions, not with Today.
import { setMeta } from './db'
import { HIDDEN_EVENTS_META_KEY, readHidden, seriesKey, type HiddenEvents } from './hiddenEvents'
import type { CalendarEvent } from './types'

/**
 * Hides one occurrence on `today`, or its whole series; occurrences of past days are
 * dropped on the way. Returns the undo, which puts the list back as it was.
 */
export async function hideEvent(ev: Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid'>, today: string, series: boolean): Promise<() => Promise<void>> {
  const before = await readHidden()
  const events = before.events.filter((e) => e.day >= today && e.id !== ev.id)
  const next: HiddenEvents = series
    ? { events, series: [...before.series.filter((s) => s !== seriesKey(ev)), seriesKey(ev)] }
    : { events: [...events, { id: ev.id, day: today }], series: before.series }
  await setMeta(HIDDEN_EVENTS_META_KEY, next)
  return () => setMeta(HIDDEN_EVENTS_META_KEY, before)
}
