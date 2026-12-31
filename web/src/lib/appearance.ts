// The user's appearance (OpenSpec change theming): mode (system, light, dark) and
// accent theme, two fields of the synced `user_prefs` row. Applied as attributes
// on <html> (data-theme, data-accent) so CSS does the rest without re-rendering,
// with the bar colour and color-scheme kept in step. The last applied appearance
// is cached on the device for public/appearance.js, which applies it before the
// first paint; the cache is written from the synced value only, never the reverse.
// The custom accent (accent-colour) is a picked colour whose derived values are set
// as inline properties on the root; the derivation itself loads lazily.
import { ACCENTS, CUSTOM_ACCENT, DARK_BAR, DEFAULT_ACCENT, LIGHT_BAR, isAccent, type AccentId, type ThemeAccent } from '../ui/tokens/accents'
import type { FeatureId } from './features'
import { mutate } from './ops'
import type { ThemeModePref, UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'
import { readJSON, writeJSON } from './deviceStorage'
import { writeColours } from './deviceColours'
import { applyTheme, readThemeCache, writeThemeCache, type ThemeCache } from './theme/apply'
import { setSystemBars } from './shell'
import { hexToRgb, labToRgb, lchToLab, toHex } from './colourMath'
import { resettable } from './moduleState'

export const THEME_MODES: readonly ThemeModePref[] = ['system', 'light', 'dark']

/**
 * Destinations the user may promote from the sidebar's More group to its primary items (app-shell "Sidebar structure").
 * `notes` left with notes-space (D4) and `habits` with habits-space (D6): each is a sidebar space now; a stored `notes`
 * or `habits` is ignored on read and kept in the row.
 * fewer-destinations (D2, D4, D7): Anytime is primary; Loop home and Next are gone; Waiting, Someday and Assigned to me
 * are built-in views, pinned like any view. A stored `loop`, `next`, `anytime`, `waiting`, `someday` or `assigned` is
 * ignored here and kept in the row (lib/favourites shows a promoted built-in view as a favourite).
 * Review (sidebar-review-promotable, GitHub issue 3074) keeps its due marker among the primary items.
 */
export const PROMOTABLE = ['completed', 'feed', 'trash', 'filter', 'focus', 'review'] as const
export type Promotable = (typeof PROMOTABLE)[number]

/** The workspace feature of a destination that has one (workspace-feature-switches D4); the others are always on. */
const DESTINATION_FEATURES: Partial<Record<string, FeatureId>> = { calendar: 'calendar', focus: 'focus', review: 'reviews' }

/** The destinations among `ids` whose feature the current workspace allows (`on`); stored promotions are not touched. */
export function destinationsIn<T extends string>(ids: readonly T[], on: (id: FeatureId | null | undefined) => boolean): T[] {
  return ids.filter((id) => on(DESTINATION_FEATURES[id]))
}

/** Row density (appearance-preferences "Density preference"); unknown stored values read as comfortable. */
export const DENSITIES = ['comfortable', 'compact'] as const
export type Density = (typeof DENSITIES)[number]

/** A stored custom colour: lowercase `#rrggbb` (accent-colour D1). */
export const CUSTOM_HEX = /^#[0-9a-f]{6}$/

/** The derived values of a custom accent (lib/accentDerive.ts), each `#rrggbb`. */
export interface CustomAccentValues {
  light: string
  dark: string
  on: string
  /** The dark-mode button, only when it differs from the light accent. */
  button?: string
}

export interface Appearance {
  mode: ThemeModePref
  /** A built-in theme, or `custom` when a valid custom colour is stored. */
  accent: ThemeAccent
  /** The stored custom colour, kept while a built-in theme is chosen. */
  custom?: string
  /** Row density; comfortable when absent. */
  density?: Density
  /** Promoted sidebar destinations, in the More group's order; unknown stored entries are dropped on read, kept in the row. */
  sidebar?: Promotable[]
}

/** Reads a stored row: a missing row or an unknown value (from a newer client) is the default. The row is not changed. */
export function readAppearance(row: Partial<UserPrefs> | null | undefined): Appearance {
  const mode = THEME_MODES.includes(row?.theme_mode as ThemeModePref) ? (row!.theme_mode as ThemeModePref) : 'system'
  const wanted = new Set((row?.sidebar_destinations ?? '').split(',').map((s) => s.trim()).filter(Boolean))
  const custom = typeof row?.theme_accent_custom === 'string' && CUSTOM_HEX.test(row.theme_accent_custom) ? row.theme_accent_custom : undefined
  // `custom` without a valid colour reads as the default (appearance-preferences "Custom without a colour").
  const accent: ThemeAccent = row?.theme_accent === CUSTOM_ACCENT ? (custom ? CUSTOM_ACCENT : DEFAULT_ACCENT) : isAccent(row?.theme_accent) ? row!.theme_accent as AccentId : DEFAULT_ACCENT
  return {
    mode,
    accent,
    ...(custom ? { custom } : {}),
    density: row?.density === 'compact' ? 'compact' : 'comfortable',
    sidebar: PROMOTABLE.filter((id) => wanted.has(id)),
  }
}

/**
 * Changes the mode, the accent or the density through the op log (offline-safe,
 * synced); a device with its own colours keeps the mode and the accent (deviceColours.ts).
 * `row_detail` is retired (rows-v2 D1): kept in the schema, never written.
 */
export function setAppearance(field: 'theme_mode' | 'theme_accent' | 'density', value: string): Promise<void> {
  return field === 'density' ? mutate('user_prefs', USER_PREFS_ID, { density: value }) : writeColours({ [field]: value })
}

/**
 * Chooses a custom colour (accent-colour D1): the theme `custom` and the colour,
 * two fields of one batch under one timestamp. Choosing a built-in theme later
 * writes `theme_accent` only, so the colour is kept for next time.
 */
export function setCustomAccent(hex: string): Promise<void> {
  if (!CUSTOM_HEX.test(hex)) return Promise.reject(new Error(`not a #rrggbb colour: ${hex}`))
  return writeColours({ theme_accent: CUSTOM_ACCENT, theme_accent_custom: hex })
}

/** Promotes or demotes one destination; the stored list keeps entries this client does not know. */
export async function setPromoted(row: Partial<UserPrefs> | null | undefined, id: Promotable, on: boolean): Promise<void> {
  const current = (row?.sidebar_destinations ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const next = on ? (current.includes(id) ? current : [...current, id]) : current.filter((x) => x !== id)
  await mutate('user_prefs', USER_PREFS_ID, { sidebar_destinations: next.join(',') })
}

/**
 * Default-primary destinations hidden by the user (sidebar-hide-all-items, GitHub issue 3292),
 * stored in `sidebar_destinations` with a `-` prefix (e.g. `-anytime`, `-views`) so older clients
 * ignore and preserve them without an op schema change. Inbox always stays visible.
 */
export function readHiddenDestinations(row: Partial<UserPrefs> | null | undefined): HideablePrimary[] {
  const wanted = new Set(splitIds(row?.sidebar_destinations))
  return HIDEABLE_PRIMARY.filter((id) => wanted.has(`-${id}`))
}

/** Shows or hides any optional destination among the primary sidebar items; Inbox stays visible and unknown stored entries are kept. */
export async function setDestinationShown(row: Partial<UserPrefs> | null | undefined, id: DestinationId, shown: boolean): Promise<void> {
  if (id === 'inbox') return
  if ((PROMOTABLE as readonly string[]).includes(id)) return setPromoted(row, id as Promotable, shown)
  const token = `-${id}`
  const current = splitIds(row?.sidebar_destinations)
  const next = shown ? current.filter((x) => x !== token) : (current.includes(token) ? current : [...current, token])
  await mutate('user_prefs', USER_PREFS_ID, { sidebar_destinations: next.join(',') })
}

/** Whether the bottom Schedule box is shown in the sidebar (sidebar-hide-all-items, #3292); default is true. */
export function readSidebarScheduleShown(row: Partial<UserPrefs> | null | undefined): boolean {
  return !splitIds(row?.sidebar_destinations).includes('-schedule')
}

/** Shows or hides the bottom Schedule box in the sidebar through `sidebar_destinations` (`-schedule`); unknown entries are kept. */
export async function setSidebarScheduleShown(row: Partial<UserPrefs> | null | undefined, shown: boolean): Promise<void> {
  const current = splitIds(row?.sidebar_destinations)
  const next = shown ? current.filter((x) => x !== '-schedule') : (current.includes('-schedule') ? current : [...current, '-schedule'])
  await mutate('user_prefs', USER_PREFS_ID, { sidebar_destinations: next.join(',') })
}

/**
 * Sidebar counts (sidebar-polish D1, appearance-preferences "Sidebar counts
 * preference"): `today` shows numbers at rest on Inbox and Today only (the quiet
 * sidebar, stored as ''), `all` on every project, label and saved-view row.
 */
export const SIDEBAR_COUNTS = ['today', 'all'] as const
export type SidebarCounts = (typeof SIDEBAR_COUNTS)[number]

/** Reads the stored choice; an empty or unknown value (from a newer client) is the default. The row is not changed. */
export function readSidebarCounts(row: Partial<UserPrefs> | null | undefined): SidebarCounts {
  return row?.sidebar_counts === 'all' ? 'all' : 'today'
}

/** Writes the choice through the op log (offline-safe, synced); the default is stored as ''. */
export function setSidebarCounts(value: SidebarCounts): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { sidebar_counts: value === 'all' ? 'all' : '' })
}

