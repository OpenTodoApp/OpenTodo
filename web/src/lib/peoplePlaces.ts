// People by where they live (OpenSpec change people-orbit, design D3): worked out on the
// device from what the user wrote; nothing is looked up.
import { formatTime, instantToLocalDue, isKnownZone, viewerZone, zoneCity } from './dates'
import type { Person } from './types'
import { allZones } from './zones'

/** A place as it is compared: without case, accents or double spaces. */
export const placeKey = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase()

export interface PeoplePlace {
  key: string
  name: string
  /** A time zone somebody there has, or empty. */
  timezone: string
  people: Person[]
}

/** The places with most people first; the same text but for case and accents is the same place. */
export function peoplePlaces(people: readonly Person[]): PeoplePlace[] {
  const out = new Map<string, PeoplePlace>()
  for (const p of people) {
    const key = p._e2ee?.raw?.lives_in ? '' : placeKey(p.lives_in ?? '')
    if (!key) continue
    const at = out.get(key) ?? { key, name: p.lives_in!.trim(), timezone: '', people: [] }
    at.people.push(p)
    if (p.timezone && isKnownZone(p.timezone)) at.timezone ||= p.timezone
    out.set(key, at)
  }
  return [...out.values()].sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name))
}

/** The time zone of a town named like one: "Lisbon, Portugal" is Europe/Lisbon; empty for any other. */
export function zoneOfPlace(place: string): string {
  const town = placeKey(place.split(',')[0])
  return town ? allZones(viewerZone()).find((z) => z.includes('/') && placeKey(zoneCity(z)) === town) ?? '' : ''
}

/** "14:20", the time it is there now; empty for a zone this device does not know. */
export const timeIn = (zone: string | null | undefined, now = Date.now()): string => (zone && isKnownZone(zone) ? formatTime(instantToLocalDue(now, zone).time) : '')
