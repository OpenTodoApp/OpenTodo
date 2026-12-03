// A theme link opened on this instance (OpenSpec change theme-library, design D3;
// theme-links "Opening a theme link on an instance"). At start, a visit to /theme
// keeps the link's payload on this device; app/themeLink.ts then replaces the
// address with Settings › Appearance, so the fragment leaves the address bar and the
// history entry. The payload survives sign-in (a provider round trip may come back
// in another context, hence local storage), is never sent, and is read once, within
// an hour, by Your themes. Loaded only on a visit to /theme or while a link waits.
import { readJSON, removeItem, writeJSON } from '../deviceStorage'
import { fragmentParam } from './fragment'
import { PENDING_THEME_LINK } from './pendingKey'

export { PENDING_THEME_LINK }
/** How long a kept link waits for its visitor to sign in. */
export const PENDING_THEME_LINK_MS = 60 * 60 * 1000
export const THEME_LINK_PATH = '/theme'
/** Where a theme link opens: Settings › Appearance › Theme. */
export const APPEARANCE_THEME_PATH = '/settings/appearance/theme'

type Pending = { payload: string; at: number }

const accept = (v: unknown): Pending | null => {
  const p = v as Partial<Pending> | null
  return p && typeof p.payload === 'string' && typeof p.at === 'number' ? { payload: p.payload, at: p.at } : null
}

/** Whether an address is /theme. */
export const isThemeLinkPath = (pathname: string) => pathname.replace(/\/+$/, '') === THEME_LINK_PATH

/** On a visit to /theme: keeps its payload, if any. Returns whether this was /theme (the caller then moves to Appearance). */
export function captureThemeLink(loc: Pick<Location, 'pathname' | 'hash'> = location, now = Date.now()): boolean {
  if (!isThemeLinkPath(loc.pathname)) return false
  const payload = fragmentParam(loc.hash, 't')
  if (payload) writeJSON(PENDING_THEME_LINK, { payload, at: now })
  return true
}

/** Whether a kept link is waiting (App takes a signed-in visitor to Appearance for it). */
export function hasPendingThemeLink(now = Date.now()): boolean {
  const p = readJSON<Pending | null>(PENDING_THEME_LINK, null, accept)
  return !!p && now - p.at <= PENDING_THEME_LINK_MS
}

/** Reads and forgets the kept link's payload; null when none, or when it waited more than an hour. */
export function takePendingThemeLink(now = Date.now()): string | null {
  const p = readJSON<Pending | null>(PENDING_THEME_LINK, null, accept)
  if (!p) return null
  removeItem(PENDING_THEME_LINK)
  return now - p.at <= PENDING_THEME_LINK_MS ? p.payload : null
}
