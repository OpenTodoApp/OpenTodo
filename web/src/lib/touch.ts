// Circles, being in touch and the days that come round every year (OpenSpec change
// people-in-touch, design D2): the twin of internal/persons/touch.go, both read
// persons.vectors.json. Days are "YYYY-MM-DD"; today is the user's.
import { todayISO } from './dates'
import type { Circle, Person, PersonDate } from './types'

/** How many people Today says it is time to hear from. */
export const MAX_DUE = 3
/** How far ahead a day counts as coming up. */
export const SOON_DAYS = 30

const DAY = 86_400_000
const time = (iso: string): number => Date.parse(`${iso}T00:00:00Z`)

/** A person's day in parts, year null when it is not known; null for what is no day. */
export function readDay(date: string): { year: number | null; month: number; day: number } | null {
  const m = /^(?:(\d{4})|-)-(\d\d)-(\d\d)$/.exec(date)
  if (!m) return null
  const [month, day] = [Number(m[2]), Number(m[3])]
  // Two typed digits are not a year.
  if (m[1] && Number(m[1]) < 1000) return null
  // Without a year, one with 29 February.
  const at = new Date(time(`${m[1] ?? '2000'}-${m[2]}-${m[3]}`))
  if (Number.isNaN(at.getTime()) || at.getUTCMonth() + 1 !== month || at.getUTCDate() !== day) return null
  return { year: m[1] ? Number(m[1]) : null, month, day }
}

/** The live circles in their order; one whose name never arrived is not listed. */
export const liveCircles = (rows: readonly Circle[]): Circle[] =>
  rows.filter((c) => !c.deleted_at && !!c.name).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || (a.id < b.id ? -1 : 1))

/** Whether a person was put in a circle; nobody is put in one that fills itself (smartCircles.ts). */
export const inCircle = (p: Pick<Person, 'circle_ids'>, circle: Pick<Circle, 'id' | 'rule'>): boolean => !circle.rule && !!p.circle_ids?.includes(circle.id)

/** The shortest rhythm of a person's circles, in days, 0 for none. */
export function circlesEvery(p: Pick<Person, 'circle_ids'>, circles: readonly Circle[]): number {
  const all = circles.filter((c) => (c.every ?? 0) >= 1 && inCircle(p, c)).map((c) => c.every!)
  return all.length ? Math.min(...all) : 0
}

/** Archived or dead: nothing asks to hear from them, and their days do not come round (people-archive D2). */
export const isAway = (p: Pick<Person, 'archived' | 'died_on'>): boolean => !!p.archived || !!p.died_on

/** Whether a value says when somebody died: a day, a year, or "yes" when it is not known. */
export const readDied = (on: string): boolean => on === 'yes' || !!readDay(/^\d{4}$/.test(on) ? `${on}-01-01` : on)?.year

/** How often to hear from a person, in days: their own rhythm, else that of their circles; 0 for none, and for who is away. */
export const everyOf = (p: Pick<Person, 'circle_ids' | 'every' | 'archived' | 'died_on'>, circles: readonly Circle[]): number =>
  isAway(p) ? 0 : p.every == null ? circlesEvery(p, circles) : Math.max(0, p.every)

/** Until when nothing says it is time to hear from them, null when that is over. */
export const pausedUntil = (p: Pick<Person, 'quiet_until'>, today: string): string | null => (p.quiet_until && p.quiet_until > today ? p.quiet_until : null)

/** How many days ago the user heard from a person, null when they never said so. */
export const heardDays = (p: Pick<Person, 'heard_on'>, today: string): number | null =>
  p.heard_on ? Math.round((time(today) - time(p.heard_on)) / DAY) : null

/** Days since they were heard from or, when `heard` is false, were added. */
export function daysSince(p: Pick<Person, 'heard_on' | 'created_at'>, today: string): { days: number; heard: boolean } {
  const days = heardDays(p, today)
  return { days: days ?? Math.round((time(today) - time(todayISO(new Date(p.created_at ?? 0)))) / DAY), heard: days !== null }
}

export interface Due {
  person: Person
  /** Days since they were heard from or, when `heard` is false, were added. */
  days: number
  heard: boolean
  every: number
}

/** The people whose rhythm has passed, the longest over it first. Both lists are live rows. */
export function hearFrom(people: readonly Person[], circles: readonly Circle[], today: string): Due[] {
  const out: Due[] = []
  for (const person of people) {
    const every = everyOf(person, circles)
    if (!every || pausedUntil(person, today)) continue
    const since = daysSince(person, today)
    if (since.days >= every) out.push({ person, ...since, every })
  }
  return out.sort((a, b) => b.days / b.every - a.days / a.every || (a.person.id < b.person.id ? -1 : 1))
}

/** The days kept for a person; none while this device cannot read them. */
export const datesOf = (p: Pick<Person, 'dates'>): PersonDate[] => (Array.isArray(p.dates) ? p.dates : [])

/** The next time a day comes round. */
export interface NextDate extends PersonDate {
  on: string
  /** How many days ahead, 0 for today. */
  in: number
  /** How many years it makes, 0 when the year is not known. */
  years: number
}

/** The days of a person's that come round, the next one first; none for who is away. */
export const comingDates = (p: Pick<Person, 'dates' | 'archived' | 'died_on'>, today: string): NextDate[] => (isAway(p) ? [] : nextDates(p, today))

/** A person's days by which comes next; 29 February is on the 28th in a year without one. */
export function nextDates(p: Pick<Person, 'dates'>, today: string): NextDate[] {
  const out: NextDate[] = []
  const now = time(today)
  const thisYear = Number(today.slice(0, 4))
  for (const d of datesOf(p)) {
    const at = readDay(d.date)
    if (!at) continue
    const inYear = (y: number) => Date.UTC(y, at.month - 1, Math.min(at.day, new Date(Date.UTC(y, at.month, 0)).getUTCDate()))
    let y = Math.max(thisYear, at.year ?? 0)
    if (inYear(y) < now) y = thisYear + 1
    const on = inYear(y)
    out.push({ ...d, on: new Date(on).toISOString().slice(0, 10), in: Math.round((on - now) / DAY), years: at.year === null ? 0 : y - at.year })
  }
  return out.sort((a, b) => a.in - b.in)
}