/** The destinations that are primary by default, in the default order (app-shell "Sidebar structure", fewer-destinations D7). */
export const FIXED_DESTINATIONS = ['inbox', 'today', 'upcoming', 'anytime', 'calendar', 'views'] as const
export type FixedDestination = (typeof FIXED_DESTINATIONS)[number]
/** Default-primary destinations that can be hidden into More (Inbox stays always visible, #3292). */
export const HIDEABLE_PRIMARY = ['today', 'upcoming', 'anytime', 'calendar', 'views'] as const
export type HideablePrimary = (typeof HIDEABLE_PRIMARY)[number]
export type DestinationId = FixedDestination | Promotable

const splitIds = (s: string | null | undefined) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean)

/**
 * The primary destinations in the user's order (sidebar-polish D3): the ids of the
 * stored order that are in `primary` come first, in the stored order; the others
 * follow in their order in `primary` (the default order). Unknown stored ids are
 * ignored here and kept in the row.
 */
export function orderDestinations<T extends string>(primary: readonly T[], stored: string | null | undefined): T[] {
  const present = new Set<string>(primary)
  const seen = new Set<string>()
  const first: T[] = []
  for (const id of splitIds(stored)) {
    if (present.has(id) && !seen.has(id)) { seen.add(id); first.push(id as T) }
  }
  return [...first, ...primary.filter((id) => !seen.has(id))]
}

