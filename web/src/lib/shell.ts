// The native shell bridge (OpenSpec change native-shells, design D5): a shell such
// as the Android app exposes `window.opentodoShell` to pages of the configured
// server's origin only. Everything here is optional: outside a shell `shell()` is
// null and every caller keeps today's browser behaviour. A method the shell does not
// list in `capabilities` is never called, so an older shell keeps working for the
// capabilities both sides know. The bridge comes from the platform port.
import { resettable } from './moduleState'
import { platform } from './platform'
import type { ShellCapability, ShellCapture, ShellFocus, ShellGeofencePayload, ShellHaptic, ShellLocationPermission, ShellPermission, ShellPlace, ShellQuickAddRequest, ShellQuickAddState, ShellReminder, ShellReminderWithdrawal, ShellSystemBars, ShellWidgetData, ShellWidgetSlice } from '../generated/bridge'

// The payload types come from the bridge contract (mobile/contract/schema, bridge-contract D2).
export type { ShellApplePushError, ShellApplePushRegistration, ShellApplePushState, ShellApplePushToken, ShellCapability, ShellCapture, ShellFocus, ShellGeofence, ShellGeofencePayload, ShellHaptic, ShellLocationPermission, ShellPermission, ShellPlace, ShellPushError, ShellPushState, ShellPushSubscription, ShellQuickAddRequest, ShellQuickAddState, ShellReminder, ShellReminderWithdrawal, ShellSystemBars, ShellWidgetData } from '../generated/bridge'

/** What a widget row may carry besides its own fields: its deadline and subtask progress. */
export type ShellWidgetDetails = Pick<import('../generated/bridge').ShellWidgetTodayRow, 'deadline' | 'subtasks'>

/** The bridge version this web app speaks. */
export const BRIDGE_VERSION = 1

/** The oldest shell app version this web app expects (bumped when a shell bug needs a forced update). */
export const MIN_SHELL_APP = '0.10.0'

