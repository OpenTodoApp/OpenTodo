// Calendars from this device (OpenSpec change device-calendars): the shell reads the
// calendars the system lets the app read, and this module decides everything else. It
// names this device by its calendar store, keeps only the calendars the person chose,
// drops titles and places of a busy-only calendar, and uploads a calendar only when
// its content changed (D3, D4, D6, D7). The server copy is replaced as a whole, so
// nothing is queued: a failed upload is retried by the next trigger.
import { api } from './api'
import { getMeta, setMeta } from './db'
import { addDaysISO, todayISO } from './dateParts'
import { sha256 } from './ids'
import { resettable } from './moduleState'
import { has, shell } from './shell'
import type { CalendarSubscription, DeviceOccurrenceUpload } from './types'
import type { ShellDeviceCalendars, ShellDeviceCalendarsRequest, ShellDeviceOccurrence } from '../generated/bridge'

/** The window a device uploads: 30 days back, 90 ahead (D2). */
export const BACK_DAYS = 30
export const AHEAD_DAYS = 90
/** The server keeps at most this many occurrences per calendar. */
export const MAX_UPLOAD = 5000
/** The last calendar store this device read (device meta): without access the shell cannot name it. */
const STORE_META = 'deviceCalendarStore'

/** A foreground or start trigger reads again only after this long (D6). */
export const MIN_INTERVAL_MS = 5 * 60 * 1000

/** Whether this app can read the device's calendars. */
export function deviceCalendarsAvailable(): boolean {
  return has('device-calendars') && typeof shell()?.readDeviceCalendars === 'function'
}

const NOT_READ: ShellDeviceCalendars = { access: 'notDetermined', storeId: '', calendars: [], occurrences: [] }

/** Asks the shell for the device's calendars and the occurrences of `calendarIds` in the window. */
export async function readDeviceCalendars(req: ShellDeviceCalendarsRequest): Promise<ShellDeviceCalendars> {
  const s = shell()
  if (!s?.readDeviceCalendars || !has('device-calendars')) return NOT_READ
  try {
    const out = JSON.parse(String(await s.readDeviceCalendars(JSON.stringify(req)))) as Partial<ShellDeviceCalendars>
    return {
      access: out.access ?? 'denied',
      storeId: typeof out.storeId === 'string' ? out.storeId : '',
      calendars: Array.isArray(out.calendars) ? out.calendars : [],
      occurrences: Array.isArray(out.occurrences) ? out.occurrences : [],
    }
  } catch {
    return NOT_READ
  }
}

/** The days a device uploads, from today on this device. */
export function uploadWindow(now = new Date()): { from: string; to: string } {
  const today = todayISO(now)
  return { from: addDaysISO(today, -BACK_DAYS), to: addDaysISO(today, AHEAD_DAYS) }
}

/** The occurrences of one calendar as the upload carries them: details dropped when busy only, earliest first. */
export function uploadOccurrences(all: readonly ShellDeviceOccurrence[], calendarId: string, busyOnly: boolean): { occurrences: DeviceOccurrenceUpload[]; truncated: boolean } {
  const key = (o: DeviceOccurrenceUpload) => `${o.start.date}T${o.start.time ?? ''}\u0000${o.uid}\u0000${o.instance}`
  const list = all.filter((o) => o.calendarId === calendarId).map((o): DeviceOccurrenceUpload => ({
    uid: o.uid, instance: o.instance,
    ...(!busyOnly && o.title ? { summary: o.title } : {}),
    ...(!busyOnly && o.location ? { location: o.location } : {}),
    start: o.start, end: o.end,
    ...(o.allDay ? { allDay: true } : {}),
    ...(o.free ? { free: true } : {}),
  }))
  // One occurrence per identity: the server refuses a repeat.
  const seen = new Set<string>()
  const unique = list.filter((o) => { const k = `${o.uid}\u0000${o.instance}`; return seen.has(k) ? false : (seen.add(k), true) })
  unique.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
  return { occurrences: unique.slice(0, MAX_UPLOAD), truncated: unique.length > MAX_UPLOAD }
}