/** Every destination that can be primary, in the user's order: the fixed six and the promotable ones. */
export function destinationOrder(row: Partial<UserPrefs> | null | undefined): DestinationId[] {
  return orderDestinations<DestinationId>([...FIXED_DESTINATIONS, ...PROMOTABLE], row?.sidebar_order)
}

/** The destinations the phone tab bar holds, in the default order (app-shell "Phone navigation"). Search is not one of them. */
export const TAB_BAR_DESTINATIONS = ['inbox', 'today', 'upcoming'] as const
export type TabBarDestination = (typeof TAB_BAR_DESTINATIONS)[number]

/**
 * Inbox, Today and Upcoming in the user's destination order (appearance-preferences
 * "Primary destination order"). Anything else in the stored order is ignored, and a
 * destination missing from it follows in the default order. Search stays outside this.
 */
export function tabBarDestinations(row: Partial<UserPrefs> | null | undefined): TabBarDestination[] {
  return orderDestinations(TAB_BAR_DESTINATIONS, row?.sidebar_order)
}

/**
 * Moves one destination by `delta` places in the full order and stores it whole
 * (last-writer-wins on the order). Ids this client does not know stay at the end.
 * Resolves to false when the destination is already at that edge.
 */
export async function moveDestination(row: Partial<UserPrefs> | null | undefined, id: DestinationId, delta: number): Promise<boolean> {
  const order = destinationOrder(row)
  const from = order.indexOf(id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= order.length) return false
  order.splice(to, 0, ...order.splice(from, 1))
  const known = new Set<string>(order)
  const unknown = splitIds(row?.sidebar_order).filter((x) => !known.has(x))
  await mutate('user_prefs', USER_PREFS_ID, { sidebar_order: [...order, ...unknown].join(',') })
  return true
}