/** What the shell injects: the version fields plus the methods of bridge version 1. */
export interface OpenTodoShell {
  bridge: number
  platform: 'android' | 'ios' | 'desktop'
  app: string
  capabilities: string[]
  /**
   * bridge-contract D4: the contract version the shell was generated from (mobile/contract/VERSION).
   * With `surfaces` in `capabilities`, the web app opens the version 2 channel.
   */
  schema?: number
  /**
   * play-location-later: set by the Android app built for Google Play, which leaves
   * location reminders out until Play approves background location (the GitHub and
   * F-Droid app has them). Absent elsewhere.
   */
  store?: 'play'
  /** text-size D3: the Android system font scale (1 = 100 %). The iOS shell leaves it to WebKit. */
  textScale?: number
  /** text-size D3: the page applies `textScale` itself, so the Android web view stops scaling its text. */
  textScaleApplied?(): void
  scheduleReminders?(json: string): Promise<ShellPermission> | ShellPermission | void
  testNotification?(): Promise<boolean> | boolean | void
  /** ios-withdraw-reminders D1: a JSON `ShellReminderWithdrawals`; the shell removes those reminders' notifications shown before `before`. */
  withdrawReminders?(json: string): void
  clearWidgets?(): void
  publishWidget?(json: string): void
  biometricStore?(keyB64: string): Promise<boolean> | boolean
  biometricRead?(): Promise<string | null> | string | null
  biometricForget?(): void
  openExternal?(url: string): void
  /**
   * app-links D6: hands a link into another app to the system when its scheme is
   * on `schemes` (the viewer's list, a JSON array) and not on the shell's own deny
   * list; opens nothing otherwise.
   */
  openAppLink?(url: string, schemes: string): void
  /** theme-engine D8: the status and navigation bar colour, `{"color":"#rrggbb","dark":bool}` (dark: light icons). */
  setSystemBars?(json: string): void
  /**
   * location-reminders D3: replaces the watched regions with a `ShellGeofencePayload`
   * and answers the background location state. It asks for the permission only
   * when the payload says `ask` and the shell has a screen; without background
   * permission it registers nothing.
   */
  scheduleGeofences?(json: string): Promise<ShellLocationPermission> | ShellLocationPermission | void
  /** Ask the phone for the microphone before the page records. True once it is allowed. */
  requestMicrophone?(): Promise<boolean> | boolean
  /**
   * shell-repairs D2: one chunk of a file made in the page (a `ShellFileChunk` of
   * lib/saveFile.ts). Answers `more` for a chunk that is not the last; the last one
   * opens the phone's save dialog and answers `saved`, `cancelled` or `failed`.
   */
  saveFile?(json: string): Promise<string> | string
  /** shell-repairs D5: the platform's own feedback for a `ShellHaptic`; an unknown kind is ignored. */
  haptic?(kind: string): void
  /** A foreground cue whose playback follows the phone's mute policy. */
  playCompletionSound?(): void
  /** shell-reminders-on D3: opens the system page where exact alarms are allowed (Android, the visible app). */
  openAlarmSettings?(): void
  /** android-reminders-on-time: whether Android restricts the app in the background (not exempt from battery optimisation). */
  batteryRestricted?(): Promise<boolean> | boolean
  /** android-reminders-on-time: opens the app's system page, where the user lets it run unrestricted (the visible app). */
  openBatterySettings?(): void
  /**
   * android-urgent-alarms D4: the user turned Urgent on; the shell opens the system page
   * for what an urgent reminder still lacks (exact alarms, full-screen), each once per device.
   */
  allowUrgentAlarms?(): void
  /**
   * shell-reminders-on D4: a background run's web app is done; the shell ends the run. The
   * JSON names what the run saved (android-quick-add-notification D4: `{"added": [taskIds]}`).
   */
  backgroundDone?(json?: string): void
  /**
   * pull-to-sync D4: the page showing handles a pull down itself, so a shell with its
   * own pull to refresh (`pull-refresh`) turns that off until another page loads.
   */
  pullHandled?(): void
  /** shell-reveal-on-paint D1: the page's first frame with the app's own content is drawn (`first-paint`). */
  painted?(): void
  /**
   * shell-push D5: registers with the UnifiedPush app the user chose (the visible app
   * may open its link screen) and answers a JSON `ShellPushSubscription`, or `{"error": ShellPushError}`.
   */
  pushSubscribe?(vapidKey: string): Promise<string> | string
  /** shell-push D5: a JSON `ShellPushState`. Asks the user nothing; works in a background run. */
  pushState?(): Promise<string> | string
  /** shell-push D5: unregisters from the UnifiedPush app and deletes the keys. */
  pushUnsubscribe?(): void
  /**
   * ios-push-relay D9: asks for notifications if needed, registers with Apple and mints the due
   * token; answers a JSON `ShellApplePushRegistration` or `{"error": ShellApplePushError}`. The visible app only.
   */
  applePushRegister?(): Promise<string> | string
  /** ios-push-relay D7: the phone's address again, a JSON `ShellApplePushToken` or an error, never the due token. */
  applePushRenew?(): Promise<string> | string
  /** ios-push-relay D9: a JSON `ShellApplePushState`. Asks the user nothing; works in a background run. */
  applePushState?(): Promise<string> | string
  /** ios-push-relay D7: deletes the due token. */
  applePushForget?(): void
  /** focus-live-activity D1: the whole Focus session as a JSON `ShellFocus`; the shell replaces what it shows. */
  publishFocus?(json: string): void
  /**
   * android-quick-add-notification D2: a JSON `ShellQuickAddRequest`; answers the state
   * after it, `on`, `off` or `denied` (turned on, but Android shows no notification).
   */
  quickAddNotification?(json: string): Promise<string> | string
  /**
   * fastest-capture D3: asks the system to add a `ShellPlace`, the quick settings tile
   * (`add-tile`) or the home screen widget (`add-widget`); answers a `ShellPlaced`.
   */
  addToPhone?(place: ShellPlace): Promise<string> | string
  /**
   * android-app-lock D1: `on` turns this phone's app lock on (the shell asks for a
   * fingerprint or the screen lock first), `off` turns it off, nothing reads it.
   * Answers the state after it, `on` or `off`.
   */
  appLock?(state?: 'on' | 'off'): Promise<string> | string
  /** apple-shortcuts D3: the lines added outside the web view that wait to become tasks, a JSON `ShellCaptures`. */
  readCaptures?(): Promise<string> | string
  /** apple-shortcuts D3: a JSON `ShellCaptureIds`, the captures that are tasks now; the shell forgets them. */
  ackCaptures?(json: string): void
  /** apple-shortcuts D1: sign-out; the shell forgets every capture. */
  forgetCaptures?(): void
}

