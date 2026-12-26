// Tasks that follow a calendar event (OpenSpec change event-linked-tasks).
// A task names its event by `event_link` (the link id the server serves with
// each cached event, stable when the event moves) and keeps the event's start
// in `event_at`; the server moves the task when the event moves (design D3).
// Here: reading the link on a device, and the ops of linking, aligning and
// unlinking, written through the op log like any task edit.
import { useLiveQuery } from 'dexie-react-hooks'
import { addDaysISO } from './dates'
import { db } from './db'
import { updateTask } from './ops'
import type { CalendarEvent, Task } from './types'

/** An event's start as `event_at`: the date of an all-day event, else date and time in its own zone. */
export function eventAt(ev: Pick<CalendarEvent, 'start' | 'allDay'>): string {
  return ev.allDay || !ev.start.time ? ev.start.date : `${ev.start.date}T${ev.start.time}`
}

/** The date part of an `event_at`. */
export function eventDate(at: string): string {
  return at.slice(0, 10)
}

/** Days from the event a task is due: 0 the same day, -1 the day before; null without a due or a link. */
export function daysFromEvent(task: Pick<Task, 'due' | 'event_at'>): number | null {
  if (!task.due || !task.event_at) return null
  const a = Date.parse(`${task.due.date}T00:00:00Z`), b = Date.parse(`${eventDate(task.event_at)}T00:00:00Z`)
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((a - b) / 86400000)
}

/** The fields of a new task due on the event's day (or `offset` days from it), already linked. */
export function linkedTaskFields(ev: CalendarEvent, offset = 0): { due: { date: string }; event_link: string; event_at: string } {
  const at = eventAt(ev)
  return { due: { date: addDaysISO(eventDate(at), offset) }, event_link: ev.link ?? '', event_at: at }
}

/** Sets a linked task's do-on date `offset` days from its event, keeping its time. */
export function alignToEvent(task: Task, ev: CalendarEvent | null, offset: number): Promise<string> {
  const at = ev ? eventAt(ev) : task.event_at
  if (!at) return Promise.resolve(task.id)
  const date = addDaysISO(eventDate(at), offset)
  return updateTask(task.id, { due: task.due ? { ...task.due, date } : { date }, event_at: at })
}

/** Unlinks a task: its dates stay, later moves of the event no longer change it. */
export function unlinkEvent(task: Task): Promise<string> {
  return updateTask(task.id, { event_link: null, event_at: null })
}

/** The cached event a task follows: undefined while reading, null when the device does not have it. */
export function useLinkedEvent(link: string | null | undefined): CalendarEvent | null | undefined {
  return useLiveQuery(async () => (link ? (await db.calendarEvents.filter((e) => e.link === link).first()) ?? null : null), [link])
}

/** The live tasks that follow an event, in the order they were made. */
export function useEventTasks(link: string | undefined): Task[] {
  return useLiveQuery(
    async () => (link ? (await db.tasks.filter((tk) => tk.event_link === link && !tk.deleted_at).toArray()).sort((a, b) => a.created_at - b.created_at) : []),
    [link], [],
  )
}
