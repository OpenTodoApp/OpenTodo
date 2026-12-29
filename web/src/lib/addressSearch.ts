// Address search for the location editor and the location form (OpenSpec change
// address-search-key): results near the user, and the service to credit. Kept out of
// lib/locations.ts, which the first load carries, as only those lazy screens search.
import { api, type MapAttribution, type MapResult } from './api'
import { currentLanguage } from './i18n'
import { geoOf } from './locations'
import { resettable } from './moduleState'
import type { Geo, Place } from './types'

/**
 * Searches an address through the server's map proxy, with the service to credit
 * beside the results (Geoapify's free plan asks for it), in the interface language,
 * with results near `near` first (address-search-key; the server rounds it to
 * about a kilometre).
 */
export async function searchAddresses(q: string, near?: Geo | null): Promise<{ results: MapResult[]; attribution: MapAttribution | null }> {
  const res = await api.mapSearch(q, currentLanguage(), near ?? undefined)
  return { results: res.results, attribution: res.attribution ?? null }
}

let lastPosition: Geo | null = null
resettable('searchNear', () => { lastPosition = null })

/**
 * Where address results should rank first: this device's position when the user
 * has already allowed it (never asks), otherwise the first saved location with
 * coordinates, otherwise nowhere in particular.
 */
export async function searchNear(places: readonly Place[]): Promise<Geo | null> {
  if (!lastPosition && typeof navigator !== 'undefined' && navigator.geolocation && navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName })
      if (status.state === 'granted') {
        lastPosition = await new Promise<Geo | null>((resolve) => navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }), () => resolve(null),
          { enableHighAccuracy: false, timeout: 3000, maximumAge: 30 * 60_000 }))
      }
    } catch { /* no permissions API: fall back to the places */ }
  }
  if (lastPosition) return lastPosition
  for (const p of places) {
    const g = geoOf(p)
    if (g && g !== 'encrypted') return g
  }
  return null
}