/** The most captures a shell keeps, and the longest line of one (apple-shortcuts D1). */
const MAX_CAPTURES = 50
const MAX_CAPTURE_TEXT = 500

/** The captures that wait in a shell that lists `capture`; none elsewhere or when the answer cannot be read. */
export async function readCaptures(): Promise<ShellCapture[]> {
  const s = shell()
  if (!s || !has('capture') || !s.readCaptures) return []
  try {
    const list: unknown = JSON.parse(await s.readCaptures())
    if (!Array.isArray(list)) return []
    return list.filter((c): c is ShellCapture => !!c && typeof c.id === 'string' && typeof c.text === 'string' && c.text.length <= MAX_CAPTURE_TEXT && Number.isFinite(c.createdAt)).slice(0, MAX_CAPTURES)
  } catch {
    return []
  }
}

/** Tells the shell these captures are tasks now. */
export function ackCaptures(ids: string[]): void {
  if (ids.length && has('capture')) shell()?.ackCaptures?.(JSON.stringify(ids))
}

/** The app lock on this phone (`app-lock`); null outside a shell that lists it. */
export async function appLock(state?: 'on' | 'off'): Promise<'on' | 'off' | null> {
  const s = shell()
  if (!s || !has('app-lock') || !s.appLock) return null
  const out = await (state ? s.appLock(state) : s.appLock())
  return out === 'on' ? 'on' : 'off'
}

/** Calls `quickAddNotification` in a shell that lists it; null elsewhere. */
export async function quickAddNotification(req: ShellQuickAddRequest): Promise<ShellQuickAddState | null> {
  const s = shell()
  if (!s || !has('quick-add-notification') || !s.quickAddNotification) return null
  const out = await s.quickAddNotification(JSON.stringify(req))
  return out === 'on' || out === 'denied' ? out : 'off'
}

/** Asks the system to add the tile or the widget, in a shell that lists it; whether it was added. */
export async function addToPhone(place: ShellPlace): Promise<boolean> {
  const s = shell()
  if (!s || !has(place === 'tile' ? 'add-tile' : 'add-widget') || !s.addToPhone) return false
  return (await s.addToPhone(place)) === 'added'
}

/** What the shell is handed when no session runs (sign-out, lock, nothing stored). */
export const NO_FOCUS: ShellFocus = { v: 1, state: 'none' }

declare global {
  interface Window {
    opentodoShell?: OpenTodoShell
  }
}

/** The shell's bridge, or null in a browser (or a bridge of an unknown shape). */
export function shell(): OpenTodoShell | null {
  const s = platform.shell()
  if (!s || typeof s !== 'object' || typeof s.bridge !== 'number' || !Array.isArray(s.capabilities)) return null
  return s
}

/** Whether the shell is present and lists the capability. */
export function has(capability: ShellCapability): boolean {
  return !!shell()?.capabilities.includes(capability)
}

