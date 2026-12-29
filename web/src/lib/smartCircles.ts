// Circles that fill themselves (OpenSpec change people-smart, design D1): a circle's rule
// says who is in it. The twin of internal/persons/smart.go, both read persons.vectors.json.
import { PERSON_ROLES, openCount, type OpenWith, type PersonRole } from './persons'
import { placeKey } from './peoplePlaces'
import { daysSince, inCircle, isAway, nextDates } from './touch'
import type { Circle, Person } from './types'

/** The conditions of a circle; all of those it has must hold. */
export interface CircleRule {
  /** The id of a circle whose people were chosen. */
  circle?: string
  place?: string
  /** Days they were not in touch. */
  quiet?: number
  /** What is open with them, `any` for whatever it is. */
  open?: PersonRole | 'any'
  /** Their birthday is at most so many days away. */
  birthday?: number
}

const text = (v: unknown): boolean => typeof v === 'string' && !!v.trim()
const VALID: Record<keyof CircleRule, (v: unknown) => boolean> = {
  circle: text,
  place: text,
  quiet: (v) => Number.isInteger(v) && (v as number) >= 1,
  open: (v) => v === 'any' || PERSON_ROLES.includes(v as PersonRole),
  birthday: (v) => Number.isInteger(v) && (v as number) >= 0,
}

/** Whether a circle fills itself. */
export const isSmart = (c: Pick<Circle, 'rule'>): boolean => !!c.rule

/** The conditions of a circle; null when it has none, or one this version does not know. */
export function ruleOf(c: Pick<Circle, 'rule'>): CircleRule | null {
  let rule: unknown
  try { rule = JSON.parse(c.rule || 'null') } catch { return null }
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return null
  const said = Object.entries(rule)
  return said.length && said.every(([k, v]) => Object.hasOwn(VALID, k) && VALID[k as keyof CircleRule](v)) ? (rule as CircleRule) : null
}

/** What the conditions are held against, beside the person. */
export interface Around {
  circles: readonly Circle[]
  open: ReadonlyMap<string, OpenWith>
  today: string
}

/** Who meets every condition of a rule; nobody archived or dead, and nobody for no rule. */
export function matching(rule: CircleRule | null, people: readonly Person[], { circles, open, today }: Around): Person[] {
  if (!rule) return []
  const from = circles.find((c) => c.id === rule.circle)
  return people.filter((p) => !isAway(p)
    && (!rule.circle || (!!from && inCircle(p, from)))
    && (!rule.place || (!p._e2ee?.raw?.lives_in && placeKey(p.lives_in ?? '') === placeKey(rule.place)))
    && (!rule.quiet || daysSince(p, today).days >= rule.quiet)
    && (!rule.open || (rule.open === 'any' ? openCount(open.get(p.id)) : open.get(p.id)?.[rule.open].length ?? 0) > 0)
    && (rule.birthday === undefined || nextDates(p, today).some((d) => d.kind === 'birthday' && d.in <= rule.birthday!)))
}

/** The people of a circle: those chosen, or those its rule finds. */
export const membersOf = (circle: Circle, people: readonly Person[], around: Around): Person[] =>
  isSmart(circle) ? matching(ruleOf(circle), people, around) : people.filter((p) => inCircle(p, circle))
