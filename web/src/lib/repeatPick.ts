// Repeat rules built with choices (OpenSpec change repeat-rule-pickers): the choices a
// rule is made of, read from a stored rule and written back as the rule typing it would
// store. Only the grammar of recurrence.ts: a combination it cannot store does not parse,
// and the pickers say so instead of writing it.
import { parseRule } from './recurrence'

export type PickUnit = 'day' | 'week' | 'month' | 'year'
export type PickEnd = 'never' | 'until' | 'count'

export interface RepeatPick {
  every: number
  unit: PickUnit
  /** Counts from completion (an interval rule only). */
  after: boolean
  /** ISO weekdays, 1 Monday … 7 Sunday; never empty. */
  weekdays: number[]
  /** A month: its days (`days`) or an ordinal weekday (`nth`); a year: its date (`date`) or an ordinal weekday of a month (`nth`). */
  mode: 'days' | 'nth' | 'date'
  /** 1–31, or [0] for the last day; never empty. */
  monthDays: number[]
  /** 1–4, or -1 for the last. */
  ordinal: number
  /** ISO weekday 1–7, or 0 for a working day (Monday to Friday). */
  ordDay: number
  /** 1–12, for a yearly ordinal weekday. */
  month: number
  end: PickEnd
  until: string
  count: number
  /** The due date's day of the month: on it alone, every N months is the plain interval. */
  dueDay: number
}

const NAMES = ['', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const MONTHS = ['', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

function suffix(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th'
  return n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'
}
const nth = (o: number) => (o < 0 ? 'last' : `${o}${suffix(o)}`)

/** ISO weekday of a YYYY-MM-DD date. */
export function isoWeekday(iso: string): number {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))).getUTCDay()
  return d === 0 ? 7 : d
}

function plusDays(iso: string, n: number): string {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n))
  return d.toISOString().slice(0, 10)
}

/** The choices before any rule: weekly on the due date's weekday, the rest filled from the due date. */
export function defaultPick(due: string): RepeatPick {
  const day = Number(due.slice(8, 10))
  return {
    every: 1, unit: 'week', after: false, weekdays: [isoWeekday(due)], mode: 'days', monthDays: [day],
    ordinal: Math.min(Math.ceil(day / 7), 4), ordDay: isoWeekday(due), month: Number(due.slice(5, 7)),
    end: 'never', until: plusDays(due, 90), count: 10, dueDay: day,
  }
}

/** The choices of a stored rule, filled from the due date where the rule leaves them open; null when it is not a rule. */
export function pickOf(rule: string | null | undefined, due: string): RepeatPick | null {
  const base = defaultPick(due)
  if (!rule) return base
  const parsed = parseRule(rule)
  if (!parsed.ok) return null
  const r = parsed.rule
  const p: RepeatPick = { ...base, end: r.until ? 'until' : r.count ? 'count' : 'never', until: r.until ?? base.until, count: r.count || base.count }
  const days = (mask: number) => [1, 2, 3, 4, 5, 6, 7].filter((wd) => mask & (1 << wd))
  switch (r.kind) {
    case 'interval':
      return { ...p, unit: r.unit, every: r.interval, after: r.afterCompletion, mode: r.unit === 'year' ? 'date' : 'days' }
    case 'weekday':
      return { ...p, unit: 'week', weekdays: days(r.days) }
    case 'weekdays':
      return { ...p, unit: 'week', every: r.interval, weekdays: days(r.days) }
    case 'monthDay':
      return { ...p, unit: 'month', mode: 'days', monthDays: [...r.monthDays] }
    case 'lastDay':
      return { ...p, unit: 'month', every: r.interval ?? 1, mode: 'days', monthDays: [0] }
    case 'workday':
      return { ...p, unit: 'month', every: r.interval ?? 1, mode: 'nth', ordinal: r.ordinal, ordDay: 0 }
    case 'nthWeekday':
      return r.month
        ? { ...p, unit: 'year', mode: 'nth', ordinal: r.ordinal, ordDay: r.weekday, month: r.month }
        : { ...p, unit: 'month', every: r.interval ?? 1, mode: 'nth', ordinal: r.ordinal, ordDay: r.weekday }
  }
}

/** The rule typing would store for these choices, as text (it may not parse: see ruleOfPick). */
export function ruleText(p: RepeatPick): string {
  const n = p.every
  const unit = (u: string) => (n === 1 ? u : `${n} ${u}s`)
  const lead = n > 1 ? `${n} months on the ` : ''
  const which = `${nth(p.ordinal)} ${p.ordDay ? NAMES[p.ordDay] : 'weekday'}`
  let s: string
  if (p.after || p.unit === 'day') s = `every ${unit(p.unit)}`
  else if (p.unit === 'week') {
    const days = [...p.weekdays].sort((a, b) => a - b)
    s = n === 1 && days.join() === '1,2,3,4,5' ? 'every weekday' : `every ${n > 1 ? `${n} weeks on ` : ''}${days.map((d) => NAMES[d]).join(', ')}`
  } else if (p.unit === 'month') {
    if (p.mode === 'nth') s = `every ${lead}${which}`
    else if (n > 1 && p.monthDays.length === 1 && p.monthDays[0] === p.dueDay) s = `every ${n} months`
    else if (p.monthDays.includes(0)) s = `every ${lead}last day`
    else s = `every ${lead}${[...p.monthDays].sort((a, b) => a - b).map((d) => `${d}${suffix(d)}`).join(', ')}`
  } else s = p.mode === 'nth' ? `every ${n > 1 ? `${n} years on the ` : ''}${which} of ${MONTHS[p.month]}` : `every ${unit('year')}`
  if (p.after) s += ' after completion'
  if (p.end === 'until') s += ` until ${p.until}`
  if (p.end === 'count') s += ` for ${p.count} ${p.count === 1 ? 'time' : 'times'}`
  return s
}

/** The canonical rule for these choices, or null when the grammar cannot store them. */
export function ruleOfPick(p: RepeatPick): string | null {
  const parsed = parseRule(ruleText(p))
  return parsed.ok ? parsed.canonical : null
}