/** "0.9.1" < "0.10.0": numeric comparison of dotted versions, a suffix ignored. */
export function olderThan(version: string, min: string): boolean {
  const parse = (v: string) => v.replace(/^v/, '').split(/[.+-]/).slice(0, 3).map((n) => Number.parseInt(n, 10) || 0)
  const a = parse(version), b = parse(min)
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0)
  return false
}

/**
 * True when the page may use the microphone. A shell that asks the phone itself is
 * asked first, so the prompt is the system's and not a refusal the page then has to
 * explain. Without that capability (a browser, an older shell) the page asks as before.
 */
export async function allowMicrophone(): Promise<boolean> {
  const s = shell()
  if (!s || !has('microphone') || !s.requestMicrophone) return true
  return (await s.requestMicrophone()) === true
}

/** Whether Settings should say the shell is older than this server expects. */
export function shellOutdated(): boolean {
  const s = shell()
  return !!s && (s.bridge < BRIDGE_VERSION || olderThan(s.app, MIN_SHELL_APP))
}

/** Hands the next reminders to the shell; null when the shell cannot schedule. */
export async function scheduleReminders(list: ShellReminder[]): Promise<ShellPermission | null> {
  const s = shell()
  if (!s || !has('reminders') || !s.scheduleReminders) return null
  const out = await s.scheduleReminders(JSON.stringify(list))
  return out === 'denied' || out === 'exact-denied' ? out : 'granted'
}

/**
 * Hands the shell the reminders of recently completed tasks (ios-withdraw-reminders D1);
 * false when the shell does not list `withdraw-reminders`.
 */
export function withdrawReminders(list: ShellReminderWithdrawal[]): boolean {
  const s = shell()
  if (!s || !has('withdraw-reminders') || !s.withdrawReminders) return false
  s.withdrawReminders(JSON.stringify(list))
  return true
}

/** The payload that clears every region (sign-out, lock, the switch turned off). */
export const NO_GEOFENCES: ShellGeofencePayload = { version: 1, regions: [] }

/** Hands the armed location reminders to the shell; null when the shell has no `geofences`. */
export async function scheduleGeofences(payload: ShellGeofencePayload, fresh = false): Promise<ShellLocationPermission | null> {
  const s = shell()
  if (!s || !has('geofences') || !s.scheduleGeofences) return null
  // The publisher runs on every local change: an unchanged set is not handed over
  // again unless the caller needs a fresh answer (`fresh`, or asking).
  const key = JSON.stringify(payload.regions)
  if (!payload.ask && !fresh && sent.last?.key === key) return sent.last.answer
  const out = await s.scheduleGeofences(JSON.stringify(payload))
  const answer: ShellLocationPermission = out === 'foreground-only' || out === 'denied' || out === 'granted' ? out : 'unavailable'
  sent.last = { key, answer }
  return answer
}

/** The last regions handed to the shell and its answer (reset when the shell data is forgotten). */
const sent: { last: { key: string; answer: ShellLocationPermission } | null } = { last: null }


/** Shows a test notification through the shell; null when the shell cannot. */
export async function testNotification(): Promise<boolean | null> {
  const s = shell()
  if (!s || !has('reminders') || !s.testNotification) return null
  return (await s.testNotification()) !== false
}

/** Publishes the widgets' Today list; false when the shell has no widgets. */
/** WidgetStore's limit on one publication, in UTF-16 units as both sides measure it. */
const WIDGET_LIMIT = 512 * 1024

/**
 * The publication within WidgetStore's limit. The workspace lists give up rows first, so
 * the other widgets keep theirs; only if that is not enough does every list keep fewer
 * rows. Counts and links always stay.
 */
