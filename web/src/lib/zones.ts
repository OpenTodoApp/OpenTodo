// The time zones to choose from.
import { isKnownZone } from './dates'

/** Every IANA zone the platform knows, with the viewer's zone and the given ones. */
export function allZones(viewer: string, inUse: readonly string[] = []): string[] {
  const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf
  let list: string[] = []
  try { list = supported ? supported('timeZone') : [] } catch { list = [] }
  // A browser lists one name of a zone that has two: Asia/Calcutta, not Asia/Kolkata.
  return [...new Set([viewer, ...inUse, ...list])].filter(isKnownZone)
}