/** The light-mode bar colour of an accent. */
export function lightBar(accent: AccentId): string {
  return ACCENTS.find((a) => a.id === accent)?.bar ?? ACCENTS[0].bar
}

/** A theme's canvas as `#rrggbb`, or null when its token cannot be read. */
function canvasHex(tokens: Record<string, string>): string | null {
  // Theme tokens are `oklch(L C H)` (theme/derive.ts formatLch) or `#rrggbb`; the
  // CSS resolver (ui/tokens/resolve.ts) stays out of the first-load bundle.
  const v = tokens.canvas?.trim() ?? ''
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*[\d.]+\s*)?\)$/.exec(v)
  if (m) return toHex(labToRgb(lchToLab(Number(m[1]), Number(m[2]), Number(m[3]))))
  try {
    return toHex(hexToRgb(v.slice(0, 7)))
  } catch {
    return null
  }
}

/** The device cache read by public/appearance.js before the first paint. */
export const CACHE_KEY = 'ot.appearance'

/** The inline root properties a custom accent sets (accent-colour D3): the inputs of the stylesheet's accent derivation. */
const CUSTOM_PROPS = { light: '--ot-al-accent', dark: '--ot-ad-accent-text', on: '--ot-a-on-accent', button: '--ot-ad-accent' } as const

/**
 * The inline properties of a custom accent on an element (a preview, the Custom
 * tile). `--ot-ad-accent: initial` keeps an inherited dark button from showing
 * through when this accent has none.
 */
export function customAccentStyle(v: CustomAccentValues): Record<string, string> {
  return { [CUSTOM_PROPS.light]: v.light, [CUSTOM_PROPS.dark]: v.dark, [CUSTOM_PROPS.on]: v.on, [CUSTOM_PROPS.button]: v.button ?? 'initial' }
}

const validValues = (v: unknown): v is CustomAccentValues & { input: string } => {
  const o = v as Record<string, unknown> | null
  const hex = (x: unknown) => typeof x === 'string' && CUSTOM_HEX.test(x)
  return !!o && hex(o.input) && hex(o.light) && hex(o.dark) && hex(o.on) && (o.button === undefined || hex(o.button))
}

/** The derived values cached on this device for `hex`, if the cache holds them (accent-colour D4). */
export function cachedCustom(hex: string | undefined): CustomAccentValues | null {
  if (!hex) return null
  const c = readJSON<{ custom?: unknown } | null>(CACHE_KEY, null)?.custom
  if (!validValues(c) || c.input !== hex) return null
  return { light: c.light, dark: c.dark, on: c.on, ...(c.button ? { button: c.button } : {}) }
}

/** Derives a custom accent; the derivation loads on first use (it is not part of the first load). */
export async function deriveCustom(hex: string): Promise<CustomAccentValues> {
  const { deriveAccent } = await import('./accentDerive')
  const d = deriveAccent(hex)
  return { light: d.light, dark: d.dark, on: d.on, ...(d.button ? { button: d.button } : {}) }
}

/**
 * The resolved themes of each side (theme-engine D4, D5): what public/appearance.js
 * applied from the device cache until the app resolves the synced choice. An absent
 * side is its OpenTodo theme.
 */
let themesNow: ThemeCache = readThemeCache()
let lastApplied: { a: Appearance; doc: Document; derived?: CustomAccentValues | null } | null = null
/** The bar colour last handed to a native shell, so it is sent only when it changes. */
let barsSent = ''
resettable('appearanceThemes', () => { themesNow = readThemeCache(); lastApplied = null; barsSent = '' })