export function widgetJson(data: ShellWidgetData, limit = WIDGET_LIMIT): string {
  let json = JSON.stringify(data)
  const lists = data.workspaceLists
  if (!lists || json.length <= limit) return json
  for (const rows of [10, 5, 2, 1, 0]) {
    const cut = (slice: ShellWidgetSlice): ShellWidgetSlice => ({ count: slice.count, tasks: slice.tasks.slice(0, rows) })
    json = JSON.stringify({ ...data, workspaceLists: lists.map((w) => ({ ...w, today: cut(w.today), inbox: cut(w.inbox) })) })
    if (json.length <= limit) return json
  }
  for (const rows of [10, 5, 2, 1, 0]) {
    json = JSON.stringify(data, (key, value: unknown) => key === 'tasks' && Array.isArray(value) ? value.slice(0, rows) : value)
    if (json.length <= limit) return json
  }
  return json
}

export function publishWidget(data: ShellWidgetData): boolean {
  const s = shell()
  if (!s || !has('widgets') || !s.publishWidget) return false
  s.publishWidget(widgetJson(data))
  return true
}

/** Stores the raw account key behind the device's biometrics; false when unavailable or refused. */
export async function biometricStore(keyB64: string): Promise<boolean> {
  const s = shell()
  if (!s || !has('biometric') || !s.biometricStore) return false
  return (await s.biometricStore(keyB64)) === true
}

/** Reads the raw account key after the biometric prompt; null when cancelled, invalid or unavailable. */
export async function biometricRead(): Promise<string | null> {
  const s = shell()
  if (!s || !has('biometric') || !s.biometricRead) return null
  const key = await s.biometricRead()
  return typeof key === 'string' && key ? key : null
}

/** Deletes the stored key (lock, sign-out, passphrase change, encryption off). */
export function biometricForget(): void {
  const s = shell()
  if (s && has('biometric')) s.biometricForget?.()
}

/** Sign-out: the shell drops the schedule, the widget data, the icon badge, the key behind the biometrics, the quick-add notification and the captures. */
export function forgetShellData(): void {
  const s = shell()
  if (!s) return
  if (has('reminders')) void Promise.resolve(s.scheduleReminders?.('[]')).catch(() => undefined)
  if (has('geofences')) {
    sent.last = null
    void Promise.resolve(s.scheduleGeofences?.(JSON.stringify(NO_GEOFENCES))).catch(() => undefined)
  }
  // The icon badge goes with the account (ios-app-icon-badge D1).
  if (has('widgets')) s.clearWidgets?.()
  if (has('widgets')) s.publishWidget?.(JSON.stringify({ updatedAt: Date.now(), locked: true, count: 0, overdue: 0, tasks: [], ...(has('badge') ? { badge: { counts: {} } } : {}) }))
  if (has('biometric')) s.biometricForget?.()
  if (has('push')) s.pushUnsubscribe?.()
  // The phone tells its server to drop the registration too (ios-push-relay D7).
  if (has('apple-push')) s.applePushForget?.()
  if (has('focus')) publishFocus(NO_FOCUS, true)
  if (has('quick-add-notification')) void quickAddNotification({ on: false, reply: false }).catch(() => undefined)
  if (has('capture')) s.forgetCaptures?.()
}

let focusSent: string | null = null
resettable('shellFocus', () => { focusSent = null })

/**
 * Hands the Focus session to a shell that lists `focus`; an unchanged state is not
 * handed again unless `fresh` (the first publication of a page load). False in a
 * browser or a shell without it.
 */
export function publishFocus(state: ShellFocus, fresh = false): boolean {
  const s = shell()
  if (!s || !has('focus') || !s.publishFocus) return false
  const json = JSON.stringify(state)
  if (!fresh && json === focusSent) return true
  focusSent = json
  s.publishFocus(json)
  return true
}

/**
 * Whether the shell shows the app to a person (shell-reminders-on D2). A background
 * run lists no `links`: nothing it answers is a person's answer, and nothing it is
 * handed may ask one.
 */
export function shellVisible(): boolean {
  return has('links')
}

