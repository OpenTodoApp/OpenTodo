// Calendar events hidden from Today's agenda (OpenSpec change today-hide-event): this
// device's list of one-day occurrences and whole series (a calendar and an event's UID)
// that Today leaves out. The event stays on the calendar and still counts as busy. Kept
// in the device's meta store, never synced and never an op (D1); an occurrence is
// forgotten once its day has passed.
import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, setMeta } from './db'
import type { CalendarEvent } from './types'

export const HIDDEN_EVENTS_META_KEY = 'today.hiddenEvents'

export interface HiddenEvents {
  /** One occurrence each, by event id, with the day it was hidden on. */
  events: { id: string; day: string }[]
  /** Whole series, by `seriesKey`. */
  series: string[]
}

const NONE: HiddenEvents = { events: [], series: [] }

/** An event's series: its calendar and its UID (every occurrence shares both). */
export const seriesKey = (ev: Pick<CalendarEvent, 'subscriptionId' | 'uid'>): string => `${ev.subscriptionId}\u0000${ev.uid}`

/** A stored value as a list; anything malformed reads as nothing hidden. */
export function normalizeHidden(raw: unknown): HiddenEvents {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const events = Array.isArray(r.events) ? r.events.filter((e): e is HiddenEvents['events'][number] => !!e && typeof e.id === 'string' && typeof e.day === 'string') : []
  const series = Array.isArray(r.series) ? r.series.filter((s): s is string => typeof s === 'string') : []
  return { events, series }
}

/** Whether Today leaves the event out. */
export function isHidden(h: HiddenEvents, ev: Pick<CalendarEvent, 'id' | 'subscriptionId' | 'uid'>): boolean {
  return h.series.includes(seriesKey(ev)) || h.events.some((e) => e.id === ev.id)
}

/** How many entries are hidden (Today's menu offers to show them while any are). */
export const hiddenCount = (h: HiddenEvents): number => h.events.length + h.series.length

export function useHiddenEvents(): HiddenEvents {
  return useLiveQuery(() => readHidden(), [], NONE)
}

export async function readHidden(): Promise<HiddenEvents> {
  return normalizeHidden(await getMeta<unknown>(HIDDEN_EVENTS_META_KEY, null))
}

/** Brings every hidden event back to Today. */
export function showHiddenEvents(): Promise<void> {
  return setMeta(HIDDEN_EVENTS_META_KEY, NONE)
}