/** The side the app shows: the mode, or under `system` the operating system's scheme. */
export function effectiveSide(mode: ThemeModePref, doc: Document | undefined = typeof document === 'undefined' ? undefined : document): 'light' | 'dark' {
  if (mode !== 'system') return mode
  return doc?.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/**
 * Sets the resolved themes of both sides, remembers them on the device (never an op)
 * and applies them with the last appearance. A side left out shows its OpenTodo theme.
 */
export function setAppearanceThemes(t: ThemeCache): void {
  themesNow = t
  writeThemeCache(t)
  reapplyAppearance()
}

const appliedListeners = new Set<() => void>()

/** Runs `fn` after each appearance the app applies to its own document (the native channel's theme, native-kit D2); returns the way to stop. */
export function onAppearanceApplied(fn: () => void): () => void {
  appliedListeners.add(fn)
  return () => void appliedListeners.delete(fn)
}

/** The appearance last applied and the resolved themes of both sides, or null before the first. */
export function appearanceNow(): { appearance: Appearance; themes: ThemeCache } | null {
  return lastApplied && lastApplied.doc === document ? { appearance: lastApplied.a, themes: themesNow } : null
}

/** Applies the last appearance again (the operating system switched between light and dark). */
export function reapplyAppearance(): void {
  if (lastApplied) applyAppearance(lastApplied.a, lastApplied.doc, lastApplied.derived)
}

/**
 * Applies an appearance to a document (normally the app's own). The custom accent
 * needs its derived values; without them the default accent shows. The theme of the
 * side shown applies on top (theme-engine D4): its sheet sets every colour token, so
 * the accent preference only shows on the OpenTodo themes (D7).
 */
export function applyAppearance(a: Appearance, doc: Document = document, derived?: CustomAccentValues | null): void {
  lastApplied = { a, doc, derived }
  const root = doc.documentElement
  if (a.mode === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', a.mode)
  const custom = a.accent === CUSTOM_ACCENT && a.custom && derived ? derived : null
  // Only the inputs are set, never --ot-accent itself, so the high-contrast block still wins (design D3).
  for (const k of ['light', 'dark', 'on', 'button'] as const) {
    const v = custom?.[k]
    if (v) root.style.setProperty(CUSTOM_PROPS[k], v)
    else root.style.removeProperty(CUSTOM_PROPS[k])
  }
  const accent = custom ? CUSTOM_ACCENT : a.accent === CUSTOM_ACCENT ? DEFAULT_ACCENT : a.accent
  if (accent === DEFAULT_ACCENT) root.removeAttribute('data-accent')
  else root.setAttribute('data-accent', accent)
  // Density (appearance-preferences): CSS tightens rows under data-density="compact";
  // touch targets keep their size through the coarse-pointer rules.
  if (a.density === 'compact') root.setAttribute('data-density', 'compact')
  else root.removeAttribute('data-density')
  setMeta(doc, 'color-scheme', a.mode === 'system' ? 'light dark' : a.mode)
  const side = effectiveSide(a.mode, doc)
  applyTheme(themesNow[side] ?? null, doc)
  // The bar: the accent in light mode, the dark canvas in dark mode; under system
  // both, with media queries, so the browser switches on its own (design D8). A theme
  // brings its own bar colour (theme-engine D8).
  const bar = custom ? custom.light : lightBar(accent as AccentId)
  const lightBarColour = themesNow.light?.bar ?? bar
  const darkBarColour = themesNow.dark?.bar ?? DARK_BAR
  for (const m of [...doc.head.querySelectorAll('meta[name="theme-color"]')]) m.remove()
  const add = (content: string, media?: string) => {
    const m = doc.createElement('meta')
    m.name = 'theme-color'
    m.content = content
    if (media) m.setAttribute('media', media)
    doc.head.append(m)
  }
  if (a.mode === 'system') {
    add(lightBarColour, '(prefers-color-scheme: light)')
    add(darkBarColour, '(prefers-color-scheme: dark)')
  } else add(a.mode === 'dark' ? darkBarColour : lightBarColour)
  // A native shell's bars take the colour the page draws under the status bar: the
  // canvas, also in light mode, where the browser's bar is the accent (native-shells
  // "System bars follow the app's theme", GitHub issue 2259).
  const theme = themesNow[side]
  const shown = (theme && canvasHex(theme.tokens)) ?? (side === 'dark' ? DARK_BAR : LIGHT_BAR)
  if (doc === document && shown !== barsSent && setSystemBars(shown)) barsSent = shown
  // Private mode or blocked storage: the next start shows the defaults until the row is read.
  writeJSON(CACHE_KEY, { mode: a.mode, accent, bar, ...(custom ? { custom: { input: a.custom, ...custom } } : {}) })
  if (doc === document) for (const fn of appliedListeners) fn()
}

function setMeta(doc: Document, name: string, content: string) {
  let m = doc.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!m) {
    m = doc.createElement('meta')
    m.name = name
    doc.head.append(m)
  }
  m.content = content
}
