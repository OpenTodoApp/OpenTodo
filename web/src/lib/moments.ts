// The moments with the people a user keeps (OpenSpec change people-diary, design D1, D2):
// the order of the diary, its months and what happened on this day in other years. Pure
// rules over local rows; the Go twin of the order is internal/persons/moments.go.
import type { Moment } from './types'

export type MomentKind = 'together' | 'call' | 'message'
export const MOMENT_KINDS: readonly MomentKind[] = ['together', 'call', 'message']

/** A moment that is listed: its ops brought a day. */
export type KeptMoment = Moment & { date: string }

/** The kept moments, the newest day first, then the one written last. */
export function keptMoments(rows: readonly Moment[]): KeptMoment[] {
  return rows.filter((m): m is KeptMoment => !m.deleted_at && !!m.date)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? 0) - (a.created_at ?? 0) || (a.id < b.id ? 1 : -1))
}

export const momentsWith = (moments: readonly KeptMoment[], personId: string): KeptMoment[] => moments.filter((m) => m.person_ids?.includes(personId))

/** The moments by month (`YYYY-MM`), in their order. */
export function byMonth(moments: readonly KeptMoment[]): { month: string; moments: KeptMoment[] }[] {
  const out: { month: string; moments: KeptMoment[] }[] = []
  for (const m of moments) {
    const month = m.date.slice(0, 7)
    if (out.at(-1)?.month === month) out.at(-1)!.moments.push(m)
    else out.push({ month, moments: [m] })
  }
  return out
}

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

/** What happened on this day in earlier years, the latest first; 29 February also on the 28th of a year without one. */
export function inOtherYears(moments: readonly KeptMoment[], today: string): KeptMoment[] {
  const day = today.slice(5)
  const also = day === '02-28' && !isLeap(Number(today.slice(0, 4))) ? '02-29' : day
  return moments.filter((m) => m.date < today && m.date.slice(0, 4) !== today.slice(0, 4) && (m.date.endsWith(`-${day}`) || m.date.endsWith(`-${also}`)))
}
