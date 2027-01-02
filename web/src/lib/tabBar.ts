// The phone tab bar's places (OpenSpec change tab-bar-places): four places the person
// chose in Settings → Appearance → Layout, stored as one synced string of the
// preferences row (`tab_bar`, design D2), else the default bar: Inbox, Today and
// Upcoming in the sidebar's order, then Projects. Reading never writes: a place that is
// gone or off shows as the first default place the bar lacks (D3), and the stored value
// stays for when it comes back.
import { tabBarDestinations } from './appearance'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

/** The places that are not a saved view or a project, in the order the picker lists them. */
export const BUILTIN_PLACES = ['inbox', 'today', 'upcoming', 'anytime', 'calendar', 'projects', 'notes', 'habits', 'people', 'nearby', 'search'] as const
export type BuiltinPlace = (typeof BUILTIN_PLACES)[number]
/** A place: a built-in one, `view:<id>` for a saved view or `project:<id>` for a project. */
export type TabPlace = BuiltinPlace | `view:${string}` | `project:${string}`

/** How many places the bar holds (calm-mobile D2: four icons). */
export const TAB_BAR_PLACES = 4

/** The feature a built-in place needs on in the workspace (workspace-feature-switches). */
const PLACE_FEATURE: Partial<Record<BuiltinPlace, PlaceFeature>> = { calendar: 'calendar', notes: 'notes', habits: 'habits', nearby: 'locations' }
type PlaceFeature = 'calendar' | 'notes' | 'habits' | 'locations'

export interface PlaceContext {
  /** Whether a workspace feature is on. */
  on: (feature: PlaceFeature) => boolean
  /** Whether the person has People on (their own preference, not the workspace's). */
  people: boolean
  /** Ids of the saved views that exist. */
  views: ReadonlySet<string>
  /** Ids of the projects shown in the sidebar (neither deleted nor archived). */
  projects: ReadonlySet<string>
}

/** The default bar: the three lists in the person's destination order, then Projects. */
export function defaultPlaces(row: Partial<UserPrefs> | null | undefined): TabPlace[] {
  return [...tabBarDestinations(row), 'projects']
}

/** Whether `place` can be shown now. */
export function placeAvailable(place: string, ctx: PlaceContext): place is TabPlace {
  if (place.startsWith('view:')) return ctx.views.has(place.slice(5))
  if (place.startsWith('project:')) return ctx.projects.has(place.slice(8))
  if (!(BUILTIN_PLACES as readonly string[]).includes(place)) return false
  if (place === 'people') return ctx.people
  const feature = PLACE_FEATURE[place as BuiltinPlace]
  return !feature || ctx.on(feature)
}

/** The stored entries, as written (trimmed, empty ones dropped). */
export function storedPlaces(row: Partial<UserPrefs> | null | undefined): string[] {
  return (row?.tab_bar ?? '').split(',').map((s) => s.trim()).filter(Boolean)
}

/** Whether the person chose the bar's places (the stored value is not empty). */
export function placesChosen(row: Partial<UserPrefs> | null | undefined): boolean {
  return storedPlaces(row).length > 0
}

/**
 * The four places the bar shows (D3): the stored ones that can be shown, in order, each
 * one that cannot (unknown, repeated, gone, off) replaced by the first default place the
 * bar does not hold; nothing stored is the default bar.
 */
export function tabBarPlaces(row: Partial<UserPrefs> | null | undefined, ctx: PlaceContext): TabPlace[] {
  const defaults = defaultPlaces(row)
  const stored = storedPlaces(row)
  if (!stored.length) return defaults
  const wanted: (TabPlace | null)[] = []
  for (let i = 0; i < TAB_BAR_PLACES; i++) {
    const p = stored[i]
    wanted.push(p && placeAvailable(p, ctx) && !wanted.includes(p) ? p : null)
  }
  const spare = [...defaults, ...BUILTIN_PLACES].filter((p) => !wanted.includes(p) && placeAvailable(p, ctx))
  return wanted.map((p) => p ?? spare.shift()!)
}

/** Stores a whole bar, or the default (empty) when it is the default; through the op log, offline-safe. */
export function storePlaces(row: Partial<UserPrefs> | null | undefined, places: readonly TabPlace[]): Promise<void> {
  const same = places.join(',') === defaultPlaces(row).join(',')
  return mutate('user_prefs', USER_PREFS_ID, { tab_bar: same ? '' : places.join(',') })
}

/** Puts `place` in slot `i`; a place another slot holds swaps with it. */
export function withPlace(places: readonly TabPlace[], i: number, place: TabPlace): TabPlace[] {
  const next = [...places]
  const j = next.indexOf(place)
  if (j >= 0) next[j] = next[i]!
  next[i] = place
  return next
}

/** Moves slot `i` by `delta` places, or returns null at an end. */
export function movedPlace(places: readonly TabPlace[], i: number, delta: -1 | 1): TabPlace[] | null {
  const k = i + delta
  if (k < 0 || k >= places.length) return null
  const next = [...places]
  ;[next[i], next[k]] = [next[k]!, next[i]!]
  return next
}

/** Clears the choice: the bar follows the destination order again. */
export function resetPlaces(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { tab_bar: '' })
}
