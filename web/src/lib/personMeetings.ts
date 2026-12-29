// The next meetings with a person (OpenSpec change people-in-meetings, design D4): the
// events of this device's calendars they are in that have not ended, the soonest first.
import { localDueOf } from './dates'
import { mayMeet, type Persons } from './persons'
import type { CalendarEvent, CalendarWhen, Person } from './types'

export const MAX_MEETINGS = 3

/** A point as a wall time that sorts, in the viewer's zone; an all-day one is the start of its day. */
const wall = (p: CalendarWhen, zone?: string): string => {
  const local = p.time && p.tz ? localDueOf({ date: p.date, time: p.time, tz: p.tz }, zone) : p
  return `${local.date}T${local.time ?? '00:00'}`
}

/** `now` is the viewer's wall time, `YYYY-MM-DDTHH:MM`. */
export function nextMeetings(persons: Persons, person: Person, events: readonly CalendarEvent[], now: string, zone?: string): CalendarEvent[] {
  const may = mayMeet(person)
  return events
    .filter((ev) => may(ev.summary, ev.guests ?? []) && wall(ev.end, zone) > now && persons.in(ev.summary, ev.guests ?? []).some((p) => p.id === person.id))
    .map((ev) => ({ ev, start: wall(ev.start, zone) }))
    .sort((a, b) => a.start.localeCompare(b.start) || (a.ev.id < b.ev.id ? -1 : 1))
    .slice(0, MAX_MEETINGS)
    .map(({ ev }) => ev)
}
