// The days the user was in touch with a person (OpenSpec change people-history, design D1 and
// D2): the twin of internal/persons/history.go, both read persons.vectors.json.
import { nameId } from './ids'
import type { Change } from './ops'
import type { Person, PersonTouch } from './types'

/** The longest line about a day in touch, in characters. */
export const MAX_WHAT = 280

/** The ways of being in touch the app knows; '' does not say. */
export const HOWS = ['met', 'call', 'message'] as const
export type How = (typeof HOWS)[number]

/** One day in touch. */
export interface Line {
  id: string
  on: string
  how: string
  what: string
  /** The last day in touch without a row of its own, as an import or an older app leaves it. */
  bare?: true
}

type Who = Pick<Person, 'id' | 'heard_on'>

/** The row of a day in touch made without more words, one a day. */
export const dayTouchId = (person: string, day: string): string => nameId('person-touch', `${person}:${day}`)

/** The row of a meeting with them: the same on every device, so noted or let go once (D3). */
export const meetingTouchId = (person: string, event: string): string => nameId('person-touch', `${person}:event:${event}`)

/** The days in touch with a person, the newest first. */
export function historyOf(person: Who, rows: readonly PersonTouch[]): Line[] {
  const mine = rows.filter((r) => !r.deleted_at && r.person_id === person.id && r.on)
  const created = new Map(mine.map((r) => [r.id, r.created_at ?? 0]))
  const out: Line[] = mine.map((r) => ({ id: r.id, on: r.on!, how: r.how ?? '', what: r.what ?? '' }))
  if (person.heard_on && !mine.some((r) => r.on === person.heard_on)) out.push({ id: dayTouchId(person.id, person.heard_on), on: person.heard_on, how: '', what: '', bare: true })
  return out.sort((a, b) => (a.on !== b.on ? (a.on > b.on ? -1 : 1) : (created.get(b.id) ?? 0) - (created.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1)))
}

const written = (person: string, l: Line, now: number): Change =>
  ({ entity: 'person_touch', entityId: l.id, patch: { person_id: person, on: l.on, how: l.how, what: l.what.trim(), created_at: now, deleted_at: null } })

/** Makes the newest line the last day in touch; one it takes the place of gets a row, so that no day is lost. */
function heardChanges(person: Who, history: readonly Line[], now: number): Change[] {
  const last = history.reduce((max, l) => (l.on > max ? l.on : max), '')
  if (last === (person.heard_on ?? '')) return []
  return [{ entity: 'person', entityId: person.id, patch: { heard_on: last || null } }, ...history.filter((l) => l.bare && l.on !== last).map((l) => written(person.id, l, now))]
}

/** Puts a line in a person's history, in place of the one with its id when there is one. */
export function lineChanges(person: Who, rows: readonly PersonTouch[], line: Omit<Line, 'bare'>, now = Date.now()): Change[] {
  const history = historyOf(person, rows)
  const next: Line = { id: line.id, on: line.on, how: line.how, what: line.what.trim() }
  const was = history.find((l) => l.id === line.id)
  const after = [...history.filter((l) => l !== was), next]
  const patch = was && !was.bare ? Object.fromEntries((['on', 'how', 'what'] as const).filter((f) => was[f] !== next[f]).map((f) => [f, next[f]])) : null
  const own: Change[] = !patch ? [written(person.id, next, now)] : Object.keys(patch).length ? [{ entity: 'person_touch', entityId: line.id, patch }] : []
  return [...own, ...heardChanges(person, after, now)]
}

/** Takes a line out of a person's history. */
export function noLineChanges(person: Who, rows: readonly PersonTouch[], id: string, now = Date.now()): Change[] {
  const history = historyOf(person, rows)
  const was = history.find((l) => l.id === id)
  if (!was) return []
  const own: Change[] = was.bare ? [] : [{ entity: 'person_touch', entityId: id, patch: { deleted_at: now } }]
  return [...own, ...heardChanges(person, history.filter((l) => l !== was), now)]
}

/** Gives `keep` the days in touch with `other` (people-merge D2). */
export function movedHistory(keep: Who, other: Who, rows: readonly PersonTouch[], now = Date.now()): Change[] {
  const last = [keep.heard_on ?? '', other.heard_on ?? ''].sort()[1]
  const bare = (who: Who) => historyOf(who, rows).filter((l) => l.bare && l.on !== last).map((l) => written(keep.id, l, now))
  const moved = historyOf(other, rows).filter((l) => !l.bare).map((l): Change => ({ entity: 'person_touch', entityId: l.id, patch: { person_id: keep.id } }))
  return [...moved, ...bare(other), ...bare(keep)]
}
