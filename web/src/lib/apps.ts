// A person's apps of the OpenTodo family (OpenSpec change your-apps, design D2):
// user_prefs.apps holds "" or a JSON array of entries. internal/sync/apps.go reads
// and edits it the same way; both are pinned by web/src/lib/apps.vectors.json.

/** How many entries the list holds, the removed ones included. */
export const MAX_APPS = 12
const MAX_URL = 500

/** One entry: an app, its address, the token that added it ('' for a person) and whether the person removed it. */
export interface AppEntry {
  app: string
  url: string
  by: string
  off?: boolean
}

/** The apps this version can draw, in the order they show (D6), with their names, which are never translated. */
export const FAMILY_APPS = { family: 'OpenTodo Family', read: 'OpenTodo Read', wall: 'OpenTodo Wall' } as const
export type FamilyApp = keyof typeof FAMILY_APPS
export const FAMILY_APP_IDS = Object.keys(FAMILY_APPS) as FamilyApp[]

const APP_ID = /^[a-z]{1,32}$/
const APP_URL = /^(https?:\/\/(?:[\p{L}\p{N}._-]+|\[[0-9a-f:.]+\])(?::[0-9]{1,5})?)(\/[^\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Z}?#\\]*)?$/iu

const isEntry = (e: unknown): e is AppEntry => {
  const a = e as AppEntry | null
  return typeof a === 'object' && a !== null && typeof a.app === 'string' && typeof a.url === 'string'
}

/** Reads a stored value; a malformed one reads as no apps. */
export function parseApps(value: string | null | undefined): AppEntry[] {
  if (!value) return []
  try {
    const list = JSON.parse(value) as unknown
    return Array.isArray(list) && list.every(isEntry) ? list.map((a) => ({ ...a, by: a.by ?? '' })) : []
  } catch {
    return []
  }
}

/** The stored form of a list. */
export const appsValue = (list: readonly AppEntry[]): string => (list.length ? JSON.stringify(list) : '')

/** The address as the list stores it, or null when it is not one an app may have (which keeps javascript: out). */
export function cleanAppUrl(url: string): string | null {
  const m = APP_URL.exec(url)
  if (!m || [...url].length > MAX_URL) return null
  return m[1].toLowerCase() + (m[2] ?? '').replace(/\/+$/, '')
}

/** The entries to show: not removed, and sound. */
export const shownApps = (list: readonly AppEntry[]): AppEntry[] => list.filter((a) => !a.off && APP_ID.test(a.app) && cleanAppUrl(a.url) !== null)

/** Why an address cannot be added by hand, or null when it can (Settings). */
export function appProblem(list: readonly AppEntry[], app: string, url: string): 'invalid' | 'duplicate' | 'full' | null {
  const clean = cleanAppUrl(url)
  if (clean === null) return 'invalid'
  const same = list.find((a) => a.app === app && a.url === clean)
  if (same) return same.off ? null : 'duplicate'
  return list.length >= MAX_APPS && !list.some((a) => a.off) ? 'full' : null
}

/** Adds an app by hand: brings back the same one if it was removed (D4); in a full list it takes the oldest removed one's place. */
export function addApp(list: readonly AppEntry[], app: string, url: string): AppEntry[] {
  const clean = cleanAppUrl(url)
  if (clean === null || appProblem(list, app, url)) return [...list]
  if (list.some((a) => a.app === app && a.url === clean)) return list.map((a) => (a.app === app && a.url === clean ? { app, url: clean, by: a.by } : a))
  const dropped = list.length >= MAX_APPS ? list.findIndex((a) => a.off) : -1
  return [...list.filter((_, i) => i !== dropped), { app, url: clean, by: '' }]
}

/** Removes an app: one that added itself stays, marked, so it does not come back the next day (D4). */
export function removeApp(list: readonly AppEntry[], app: string, url: string): AppEntry[] {
  const it = (a: AppEntry) => a.app === app && cleanAppUrl(a.url) === url
  return list.flatMap((a) => (!it(a) ? [a] : a.by ? [{ ...a, off: true }] : []))
}

/** One app as a person sees it. */
export interface YourApp {
  app: FamilyApp
  url: string
  /** Its name, with the host when two entries are the same app (D5). */
  name: string
}

const isFamilyApp = (app: string): app is FamilyApp => Object.hasOwn(FAMILY_APPS, app)
const hostOf = (url: string) => url.replace(/^https?:\/\//i, '').split('/', 1)[0]

/** The other apps to draw, in their order (D6); one this version does not know is left out. */
export function yourApps(list: readonly AppEntry[]): YourApp[] {
  const known = shownApps(list).flatMap(({ app, url }) => (isFamilyApp(app) ? [{ app, url: cleanAppUrl(url) ?? '' }] : []))
  return known
    .sort((a, b) => FAMILY_APP_IDS.indexOf(a.app) - FAMILY_APP_IDS.indexOf(b.app) || (a.url < b.url ? -1 : 1))
    .map((a) => ({ ...a, name: known.some((b) => b !== a && b.app === a.app) ? `${FAMILY_APPS[a.app]} (${hostOf(a.url)})` : FAMILY_APPS[a.app] }))
}
