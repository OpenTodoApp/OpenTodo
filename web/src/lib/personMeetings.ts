// The meetings with the people you keep (OpenSpec changes people-in-meetings D4 and
// people-briefing D1), from the events of this device's calendars.
import { addDaysISO, localDueOf } from './dates'
import { meetingTouchId } from './personHistory'
import { mayMeet, type Persons } from './persons'
import { isAway } from './touch'
import type { CalendarEvent, CalendarWhen, Person, PersonTouch } from './types'

export const MAX_MEETINGS = 3

/** A point as a wall time that sorts, in the viewer's zone; an all-day one is the start of its day. */
const wall = (p: CalendarWhen, zone?: string): string => {
  const local = p.time && p.tz ? localDueOf({ date: p.date, time: p.time, tz: p.tz }, zone) : p
  return `${local.date}T${local.time ?? '00:00'}`
}

/** The saved people in an event, those its title names first, as it names them. */
export function peopleIn(persons: Persons, ev: CalendarEvent): Person[] {
  const at = (p: Person) => Math.min(...[p.name, p.nickname].map((n) => (n && ev.summary.includes(n) ? ev.summary.indexOf(n) : Infinity)))
  return persons.in(ev.summary, ev.guests ?? []).map((p) => ({ p, at: at(p) })).sort((a, b) => (a.at === b.at ? 0 : a.at - b.at)).map(({ p }) => p)
}

/** Those that have not ended, the soonest first; `now` is the viewer's wall time, `YYYY-MM-DDTHH:MM`. */
const ahead = (events: readonly CalendarEvent[], now: string, zone?: string) =>
  events.filter((ev) => wall(ev.end, zone) > now)
    .map((ev) => ({ ev, start: wall(ev.start, zone) }))
    .sort((a, b) => a.start.localeCompare(b.start) || (a.ev.id < b.ev.id ? -1 : 1))

/** The next meetings with a person. */
export function nextMeetings(persons: Persons, person: Person, events: readonly CalendarEvent[], now: string, zone?: string): CalendarEvent[] {
  const may = mayMeet(person)
  return ahead(events.filter((ev) => may(ev.summary, ev.guests ?? []) && persons.in(ev.summary, ev.guests ?? []).some((p) => p.id === person.id)), now, zone)
    .slice(0, MAX_MEETINGS)
    .map(({ ev }) => ev)
}

/** Today's meetings with somebody, each with its wall time, until they end; an all-day event is a day, not a meeting. */
export function meetingsToday(persons: Persons, events: readonly CalendarEvent[], now: string, zone?: string): { ev: CalendarEvent; time: string; people: Person[] }[] {
  return ahead(events.filter((ev) => !ev.allDay && ev.start.time), now, zone)
    .filter(({ start }) => start.slice(0, 10) === now.slice(0, 10))
    .map(({ ev, start }) => ({ ev, time: start.slice(11), people: peopleIn(persons, ev).filter((p) => !isAway(p)) }))
    .filter(({ people }) => people.length > 0)
    .slice(0, MAX_MEETINGS)
}

/**
 * The meetings that ended today or yesterday and nobody said anything about, the latest first
 * (people-history D3): each with those in it the user has not been in touch with that day.
 */
export function meetingsOver(persons: Persons, events: readonly CalendarEvent[], touches: readonly PersonTouch[], now: string, zone?: string): { ev: CalendarEvent; day: string; time: string; people: Person[] }[] {
  const today = now.slice(0, 10)
  const answered = new Set(touches.map((r) => r.id))
  const days = new Set(touches.filter((r) => !r.deleted_at).map((r) => `${r.person_id}:${r.on}`))
  return events.filter((ev) => !ev.allDay && ev.start.time && wall(ev.end, zone) <= now)
    .map((ev) => ({ ev, start: wall(ev.start, zone) }))
    .filter(({ start }) => start >= addDaysISO(today, -1))
    .sort((a, b) => b.start.localeCompare(a.start) || (a.ev.id < b.ev.id ? -1 : 1))
    .map(({ ev, start }) => {
      const day = start.slice(0, 10)
      const people = peopleIn(persons, ev).filter((p) => !isAway(p) && p.heard_on !== day && !days.has(`${p.id}:${day}`)
        && ![p.id, ...(p.merged_ids ?? [])].some((id) => answered.has(meetingTouchId(id, ev.id))))
      return { ev, day, time: start.slice(11), people }
    })
    .filter(({ people }) => people.length > 0)
    .slice(0, MAX_MEETINGS)
}

/** The day an event began on, in the viewer's zone; null before it begins. */
export function begunOn(ev: CalendarEvent, now: string, zone?: string): string | null {
  const start = wall(ev.start, zone)
  return start <= now ? start.slice(0, 10) : null
}