/** Opens the system's exact-alarm page in a shell that lists `alarm-settings`; false elsewhere. */
export function openAlarmSettings(): boolean {
  const s = shell()
  if (!s || !has('alarm-settings') || !s.openAlarmSettings) return false
  s.openAlarmSettings()
  return true
}

/**
 * Whether Android holds the app back in the background, in a shell that lists `battery-settings`
 * (android-reminders-on-time); false elsewhere and when the shell does not answer.
 */
export async function batteryRestricted(): Promise<boolean> {
  const s = shell()
  if (!s || !has('battery-settings') || !s.batteryRestricted) return false
  try {
    return (await s.batteryRestricted()) === true
  } catch {
    return false
  }
}

/** Opens the app's system page in a shell that lists `battery-settings`; false elsewhere. */
export function openBatterySettings(): boolean {
  const s = shell()
  if (!s || !has('battery-settings') || !s.openBatterySettings) return false
  s.openBatterySettings()
  return true
}

/** Lets a shell that lists `urgent-alarms` ask for what urgent reminders need; false elsewhere. */
export function allowUrgentAlarms(): boolean {
  const s = shell()
  if (!s || !has('urgent-alarms') || !s.allowUrgentAlarms) return false
  s.allowUrgentAlarms()
  return true
}

/** What a background run saved, handed over with `backgroundDone` (android-quick-add-notification D4). */
export interface ShellRunResult {
  added: string[]
  /** The run's notification action was not stored (it failed or did not finish): the shell runs it again (#2183). */
  failed?: true
}

/** Tells a background run's shell the web app is done, with what it saved when anything; false outside such a run. */
export function backgroundDone(result?: ShellRunResult): boolean {
  const s = shell()
  if (!s || !has('background') || !s.backgroundDone) return false
  if (result?.added.length || result?.failed) s.backgroundDone(JSON.stringify(result))
  else s.backgroundDone()
  return true
}

/** Opens a URL outside the web view when the shell can; false means the caller opens it itself. */
export function openExternal(url: string): boolean {
  const s = shell()
  if (!s || !has('links') || !s.openExternal) return false
  s.openExternal(url)
  return true
}

/**
 * Hands an Obsidian note link to the shell (obsidian-origin D4) when it lists
 * `obsidian-links`; the shell checks the link's shape again and opens nothing
 * else. False when the shell cannot: the caller then offers Copy link.
 */
export function openObsidian(url: string): boolean {
  const s = shell()
  if (!s || !has('obsidian-links') || !s.openExternal) return false
  s.openExternal(url)
  return true
}

/** The kinds of feedback a shell with `haptics` plays (shell-repairs D5, haptic-kinds D1). */
/** Plays `kind` through a shell that lists `haptics`. False in a browser or another shell. */
export function shellHaptic(kind: ShellHaptic): boolean {
  const s = shell()
  if (!s || !has('haptics') || !s.haptic) return false
  s.haptic(kind)
  return true
}

/**
 * Tells a shell that lists `pull-refresh` (one with its own pull to refresh, which
 * reloads the page) that this page handles the pull itself (pull-to-sync D4). The
 * shell forgets it when another page loads, so every load says it again. False in a
 * browser or a shell without one.
 */
export function takeOverPull(): boolean {
  const s = shell()
  if (!s || !has('pull-refresh') || !s.pullHandled) return false
  s.pullHandled()
  return true
}

/** android-back-opens-sidebar: what the Android shell dispatches, cancelable, when Back is pressed on its first screen. */
export const ROOT_BACK_EVENT = 'opentodo:root-back'
export const ROOT_LEFT_SWIPE_EVENT = 'opentodo:root-left-swipe'
export const CLOSE_PHONE_DRAWER_EVENT = 'opentodo:close-phone-drawer'

/**
 * In a shell that lists `root-back`, `handler` decides Back on the first screen: true takes
 * it (the event is cancelled and the app stays), false lets the app leave. A shell that is about to
 * leave says so (`leaving`): `leave` runs and nothing holds it. Elsewhere nothing listens and the
 * shell does what it did before. Returns the way to stop listening.
 */
