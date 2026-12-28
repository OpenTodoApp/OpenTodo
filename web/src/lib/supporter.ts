// The supporter's badge as the app reads it (OpenSpec change supporting-member, design D3
// and D6): user_prefs.supporter holds the signed key, which the server checked when it was
// written; user_prefs.supporter_look which stamp shows and where. Nothing here verifies.
import { logicalToday } from './dates'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export interface Badge {
  /** The first year of support. */
  year: number
  /** The day the badge was made, on the postmark. */
  day: string
  /** The special stamps this version can draw. */
  special: SpecialStamp[]
}

/** The years with a drawing in this version. */
export const STAMP_YEARS = ['2026', '2027', '2028', '2029'] as const
export const SPECIAL_STAMPS = ['first', 'helper'] as const
export type SpecialStamp = (typeof SPECIAL_STAMPS)[number]
export type StampId = (typeof STAMP_YEARS)[number] | SpecialStamp

type Prefs = Partial<Pick<UserPrefs, 'supporter' | 'supporter_look'>> | null | undefined

/** What a key says, or null when it is not one. */
export function readBadge(key: string | null | undefined): Badge | null {
  const m = /^OT1\.([\w-]+)\.[\w-]+$/.exec(key ?? '')
  if (!m) return null
  try {
    const p = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))) as { y?: unknown; d?: unknown; s?: unknown }
    if (typeof p.y !== 'number' || typeof p.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.d)) return null
    const special = Array.isArray(p.s) ? p.s : []
    return { year: p.y, day: p.d, special: SPECIAL_STAMPS.filter((s) => special.includes(s)) }
  } catch {
    return null
  }
}

/** A member's stamps: one for each year since their first, then the special ones. There is always one. */
export function stampsOf(badge: Badge, today = logicalToday()): StampId[] {
  const last = Math.max(Number(today.slice(0, 4)), badge.year)
  const years = STAMP_YEARS.filter((y) => Number(y) >= badge.year && Number(y) <= last)
  return [...(years.length ? years : STAMP_YEARS.slice(0, 1)), ...badge.special]
}

/** The stamp of the arrival: the one of the first year. */
export const firstStamp = (badge: Badge): StampId => stampsOf(badge)[0]

export interface Look {
  /** The stamp beside the name; null is the newest. */
  stamp: string | null
  name: boolean
  days: boolean
}

export function readLook(prefs: Prefs): Look {
  let v: Partial<Record<keyof Look, unknown>> = {}
  try {
    v = (JSON.parse(prefs?.supporter_look || '{}') ?? {}) as typeof v
  } catch { /* malformed: as shipped */ }
  return { stamp: typeof v.stamp === 'string' ? v.stamp : null, name: v.name !== false, days: v.days !== false }
}

/** The stamp a member shows: the chosen one while they have it, else the newest year's. */
export function shownStamp(badge: Badge, look: Look): StampId {
  const have = stampsOf(badge)
  return have.find((s) => s === look.stamp) ?? have[have.length - 1 - badge.special.length]
}

/** Changes the look through the op log, so it works offline and reaches the other devices. */
export function setLook(prefs: Prefs, change: Partial<Look>): Promise<void> {
  const { stamp, name, days } = { ...readLook(prefs), ...change }
  return mutate('user_prefs', USER_PREFS_ID, { supporter_look: JSON.stringify({ ...(stamp ? { stamp } : {}), ...(name ? {} : { name }), ...(days ? {} : { days }) }) })
}

/** Whether the person let the app offer the badge service's page: off until they say so. */
export const pageAllowed = (prefs: Partial<Pick<UserPrefs, 'supporter_page'>> | null | undefined): boolean => prefs?.supporter_page === 'on'

export const allowPage = (on: boolean): Promise<void> => mutate('user_prefs', USER_PREFS_ID, { supporter_page: on ? 'on' : '' })

/**
 * The page where a person supports and gets their key; the address and the code stay in the
 * fragment, which is not sent. Opened on a press only, and never drawn as a link: a browser
 * may look up the host of a link it shows.
 */
export function supporterPageUrl(account: string, origin = location.origin): string {
  return `https://badges.open-todo.app/#from=${encodeURIComponent(origin)}&account=${account}`
}
