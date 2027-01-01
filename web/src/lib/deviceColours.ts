// A device's own colours (OpenSpec change own-colours-per-device; appearance-preferences
// "Own colours on one device"): while on, the mode, the accent and the themes are kept on
// this device, laid over the preferences row before anything reads it (design D1), and
// every setter of those fields writes here instead of an op (D2). Never synced, exported
// or cleared at sign-out. First-load code: keep it small.
import { createStoredValue, jsonCodec } from './deviceStorage'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export const DEVICE_COLOURS_KEY = 'opentodo.deviceColours'
const FIELDS = ['mode', 'accent', 'accent_custom', 'light', 'dark'] as const
export type DeviceColours = Record<`theme_${(typeof FIELDS)[number]}`, string>

/** The five fields of a row or a stored object, '' for one that is missing (the default). */
function pick(from: object): DeviceColours {
  return Object.fromEntries(FIELDS.map((f) => {
    const v = (from as Record<string, unknown>)[`theme_${f}`]
    return [`theme_${f}`, typeof v === 'string' ? v : '']
  })) as DeviceColours
}

const json = jsonCodec<DeviceColours | null>(null, (v) => (v && !Array.isArray(v) && typeof v === 'object' ? pick(v) : null))
const stored = createStoredValue<DeviceColours | null>(DEVICE_COLOURS_KEY,
  { parse: json.parse, serialize: (v) => (v ? json.serialize(v) : null) }, { crossTab: true })

/** This device's own colours, or null while it follows the account. */
export const useDeviceColours = stored.use
export const getDeviceColours = stored.get

/** The row as this device shows it; the row itself is not changed. */
export function withDeviceColours<T extends Partial<UserPrefs>>(row: T, own: DeviceColours | null): T {
  return own ? { ...row, ...own } : row
}

/** Turns own colours on, starting from the account's (`row`), or off. */
export function setDeviceColours(on: boolean, row: Partial<UserPrefs> | null | undefined): void {
  stored.set(on ? pick(row ?? {}) : null)
}

/** Keeps the choice on this device while it has its own colours; false when it follows the account. */
export function keepOnDevice(patch: Partial<DeviceColours>): boolean {
  const own = stored.get()
  if (own) stored.set({ ...own, ...patch })
  return !!own
}

/** Writes a colour choice where it belongs: on this device, or to the account as one op per field. */
export async function writeColours(patch: Partial<DeviceColours>): Promise<void> {
  if (!keepOnDevice(patch)) await mutate('user_prefs', USER_PREFS_ID, patch)
}
