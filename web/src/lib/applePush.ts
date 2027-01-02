// Reminders on time in the iPhone app through the push relay (OpenSpec change
// ios-push-relay, design D7 to D9). The shell hands over Apple's address of this
// phone and, once, a due token; the user's server registers both. After every
// hand-over of the schedule the server learns how far it reaches, so it wakes the
// phone only for what the phone cannot know. Off until turned on, per device, never
// synced. Loaded only in a shell that lists `apple-push`.
import { api, ApiError } from './api'
import { db, getMeta, setMeta } from './db'
import { isLocked } from './e2ee'
import { resettable } from './moduleState'
import { getDeviceId } from './ops'
import type { PushNotify } from './types'
import { has, shell, shellVisible, type ShellApplePushError, type ShellApplePushRegistration, type ShellApplePushState, type ShellApplePushToken } from './shell'
import { shellNotificationsEnabled } from './shellPublish'
import { includeTitles } from './shellTitles'

/** The device's "Deliver on time through the relay" switch. */
export const META_APPLE_PUSH_ON = 'shell:applePushOn'
/** What the server holds for this device. */
export const META_APPLE_PUSH = 'shell:applePush'

/** The schedule the shell holds: it reflects the op log up to `cursor`, through `until` (Unix ms). */
export interface HandedSchedule { cursor: number; until: number }

interface Remembered {
  id: string
  includeContent: boolean
  /** The kinds the server holds for this iPhone (iphone-notices); absent from a server before them. */
  notify?: PushNotify
  /** Apple gave a new address that the server does not have yet. */
  stale?: true
}

/** A report whose cursor did not move is repeated only after this long, to carry `until` on. */
export const REPORT_AGAIN_MS = 60 * 60 * 1000

const ERRORS: readonly ShellApplePushError[] = ['denied', 'unavailable', 'failed']

/** Why delivery could not be turned on. */
export type ApplePushReason = ShellApplePushError | 'offline' | 'relay-off' | 'relay-unreachable' | 'busy'