export function onRootBack(handler: (leftSwipe: boolean) => boolean, dismissDrawer: () => boolean, leave: () => void): () => void {
  if (!has('root-back')) return () => {}
  const back = (e: Event) => {
    if ((e as CustomEvent<{ leaving?: boolean } | null>).detail?.leaving) leave()
    else if (handler(false)) e.preventDefault()
  }
  const leftSwipe = (e: Event) => { if (handler(true)) e.preventDefault() }
  window.addEventListener(ROOT_BACK_EVENT, back)
  const closeDrawer = (e: Event) => { if (dismissDrawer()) e.preventDefault() }
  window.addEventListener(ROOT_LEFT_SWIPE_EVENT, leftSwipe)
  window.addEventListener(CLOSE_PHONE_DRAWER_EVENT, closeDrawer)
  return () => {
    window.removeEventListener(ROOT_BACK_EVENT, back)
    window.removeEventListener(ROOT_LEFT_SWIPE_EVENT, leftSwipe)
    window.removeEventListener(CLOSE_PHONE_DRAWER_EVENT, closeDrawer)
  }
}

let paintAnnounced = false
resettable('shellPaint', () => { paintAnnounced = false })

/**
 * Tells a shell that lists `first-paint` (one that keeps its web view hidden over its
 * launch screen) that the page has drawn its first frame, so it shows the web view
 * without waiting for the page's load (shell-reveal-on-paint D1). Once per page load;
 * false in a browser, a shell without it, or after the first call.
 */
export function announcePainted(): boolean {
  const s = shell()
  if (paintAnnounced || !s || !has('first-paint') || !s.painted) return false
  paintAnnounced = true
  s.painted()
  return true
}

/** Whether light icons read better than dark ones on a `#rrggbb` colour (WCAG contrast of white and black on it). */
export function needsLightIcons(hex: string): boolean {
  const lin = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const L = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5)
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.05
}

/** The payload for a bar colour. */
export function systemBarsPayload(color: string): ShellSystemBars {
  return { color, dark: needsLightIcons(color) }
}

/**
 * Hands the bar colour to the shell when it lists `system-bars` (theme-engine D8);
 * false when the shell cannot colour its bars. The caller sends a colour only when it
 * changed (lib/appearance.ts).
 */
export function setSystemBars(color: string): boolean {
  const s = shell()
  if (!s || !has('system-bars') || !s.setSystemBars || !/^#[0-9a-f]{6}$/.test(color)) return false
  s.setSystemBars(JSON.stringify(systemBarsPayload(color)))
  return true
}

/** True for an absolute http(s) URL of another origin than the page's. */
function external(href: string, page: Location): boolean {
  try {
    const u = new URL(href, page.href)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== page.origin
  } catch {
    return false
  }
}

/**
 * In a shell with `links`, opens links to other origins and `target=_blank` links in
 * the system browser instead of the web view, so a provider page or a map never
 * carries the bridge; `window.open` of such a URL does the same. Does nothing in a
 * browser. Returns the uninstall function.
 */
export function installShellLinks(doc: Document): () => void {
  const win = doc.defaultView
  if (!win || !has('links')) return () => {}
  const page = win.location
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!a) return
    const href = a.getAttribute('href') ?? ''
    if (a.target !== '_blank' && !external(href, page)) return
    if (openExternal(new URL(href, page.href).href)) e.preventDefault()
  }
  doc.addEventListener('click', onClick)
  const original = win.open
  win.open = ((url?: string | URL, target?: string, features?: string) => {
    const href = url == null ? '' : String(url)
    if (href && (target === '_blank' || external(href, page)) && openExternal(new URL(href, page.href).href)) return null
    return original.call(win, url, target, features)
  }) as typeof win.open
  return () => { doc.removeEventListener('click', onClick); win.open = original }
}