/** The content hash of an upload (D3): the same occurrences in any order give the same hash. */
export function uploadHash(occurrences: readonly DeviceOccurrenceUpload[], busyOnly: boolean, truncated: boolean): string {
  const canonical = JSON.stringify([busyOnly, truncated, occurrences.map((o) => [o.uid, o.instance, o.summary ?? '', o.location ?? '',
    o.start.date, o.start.time ?? '', o.start.tz ?? '', o.end.date, o.end.time ?? '', o.end.tz ?? '', !!o.allDay, !!o.free])])
  return [...sha256(new TextEncoder().encode(canonical))].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** This device's device subscriptions, by the store id the shell reports. */
export function ownSubscriptions(subs: readonly CalendarSubscription[], storeId: string): CalendarSubscription[] {
  return storeId ? subs.filter((s) => s.source === 'device' && s.deviceId === storeId) : []
}

/** What the stop reason of a subscription should be after a read (D7); undefined when it is right already. */
export function stopFor(sub: CalendarSubscription, read: ShellDeviceCalendars): string | undefined {
  const want = read.access !== 'full' ? 'device_access' : read.calendars.some((c) => c.id === sub.deviceCalendarId) ? '' : 'device_calendar_gone'
  return (sub.stoppedReason ?? '') === want ? undefined : want
}

export interface SyncResult {
  uploaded: number
  stopped: number
}

let running: Promise<SyncResult> | null = null
let lastRun = 0
resettable('deviceCalendars', () => { running = null; lastRun = 0 })

/**
 * Reads this device's chosen calendars and uploads the changed ones (D6). `force` skips the
 * five-minute pause of the start and foreground triggers. Never asks for access, never throws.
 */
export function syncDeviceCalendars(opts: { force?: boolean; now?: () => number } = {}): Promise<SyncResult> {
  const now = opts.now ?? Date.now
  const none: SyncResult = { uploaded: 0, stopped: 0 }
  if (!deviceCalendarsAvailable()) return Promise.resolve(none)
  if (running) return running
  if (!opts.force && now() - lastRun < MIN_INTERVAL_MS) return Promise.resolve(none)
  lastRun = now()
  running = run().catch(() => none).finally(() => { running = null })
  return running
}

async function run(): Promise<SyncResult> {
  const result: SyncResult = { uploaded: 0, stopped: 0 }
  // Off, signed out or offline: the subscriptions cannot be read, and nothing is uploaded.
  const { subscriptions } = await api.calendarSubscriptions()
  const win = uploadWindow()
  // The first read names this device; the second reads only its enabled calendars.
  const probe = await readDeviceCalendars({ requestAccess: false, from: win.from, to: win.from, calendarIds: [] })
  if (probe.storeId) await setMeta(STORE_META, probe.storeId)
  else probe.storeId = await getMeta<string>(STORE_META, '')
  const mine = ownSubscriptions(subscriptions, probe.storeId)
  if (mine.length === 0 && probe.access === 'full') return result
  const enabled = mine.filter((s) => s.enabled)
  const read = probe.access === 'full' && enabled.length
    ? await readDeviceCalendars({ requestAccess: false, ...win, calendarIds: enabled.map((s) => s.deviceCalendarId ?? '') })
    : probe
  for (const sub of (read.access === 'full' ? enabled : mine)) {
    const stop = stopFor(sub, read)
    if (stop !== undefined) {
      await api.updateCalendarSubscription(sub.id, { stoppedReason: stop }).catch(() => undefined)
      if (stop) result.stopped++
    }
    if (read.access !== 'full' || stop) continue
    const busyOnly = sub.busyOnly === true
    const { occurrences, truncated } = uploadOccurrences(read.occurrences, sub.deviceCalendarId ?? '', busyOnly)
    const hash = uploadHash(occurrences, busyOnly, truncated)
    if (hash === sub.uploadHash) continue
    await api.uploadCalendarOccurrences(sub.id, { deviceId: read.storeId, ...win, hash, truncated, occurrences })
    result.uploaded++
  }
  return result
}

/**
 * The signed-in app's triggers (D6): now, on coming back to the app (at most every five
 * minutes), and at once when the shell says the device's calendars changed. Returns the stop.
 */
export function watchDeviceCalendars(onChanged: (fn: () => void) => () => void): () => void {
  if (!deviceCalendarsAvailable()) return () => {}
  void syncDeviceCalendars()
  const onVisible = () => { if (document.visibilityState === 'visible') void syncDeviceCalendars() }
  document.addEventListener('visibilitychange', onVisible)
  const off = onChanged(() => void syncDeviceCalendars({ force: true }))
  return () => { document.removeEventListener('visibilitychange', onVisible); off() }
}

/** One calendar of the "Add calendars from this device" dialog, as the person ticks it. */
export interface DeviceCalendarChoice {
  id: string
  title: string
  color: string
  account: string
  chosen: boolean
  busyOnly: boolean
  /** The subscription this device already has for it. */
  subscription?: CalendarSubscription
}

/** The dialog's rows (D9): the device's calendars, ticked where this device uploads them, grouped by account. */
export function deviceChoices(read: ShellDeviceCalendars, subs: readonly CalendarSubscription[], busyByDefault: boolean): DeviceCalendarChoice[] {
  const mine = new Map(ownSubscriptions(subs, read.storeId).map((s) => [s.deviceCalendarId, s]))
  return read.calendars
    .map((c) => {
      const sub = mine.get(c.id)
      return { id: c.id, title: c.title, color: c.color, account: c.account, chosen: !!sub?.enabled, busyOnly: sub ? sub.busyOnly === true : busyByDefault, subscription: sub }
    })
    .sort((a, b) => a.account.localeCompare(b.account) || a.title.localeCompare(b.title))
}

/**
 * Saves the dialog (D9): creates the newly ticked calendars, enables, disables or switches
 * busy only on the others, then uploads at once. Stops at the first refusal (the limit)
 * and reports how far it got.
 */
export async function saveChoices(choices: readonly DeviceCalendarChoice[], storeId: string, deviceName: string): Promise<{ saved: CalendarSubscription[]; error?: unknown }> {
  const saved: CalendarSubscription[] = []
  try {
    for (const c of choices) {
      const sub = c.subscription
      if (!sub) {
        if (!c.chosen) continue
        const res = await api.createCalendarSubscription({ device: { id: storeId, name: deviceName, calendarId: c.id }, name: c.title || undefined, color: c.color, busyOnly: c.busyOnly })
        saved.push(res.subscription)
        continue
      }
      const patch: { enabled?: boolean; busyOnly?: boolean } = {}
      if (sub.enabled !== c.chosen) patch.enabled = c.chosen
      if ((sub.busyOnly === true) !== c.busyOnly) patch.busyOnly = c.busyOnly
      if (Object.keys(patch).length) saved.push((await api.updateCalendarSubscription(sub.id, patch)).subscription)
    }
  } catch (error) {
    return { saved, error }
  }
  await syncDeviceCalendars({ force: true })
  return { saved }
}