function parse(json: unknown): Record<string, unknown> | null {
  if (typeof json !== 'string') return null
  try {
    const v: unknown = JSON.parse(json)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Reads the answer of `applePushRenew`; anything unknown is `failed`. */
export function parseAppleToken(json: unknown): ShellApplePushToken | { error: ShellApplePushError } {
  const v = parse(json)
  const error = ERRORS.find((e) => e === v?.error)
  if (error) return { error }
  if (!v || typeof v.token !== 'string' || !v.token || (v.environment !== 'production' && v.environment !== 'development')) return { error: 'failed' }
  return { token: v.token, environment: v.environment }
}

/** Reads the answer of `applePushRegister`: the token and environment with the due token. */
export function parseAppleRegistration(json: unknown): ShellApplePushRegistration | { error: ShellApplePushError } {
  const base = parseAppleToken(json)
  if ('error' in base) return base
  const dueToken = parse(json)?.dueToken
  return typeof dueToken === 'string' && dueToken ? { ...base, dueToken } : { error: 'failed' }
}

/** Reads the answer of `applePushState`; null for one that says nothing (nothing is changed on it). */
export function parseAppleState(json: unknown): ShellApplePushState | null {
  const v = parse(json)
  if (!v) return null
  const { available, authorized, registered, tokenChanged } = v
  if (typeof available !== 'boolean' || typeof authorized !== 'boolean' || typeof registered !== 'boolean' || typeof tokenChanged !== 'boolean') return null
  return { available, authorized, registered, tokenChanged }
}

async function ask(method: 'applePushRegister' | 'applePushRenew' | 'applePushState'): Promise<unknown> {
  const s = shell()
  if (!s || !has('apple-push')) return null
  try {
    return await s[method]?.()
  } catch {
    return null
  }
}

function forgetToken(): void {
  if (has('apple-push')) shell()?.applePushForget?.()
}

const isOn = () => getMeta<boolean>(META_APPLE_PUSH_ON, false)
const remembered = () => getMeta<Remembered | null>(META_APPLE_PUSH, null)
const status = (err: unknown) => (err instanceof ApiError ? err.status : 0)

function reasonOf(err: unknown): ApplePushReason {
  switch (status(err)) {
    case 0: return 'offline'
    case 403: return 'relay-off'
    case 429: return 'busy'
    case 502: return 'relay-unreachable'
    default: return 'failed'
  }
}

/** Posts the registration and remembers its row. Without a due token it renews the row the server has. */
async function post(token: ShellApplePushToken & { dueToken?: string }): Promise<void> {
  // "Include task titles" alone: an encrypted account's own switch stays on the phone (encrypted-reminder-titles D3).
  const includeContent = await includeTitles()
  const { registration } = await api.applePushRegister({ deviceId: await getDeviceId(), ...token, includeContent })
  await setMeta(META_APPLE_PUSH, { id: registration.id, includeContent, ...(registration.notify ? { notify: registration.notify } : {}) } satisfies Remembered)
}

/** A new due token and registration. Only the app a person sees asks the phone for one. */
async function register(): Promise<ApplePushReason | null> {
  const got = parseAppleRegistration(await ask('applePushRegister'))
  if ('error' in got) return got.error
  try {
    await post(got)
    return null
  } catch (err) {
    forgetToken()
    return reasonOf(err)
  }
}

/** The wait after a first failure; each one in a row doubles it, up to an hour. */
export const RETRY_MS = 5 * 60 * 1000
const RETRY_MAX_MS = 60 * 60 * 1000

/**
 * Registering by itself, after a failure only once its wait is over: every change of
 * `meta` publishes the schedule again, so an unreachable relay would be asked without end.
 */
async function attempt(now: number, run: () => Promise<boolean>): Promise<boolean> {
  if (now < state.retryAt) return false
  const ok = await run()
  state.failures = ok ? 0 : state.failures + 1
  state.retryAt = ok ? 0 : now + Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** (state.failures - 1))
  return ok
}

/** The server's row again with the phone's address of today; a row that is gone is registered anew. */
async function renew(old: Remembered): Promise<boolean> {
  if (!old.stale) await setMeta(META_APPLE_PUSH, { ...old, stale: true } satisfies Remembered)
  const got = parseAppleToken(await ask('applePushRenew'))
  if ('error' in got) return false
  try {
    await post(got)
    return true
  } catch (err) {
    return status(err) === 404 ? again() : false
  }
}

async function again(): Promise<boolean> {
  if (await remembered()) await db.meta.delete(META_APPLE_PUSH)
  return shellVisible() && (await register()) === null
}

/** A background run only notes that the row is gone: the app a person sees registers, without a wait. */
const anew = (now: number) => (shellVisible() ? attempt(now, again) : again())

/** The last schedule handed over and the last one the server has. */
interface State {
  handed: HandedSchedule | null
  told: (HandedSchedule & { id: string; at: number }) | null
  queue: Promise<void>
  failures: number
  retryAt: number
  /** Whether a due token nobody knows of was looked for since the page loaded. */
  swept: boolean
}
const fresh = (): State => ({ handed: null, told: null, queue: Promise.resolve(), failures: 0, retryAt: 0, swept: false })
const state = fresh()
resettable('applePush', () => { Object.assign(state, fresh()) })

/** One at a time: a hand-over during a run waits for it, and then reports the latest schedule. */
function queued(run: () => Promise<void>): Promise<void> {
  state.queue = state.queue.then(run).catch(() => undefined)
  return state.queue
}

async function report(now: number): Promise<void> {
  const row = await remembered()
  const s = state.handed
  if (!row || !s) return
  const told = state.told
  if (told?.id === row.id && told.cursor === s.cursor && s.until >= told.until && now - told.at < REPORT_AGAIN_MS) return
  try {
    const { renew: due } = await api.applePushSchedule(row.id, s)
    state.told = { ...s, id: row.id, at: now }
    if (due) await attempt(now, () => renew(row))
  } catch (err) {
    // The server no longer has the row (Apple's "gone", a revoked session): register anew and say it again.
    if (status(err) === 404 && await anew(now)) {
      const next = await remembered()
      if (next) await api.applePushSchedule(next.id, s).then(() => { state.told = { ...s, id: next.id, at: now } })
    }
  }
}

/** Removes the row and the due token. The switch stays as it is. */
async function remove(): Promise<void> {
  const row = await remembered()
  if (row) await db.meta.delete(META_APPLE_PUSH)
  forgetToken()
  if (row) await api.applePushRemove(row.id).catch(() => undefined)
}

/** A due token without a registration here: a reinstall kept it, or the app ended halfway. */
async function sweep(): Promise<void> {
  // Only the app a person sees: a background run could meet a registration being made there.
  if (state.swept || !shellVisible()) return
  state.swept = true
  if (parseAppleState(await ask('applePushState'))?.registered) forgetToken()
}

/**
 * Keeps the server's registration equal to the phone, with every hand-over of the
 * schedule and in a background run. A locked account keeps the switch but no
 * registration, and gets one again once it is unlocked. Offline nothing is lost:
 * the next hand-over says it again. Does nothing while the switch is off.
 */
export function syncApplePush(schedule?: HandedSchedule, now = Date.now()): Promise<void> {
  if (!has('apple-push')) return Promise.resolve()
  if (schedule) state.handed = schedule
  return queued(async () => {
    if (!(await isOn())) return sweep()
    if (!(await shellNotificationsEnabled())) return off()
    if (await isLocked()) return (await remembered()) ? remove() : sweep()
    const phone = parseAppleState(await ask('applePushState'))
    if (!phone?.available || !phone.authorized) return
    const row = await remembered()
    if (!row || !phone.registered) {
      if (!(await anew(now))) return
    } else if (row.stale || phone.tokenChanged || row.includeContent !== await includeTitles()) {
      await attempt(now, () => renew(row))
    }
    await report(now)
  })
}

async function off(): Promise<void> {
  await setMeta(META_APPLE_PUSH_ON, false)
  await remove()
}

/** Turns delivery on; a failure leaves it off and nothing registered, with the reason. */
export async function enableApplePush(): Promise<{ ok: true } | { ok: false; reason: ApplePushReason }> {
  let reason: ApplePushReason | null = 'failed'
  await queued(async () => {
    reason = await register()
    if (reason) return
    state.failures = state.retryAt = 0
    await setMeta(META_APPLE_PUSH_ON, true)
    await report(Date.now())
  })
  return reason ? { ok: false, reason } : { ok: true }
}

/** Turns delivery off: the server's row and the due token (also at sign-out). */
export function disableApplePush(): Promise<void> {
  return queued(off)
}

/** What Settings → Notifications shows; `notify` while delivery is on and the server keeps kinds. */
export interface ApplePushView { offered: boolean; enabled: boolean; notify?: PushNotify }

/** The row's state: offered while the owner's switch is on. Never throws; an unreachable server keeps a row that is on. */
export async function applePushView(): Promise<ApplePushView> {
  if (!has('apple-push')) return { offered: false, enabled: false }
  const enabled = await isOn()
  const offered = await api.appleRelaySwitch.get().then((s) => s.enabled, (err: unknown) => enabled && status(err) === 0)
  const notify = enabled ? (await remembered())?.notify : undefined
  return notify ? { offered, enabled, notify } : { offered, enabled }
}

/** Sets the kinds of notice this iPhone gets with the app closed (iphone-notices); reminders stay on. */
export async function setApplePushNotify(notify: PushNotify): Promise<void> {
  const old = await remembered()
  if (!old) return
  const { registration } = await api.applePushNotify(old.id, notify)
  await setMeta(META_APPLE_PUSH, { ...old, notify: registration.notify } satisfies Remembered)
}
