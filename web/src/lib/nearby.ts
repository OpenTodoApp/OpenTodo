// Nearby (OpenSpec change nearby-tasks): the open tasks whose location lies within a
// radius of this device's position, nearest first, grouped by where they happen. The
// position is read here, used here and kept only in memory: it never reaches the
// server, synced data or storage (design D2). The radius is a choice of this device.
import { assignedToSomeoneElse, listed } from './dayLists'
import { locationLabel, shownLocation } from './locations'
import { currentLocale, formatNumber } from './i18n'
import type { Geo, Place, Task } from './types'

/** The radii offered, in metres (design D3). */
export const NEARBY_RADII = [500, 2000, 5000] as const
export type NearbyRadius = (typeof NEARBY_RADII)[number]
export const DEFAULT_RADIUS: NearbyRadius = 2000
const RADIUS_KEY = 'nearby:radius'

/** The radius this device chose, else 2 km. */
export function readRadius(): NearbyRadius {
  try {
    const v = Number(localStorage.getItem(RADIUS_KEY))
    return (NEARBY_RADII as readonly number[]).includes(v) ? v as NearbyRadius : DEFAULT_RADIUS
  } catch { return DEFAULT_RADIUS }
}

export function storeRadius(r: NearbyRadius): void {
  try { localStorage.setItem(RADIUS_KEY, String(r)) } catch { /* private mode: the choice lasts this visit */ }
}

const EARTH_M = 6_371_008.8

/** The straight-line distance between two points in metres (haversine). */
export function distanceMetres(a: Geo, b: Geo): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** "350 m" under 1 km (to 10 m), "1.6 km" (or "2 km") under 10 km, "12 km" beyond, in the app's language. */
export function formatDistance(m: number): string {
  if (m < 1000) return `${formatNumber(Math.max(10, Math.round(m / 10) * 10))} m`
  if (m < 10_000) return `${new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(Math.round(m / 100) / 10)} km`
  return `${formatNumber(Math.round(m / 1000))} km`
}

/** One place on the list: where, how far, and its open tasks in their order. */
export interface NearbyGroup {
  key: string
  label: string
  distance: number
  tasks: Task[]
}

/**
 * The groups within `radius` of `here`, nearest first (design D1). A task counts when it
 * is open, listed (not in an archived project, not a graduated habit), not someone else's,
 * and its location has coordinates readable here: the linked saved location's, else its
 * own. Tasks at the same saved location, or at the same point, share a group.
 */
export function nearbyGroups(tasks: readonly Task[], places: readonly Place[], archived: ReadonlySet<string>, me: string | null | undefined, here: Geo, radius: number): NearbyGroup[] {
  const byPlace = new Map(places.map((p) => [p.id, p]))
  const groups = new Map<string, NearbyGroup>()
  for (const task of tasks) {
    if (task.completed_at || task.deleted_at || !listed(task, archived) || assignedToSomeoneElse(task, me)) continue
    const shown = shownLocation(task, byPlace)
    if (!shown || shown.encrypted || shown.lat === undefined || shown.lon === undefined) continue
    const distance = distanceMetres(here, { lat: shown.lat, lon: shown.lon })
    if (distance > radius) continue
    const key = shown.place ? `place:${shown.place.id}` : `at:${shown.lat},${shown.lon}`
    const group = groups.get(key)
    if (group) group.tasks.push(task)
    else groups.set(key, { key, label: locationLabel(shown), distance, tasks: [task] })
  }
  const out = [...groups.values()].sort((a, b) => a.distance - b.distance || a.label.localeCompare(b.label))
  for (const g of out) g.tasks.sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1))
  return out
}

/** Where this device is: asked once per call, never stored (D2). */
export type HereState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'here'; geo: Geo; at: number }
  | { kind: 'denied' }
  | { kind: 'unavailable' }

/** Reads the position; resolves to the state to show. */
export function readPosition(): Promise<HereState> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({ kind: 'unavailable' })
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ kind: 'here', geo: { lat: pos.coords.latitude, lon: pos.coords.longitude }, at: Date.now() }),
    (err) => resolve(err.code === 1 ? { kind: 'denied' } : { kind: 'unavailable' }),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 60_000 },
  ))
}

/** Whether the person already allowed the position here, so the list can read it without a tap. */
export async function positionAllowed(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return false
    return (await navigator.permissions.query({ name: 'geolocation' as PermissionName })).state === 'granted'
  } catch { return false }
}
