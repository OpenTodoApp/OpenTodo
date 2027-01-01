// Background sync loop: push the outbox, pull what other devices wrote, repeat
// until both sides are quiet. Runs on mutation, reconnect, tab focus, a timer and
// on live wake-ups from the server's event stream (which carries no data; it only
// tells us to run the exchange now).
import { forgetActivity, markLongPull, withDeferredActivity } from './activity'
import { api, ApiError } from './api'
import { writesOwnRow } from './authored'
import { isTransientNetworkError, RequestTimeoutError } from './http'
import { bumpLocalEpoch, db, entityTables, getMeta, localEpoch, setMeta, tableOf, type OutboxOp } from './db'
import { ensureFeedBaselines } from './feed'
import { CLOCK_OFFSET_META, hlcObserveServerTime, hlcOffset } from './hlc'
import { restampSkewed, splitClockSkew } from './clockSkew'
import { applyOps, getDeviceId, onLocalMutation, readField, reconcileHeldNotes, type HeldNotes } from './ops'
import { fillInheritedReminders, followDeviceZone, followSharedDueChanges } from './reminders'
import { refreshNotifications } from './notifications'
import { dropUnconfirmed, forgetRejected, storeMemberships, type RejectedNotice } from './sharing'
import { storeWorkspacesFromSync } from './workspaces'
import { flushPendingPurges, onPurgePull, removeLocally, RETENTION_KEY } from './trash'
import { onUploadRequest, refreshLimits, resumeFileMigration, runUploader } from './attachments'
import { refreshMapsAvailable } from './locations'
import { refreshAgentExclusions } from './agentAccess'
import { sweepInbox } from './shareInbox'
import { refreshEvents } from './calendarFeeds'
import { ENTITIES, type Clock, type Op, type RowEncryption, type SyncResponse, type SyncState } from './types'
import { isEnabled, loadEncryptionState, refreshFromServer, syncBlocked } from './e2ee'
import { HELD_RETRY_MS, heldCount, holdOps, limitMessage, UNKNOWN_FIELD_REASON, requeueHeld, splitRejected } from './limits'
import { catchUpEncryption, decryptIncoming, holdSealedIncoming, LockedError, markSent, normalizeOnSight, openNewContent, prepareOutgoing, reconcileMode, runMigration } from './e2eeSync'
import { t } from './i18n'
import { uuid } from './ids'
import { onTestTeardown } from './testTeardown'
import { resettable } from './moduleState'
import { platform, type Channel } from './platform'
import { messageOf } from './errorText'
import { createStore } from './store'
import { holdLiveSnapshots } from './liveSnapshot'
import { markFirstSyncIdle, perfMarkAfterPaint, REMOTE_APPLIED } from './perfMarks'
import { planBatches } from './outboxBatches'
import { quiet, registerStream } from './quietStreams'

/** Poll interval while the live channel is disconnected (the historical default). */
const INTERVAL_MS = 30_000
/** Poll interval while the live channel is connected: a safety net, not the delivery path. */
const LIVE_INTERVAL_MS = 300_000
const RECONNECT_BASE_MS = 1_000
const RECONNECT_CAP_MS = 30_000
/** No `open` within this window counts as a failed attempt (e.g. a buffering proxy). */
const OPEN_TIMEOUT_MS = 10_000
const EVENTS_PATH = '/api/v1/sync/events'
/** Meta key: this device is making its first copy of the account (notes-compaction-at-scale D3). */
export const FIRST_COPY_META = 'firstCopy'

/**
 * The kinds this device was sent and did not know, each with the cursor to pull again
 * from once it does (OpenSpec change new-kinds-after-update): `{ person: 1200 }`.
 */
export const UNKNOWN_KINDS_META = 'unknownKinds'
type UnknownKinds = Record<string, number>

/**
 * After an update that taught this device new kinds, moves the cursor back to before the
 * first operation it skipped. A device from before this record was kept cannot say what
 * it skipped, so it pulls everything once; operations it has change nothing.
 */
async function rewindForNewKinds(): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const skipped = await getMeta<UnknownKinds | null>(UNKNOWN_KINDS_META, null)
    const known = Object.keys(skipped ?? {}).filter((k) => (ENTITIES as readonly string[]).includes(k))
    if (skipped && known.length === 0) return
    const from = skipped ? Math.min(...known.map((k) => skipped[k]!)) : 0
    if (from < await getMeta<number>('cursor', 0)) await setMeta('cursor', from)
    await setMeta(UNKNOWN_KINDS_META, Object.fromEntries(Object.entries(skipped ?? {}).filter(([k]) => !known.includes(k))))
  })
}

/** Records the kinds of a page this device skips, before the cursor moves past them. */
async function noteUnknownKinds(ops: readonly Op[], before: number): Promise<void> {
  const kinds = new Set(ops.map((o) => o.entity as string).filter((k) => !(ENTITIES as readonly string[]).includes(k)))
  if (kinds.size === 0) return
  const skipped = await getMeta<UnknownKinds>(UNKNOWN_KINDS_META, {})
  await setMeta(UNKNOWN_KINDS_META, { ...Object.fromEntries([...kinds].map((k) => [k, before])), ...skipped })
}

interface Snapshot {
  state: SyncState
  pending: number
  lastSyncedAt: number | null
  error: string | null
  /** True while the live update stream is connected; polling is the fallback otherwise. */
  live: boolean
  /** Changes the server refused since the user last dismissed the notice (project-sharing). */
  rejected: RejectedNotice | null
}

const IDLE: Snapshot = { state: 'idle', pending: 0, lastSyncedAt: null, error: null, live: false, rejected: null }
const status = createStore<Snapshot>('syncStatus', IDLE)
let running = false
let again = false
/** Progress of the active exchange, so leader pings reflect sync-loop health. */
let activeExchangeProgress: { at: number } | null = null
let debounce: ReturnType<typeof setTimeout> | null = null
let timer: ReturnType<typeof setInterval> | null = null
let started = false
let awaitingAccount = false
/** True until notifications were fetched once in this session (task-assignment). */
let needNotifications = true
/** When ops held back by a server limit were last offered again (multi-tenant-host). */
let lastHeldRetry = 0
/** The last server limit that held ops back in this session. */
let heldReason: string | null = null

/** The exchange running now (syncNow), so a sign-out can wait for it to stop. */
let current: Promise<void> | null = null
/** Aborts the in-flight request of this session's exchange when sync stops (sign-out). */
let controller: AbortController | null = null
/** Failed exchanges in a row without an answer (offline, timeout): the retry backs off. */
let failures = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
/** Removes the listeners startSync added (platform visibility and network). */
let removeListeners: (() => void) | null = null

/**
 * The account this session is signed in as, set by App whenever the status is
 * read. The reseed after a restore refuses to run while the local data's stored
 * account does not match it, so a stale marker during an account switch never
 * re-uploads the previous account's data (client-data-safety). Null when signed
 * out or not yet known; the reseed then runs on the stored marker alone, as
 * before, which keeps the direct unit tests of reseedAfterRestore unchanged.
 */
let syncAccount: string | null = null

/** Remember which account this session is signed in as (App, on every status read). */
export function setSyncAccount(id: string | null): void {
  syncAccount = id
}

/** A reseed was asked to run under a different account than owns the local data. */
export class AccountMismatchError extends Error {}

/** The session's local data went away while an exchange waited (client-sync-robustness). */
class SessionEnded extends Error {}
/** The exchange made no progress for EXCHANGE_STALL.ms and was given up (sync-exchange-watchdog). */
class ExchangeStalled extends Error {}

// Live channel state.
let source: EventSource | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let openTimer: ReturnType<typeof setTimeout> | null = null
let attempts = 0

function publish(patch: Partial<Snapshot>) {
  status.update((cur) => ({ ...cur, ...patch }))
  // The tabs that do not sync show the leader's status (one tab syncs).
  if (leader && channel) post({ type: 'status', snapshot: status.get() })
}

export const useSyncStatus = status.use

/** The current sync status outside React (tests, one-off reads). */
export const syncSnapshot = status.get

/** Listens to the sync status outside the hook (the first copy's skeleton). */
export const onSyncStatus = status.subscribe

/** Whether this session started sync (startSync, until stopSync). */
export function syncStarted(): boolean {
  return started
}

/** Hide the "changes were not accepted" notice. @internal */
export function dismissRejected(): void {
  publish({ rejected: null })
}

function addRejected(n: RejectedNotice): void {
  const prev = status.get().rejected
  const merge = (a: string[], b: string[]) => [...new Set([...a, ...b])]
  publish({
    rejected: prev
      ? {
        count: prev.count + n.count, projects: merge(prev.projects, n.projects), tasks: merge(prev.tasks, n.tasks),
        assignments: (prev.assignments ?? 0) + (n.assignments ?? 0),
      }
      : n,
  })
}

// ---- note push cadence (notes-save-cadence D2) ----

/** A note saved while typing is pushed after this long without a further save. */
export const NOTE_QUIET_MS = 3_000
/** ...and at least this often while the person keeps typing. */
export const NOTE_MAX_WAIT_MS = 60_000
let noteQuiet: ReturnType<typeof setTimeout> | null = null
let noteMaxWait: ReturnType<typeof setTimeout> | null = null

function clearNotePush(): void {
  if (noteQuiet) clearTimeout(noteQuiet)
  if (noteMaxWait) clearTimeout(noteMaxWait)
  noteQuiet = null
  noteMaxWait = null
}

function fireNotePush(): void {
  clearNotePush()
  requestSync(0)
}

/** A deferred save: restart the quiet timer; start the max-wait timer if none runs. */
function deferNotePush(): void {
  if (noteQuiet) clearTimeout(noteQuiet)
  noteQuiet = setTimeout(fireNotePush, NOTE_QUIET_MS)
  noteMaxWait ??= setTimeout(fireNotePush, NOTE_MAX_WAIT_MS)
}

/**
 * Push a note document waiting for its pause at once (the editor was left: blur,
 * close, hide, unload). Nothing to do when no deferred push is pending.
 */
export function pushPendingNotes(): void {
  if (noteQuiet || noteMaxWait) fireNotePush()
}

/**
 * The app can show a local copy before it knows which account the server will
 * use. Hold manual pulls as well as scheduled requests. Once allowed, startSync
 * already exchanges the entire outbox. A standalone client can still sync once.
 */
export function holdSyncForAccount(): () => void {
  awaitingAccount = true
  return () => { awaitingAccount = false }
}

export function requestSync(delay = 250): void {
  if (awaitingAccount) return
  // Another tab runs the sync loop: ask it (one tab syncs).
  if (started && !leader && channel) {
    post({ type: 'sync' })
    return
  }
  if (debounce) clearTimeout(debounce)
  debounce = setTimeout(() => void syncNow(), delay)
}

export function syncNow(): Promise<void> {
  if (awaitingAccount) return Promise.resolve()
  if (started && !leader && channel) return syncViaLeader()
  if (running) {
    again = true
    return current ?? Promise.resolve()
  }
  running = true
  current = (async () => {
    try {
      do {
        again = false
        await runOnce()
      } while (again)
    } finally {
      running = false
      current = null
    }
  })()
  return current
}

/** What the browser says; it can be wrong, so it never decides whether to try. */
function isOffline(): boolean {
  return !platform.network.online()
}

/** The shape every sync answer has; anything else did not come from the sync endpoint. */
function isSyncResponse(v: unknown): v is SyncResponse {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  const list = (x: unknown) => x === undefined || Array.isArray(x)
  return Array.isArray(r.ops) && r.ops.every((o) => typeof o === 'object' && o !== null)
    && typeof r.cursor === 'number' && Number.isFinite(r.cursor) && typeof r.hasMore === 'boolean'
    && (r.serverTime === undefined || typeof r.serverTime === 'number')
    && (r.backfillSeq === undefined || typeof r.backfillSeq === 'number')
    && list(r.rejected) && list(r.memberships) && list(r.purged) && list(r.workspaces)
    && ((r.rejected ?? []) as unknown[]).every((x) => typeof x === 'object' && x !== null && typeof (x as { id?: unknown }).id === 'string' && typeof (x as { reason?: unknown }).reason === 'string')
}

/**
 * Whether only the server may write ops with this device id: the client's copy of
 * internal/sync/devices.go ReservedDevice (mcp-write-tools D4). `assistant:` is a
 * device's own and is not reserved.
 */
export function reservedDevice(device: string): boolean {
  return device === 'server' || device.startsWith('server:') || /^(agent|caldav|public|issues|page|rule|calsync|a2a):/.test(device)
}

/** Releases the live data a long pull holds (holdLiveSnapshots). */
let liveHold: (() => void) | null = null

async function runOnce(): Promise<void> {
  // Sign-out (or stop) starts a new local epoch: from then on this exchange
  // writes nothing, so the previous account's data never lands in the cleared
  // database (client-sync-robustness). Checked after every await that precedes a write.
  const epoch = localEpoch()
  // This exchange uploads the whole outbox, a deferred note document included.
  clearNotePush()
  const ctl = (controller ??= new AbortController())
  const signal = ctl.signal
  // Every step of the exchange checks in through alive(). One that stops checking in
  // (an await that never settles) is given up: it writes nothing more, and the next
  // exchange runs, so one hung step never stops this tab's sync (sync-exchange-watchdog D1).
  let abandoned = false
  // Elapsed time, not the wall clock: a clock change neither cuts a healthy exchange nor hides a stalled one.
  const progress = { at: performance.now() }
  activeExchangeProgress = progress
  const alive = () => {
    if (abandoned || localEpoch() !== epoch) throw new SessionEnded()
    progress.at = performance.now()
  }
  let watch: ReturnType<typeof setInterval> | undefined
  const stalled = new Promise<never>((_, reject) => {
    watch = setInterval(() => {
      if (performance.now() - progress.at < EXCHANGE_STALL.ms) return
      abandoned = true
      reject(new ExchangeStalled())
    }, EXCHANGE_STALL.checkMs)
  })
  try {
    try {
      await Promise.race([withDeferredActivity(() => exchange(alive, signal), () => localEpoch() === epoch), stalled])
    } finally {
      clearInterval(watch)
      if (activeExchangeProgress === progress) activeExchangeProgress = null
      // A long pull held the screen's live data (exchange); it shows the end state now.
      liveHold?.()
      liveHold = null
    }
  } catch (err) {
    if (err instanceof SessionEnded || localEpoch() !== epoch) return
    if (err instanceof ExchangeStalled) {
      // Its request (if that is where it hangs) stops too; the next exchange gets a new one.
      ctl.abort()
      if (controller === ctl) controller = null
      publish({ state: 'error', error: new RequestTimeoutError().message })
      scheduleRetry()
      return
    }
    throw err
  }
}

async function exchange(alive: () => void, signal: AbortSignal): Promise<void> {
  // A local read that fails (IndexedDB) is reported like any other failure.
  try {
    const pending = (await db.outbox.count()) + (await heldCount())
    alive()
    publish({ pending })
    // End-to-end encryption (OpenSpec e2ee, design D5): a device without the key
    // of an encrypted account neither pulls nor pushes.
    // The same while the server has lost the key record (encryption-state-integrity).
    const blocked = await syncBlocked()
    alive()
    if (blocked) {
      publish({ state: 'locked', error: null })
      return
    }
    // `navigator.onLine` is only a hint: an Android WebView can keep saying false after
    // the network is back, and no `online` event follows. So the exchange always asks
    // the server; the hint only keeps "Offline" on screen until an answer arrives.
    publish({ state: isOffline() ? 'offline' : 'syncing', error: null })
    const device = await getDeviceId()
    alive()
    // Ops a server limit held back (multi-tenant-host D5) are offered again
    // now and then; the server refuses them again while the limit holds.
    const sinceRetry = Date.now() - lastHeldRetry
    if (sinceRetry >= HELD_RETRY_MS || sinceRetry < 0) {
      lastHeldRetry = Date.now()
      await requeueHeld()
      alive()
    }
    // Notifications are refreshed after the first exchange of a session and after
    // any exchange that brought changes (an assignment arrives as an op).
    let received = needNotifications
    let skewRounds = 0
    let seriesOps: Op[] = []
    // The notes of a long pull, reconciled after its last page (#3762).
    const heldNotes: HeldNotes = new Map()
    // The requests still to send from one read of the outbox (sync-batch-groups):
    // each carries whole entities, since the server places an entity by the
    // request that first carries it. Ops queued meanwhile go in the next plan.
    let planned: number[][] = []
    await rewindForNewKinds()
    await openNewContent()
    alive()
    for (;;) {
      const cursor = await getMeta<number>('cursor', 0)
      if (planned.length === 0) planned = planBatches(await db.outbox.orderBy('local').toArray()).map((b) => b.map((o) => o.local as number))
      const batch = (await db.outbox.bulkGet(planned.shift() ?? [])).filter((o): o is OutboxOp => o !== undefined)
      // A re-seed re-sends each field with the clock it was last written with. A field
      // written through REST, an AI assistant, CalDAV, a rule … carries a device the
      // server takes only from itself, and refuses the whole batch for it, so it goes
      // out as this device's write at its original time (reseed-reserved-devices D1).
      // The same repairs an outbox an earlier build left that way (D2).
      const sent = batch.map(({ local: _local, ...op }) => (reservedDevice(op.device) ? { ...op, device } : op))
      // The only place ops leave the device: content is encrypted here.
      const wireOps = await prepareOutgoing(sent)
      const backfillAck = await getMeta<number>('backfillAck', 0)
      // The first copy of the account (from cursor 0 to its last page, also
      // after a restore's re-seed) leaves out note history it never needs
      // (notes-compaction-at-scale D3); kept across reloads until it ends.
      if (cursor === 0 && !(await getMeta<boolean>(FIRST_COPY_META, false))) await setMeta(FIRST_COPY_META, true)
      const firstCopy = await getMeta<boolean>(FIRST_COPY_META, false)
      alive()
      const res: unknown = await api.sync(device, cursor, wireOps, -new Date().getTimezoneOffset(), backfillAck, signal, firstCopy, platform.timeZone.current())
      alive()
      // A proxy or captive portal can answer 200 with a page of its own: nothing
      // was synced, so the outbox stays as it is (client-data-safety).
      if (!isSyncResponse(res)) throw new Error(t('The server sent an answer this app does not understand. Your changes stay on this device.'))
      // A long pull (more pages follow) holds the screen's live data, read
      // every few seconds instead of after every page (performance-10k D6).
      if (res.hasMore) {
        liveHold ??= holdLiveSnapshots()
        markLongPull()
      }
      hlcObserveServerTime(res.serverTime)
      // Stored for the service worker's notification actions (and the next start).
      if ((await getMeta<number>(CLOCK_OFFSET_META, 0)) !== hlcOffset()) await setMeta(CLOCK_OFFSET_META, hlcOffset())
      // A server limit (multi-tenant-host) refuses ops without judging them: the
      // device keeps them, unsynced, and sends them again later.
      // A clock refusal (sync-convergence) keeps the change: it is stamped again
      // with the corrected clock and sent in the next round of this loop.
      const { skewed, rest } = splitClockSkew(res.rejected ?? [])
      if (skewed.length > 0 && ++skewRounds > 3) throw new Error(t('This device’s clock is far off and the server keeps refusing its changes. Your changes stay on this device.'))
      const { limited, refused } = splitRejected(rest)
      // The sent batch leaves the outbox in the same transaction that holds the
      // ops a limit refused and forgets the clocks of refused ones (project-sharing:
      // the server's values, which travel in res.ops, then win), so no path
      // drops a change without handling its refusal (client-data-safety).
      let keys: string[] = []
      let notice: RejectedNotice | null = null
      // Nothing was sent or refused (every page of a long pull but the first): no write.
      if (batch.length > 0 || res.rejected?.length) await db.transaction('rw', [...entityTables(), db.outbox, db.meta], async () => {
        if (batch.length > 0) {
          await db.outbox.bulkDelete(batch.map((o) => o.local as number))
          await markSent(sent, wireOps)
        }
        if (limited.length > 0) await holdOps(sent, limited)
        await restampSkewed(sent, skewed, res.serverTime)
        ;({ keys, notice } = await forgetRejected(sent, refused))
        // A refused op never happened: drop it from the local activity log too.
        await forgetActivity(refused.map((r) => r.id))
      })
      // Restamped ops are queued again as new rows; held and forgotten ones left
      // with the sent batch. Plan again only for the restamped, which go next.
      if (skewed.length > 0) planned = []
      if (limited.length > 0) heldReason = limited.find((r) => r.reason === UNKNOWN_FIELD_REASON)?.reason ?? limited[0].reason
      if (notice) addRejected(notice)
      const incoming = await decryptIncoming(res.ops)
      alive()
      const mode = await reconcileMode(incoming)
      alive()
      if (mode === 'locked') {
        // Encryption was enabled elsewhere and this device has no key: keep the
        // cursor so the batch is pulled again after unlocking. Rows that only
        // existed here and were refused go now; the server's values come later.
        await dropUnconfirmed(keys)
        publish({ state: 'locked', error: null, pending: (await db.outbox.count()) + (await heldCount()) })
        return
      }
      // Projects the batch showed sealed are held first, then the batch's scopes
      // are stored, then its rows applied: an exchange that stops part way never
      // leaves rows without their scope (personal-stays-sealed D2, D3).
      await holdSealedIncoming(incoming)
      alive()
      if (res.memberships) await storeMemberships(res.memberships)
      alive()
      // A page of a long pull holds its notes; the last page reconciles them all.
      const longPull = res.hasMore || heldNotes.size > 0
      await applyOps(incoming.ops, { wire: incoming.wire, ...(longPull ? { holdNotes: heldNotes } : {}) })
      alive()
      if (!res.hasMore && heldNotes.size > 0) {
        await reconcileHeldNotes(heldNotes)
        alive()
      }
      if (res.ops.length > 0) {
        received = true
        perfMarkAfterPaint(REMOTE_APPLIED)
      }
      await dropUnconfirmed(keys)
      alive()
      // The workspace directory (workspaces D8): replaced on every exchange.
      if (res.workspaces) await storeWorkspacesFromSync(res.workspaces)
      alive()
      // Purged on the server (trash-and-history D5): drop the rows and queued ops.
      if (res.purged?.length) await removeLocally(res.purged)
      alive()
      if (typeof res.trashRetentionDays === 'number') await setMeta(RETENTION_KEY, res.trashRetentionDays)
      alive()
      // Reminders are personal: another member moving a shared task does not move ours.
      await followSharedDueChanges(res.ops)
      alive()
      // Offset reminders with nothing to count from yet may now count from a task above (subtask-reminders-follow-parent D4).
      if (!res.hasMore) await fillInheritedReminders()
      alive()
      // A travelling device: floating reminders follow its new zone (reminders-follow-zone).
      if (!res.hasMore) await followDeviceZone()
      alive()
      // Series standing on an exception move on; empty records on an encrypted
      // account get their series' content (series-exceptions M5, D12).
      // A long pull (a first sync) repairs once, after its last page, with
      // every page's task ops (performance-10k): the repair reads the tasks.
      for (const o of incoming.ops) if (o.entity === 'task') seriesOps.push(o)
      if (!res.hasMore && seriesOps.length) {
        const touched = seriesOps
        seriesOps = []
        await (await import('./seriesRepair')).afterPullSeries(touched)
      }
      alive()
      // Encrypt-on-sight (OpenSpec e2ee, design D7): queued re-writes upload in
      // the next round of this loop.
      await normalizeOnSight(incoming)
      alive()
      const restored = await generationChanged(res.generation)
      alive()
      if (restored) {
        // The server was restored from a backup: its log went back in time, so our
        // cursor means nothing there and it may lack edits we hold. Re-send every
        // local field with its original clock, then pull everything from zero.
        // A restored server may have lost the key record too: confirm it before
        // re-sending anything, so the re-seed of an encrypted account waits
        // (locked) instead of going out in plaintext (encryption-state-integrity).
        if (await isEnabled()) {
          await refreshFromServer()
          alive()
          if (await syncBlocked()) {
            publish({ state: 'locked', error: null, pending: (await db.outbox.count()) + (await heldCount()) })
            return
          }
        }
        publish({ state: 'reseeding' })
        planned = []
        alive()
        try {
          await reseedAfterRestore(res.generation as string)
        } catch (e) {
          // The signed-in account and the local data's account disagree (an account
          // switch mid-flight): stop this pass without re-uploading, and let the
          // next one run once the switch's clear has reconciled the two.
          if (e instanceof AccountMismatchError) {
            publish({ pending: await db.outbox.count() })
            return
          }
          throw e
        }
        alive()
        publish({ pending: await db.outbox.count() })
        continue
      }
      alive()
      // A joined project's history (backfill) lies anywhere before the cursor.
      await noteUnknownKinds(res.ops, res.backfillSeq ? 0 : cursor)
      await setMeta('cursor', res.cursor)
      if (firstCopy && !res.hasMore) await setMeta(FIRST_COPY_META, false)
      // Confirms a page of a joined project's history once it was applied (sync-convergence).
      await setMeta('backfillAck', res.backfillSeq ?? 0)
      const left = await db.outbox.count()
      publish({ pending: left })
      if (!res.hasMore && left === 0) break
    }
    await afterPull(alive, received)
  } catch (err) {
    // The session ended meanwhile (an aborted request lands here): report nothing.
    if (err instanceof SessionEnded) throw err
    alive()
    reportFailure(err)
  }
}

/**
 * The chores after everything is pulled and the outbox is empty: the screen catches up,
 * then notifications, purges, feed baselines, task pages, the status and the uploads.
 */
async function afterPull(alive: () => void, received: boolean): Promise<void> {
  // Everything is pulled: the screen shows it now, not after the chores below and
  // the deferred activity log (which took seconds after a first sync, and the first
  // things typed then waited for the whole screen to catch up at once).
  liveHold?.()
  liveHold = null
  // Everything is pulled and the outbox is empty: content an older re-write
  // job left in the wrong form is converted now (encryption-rewrite-coverage)
  // and uploads in the next exchange.
  if (await catchUpEncryption()) requestSync(0)
  alive()
  if (received) {
    needNotifications = false
    await refreshNotifications()
    alive()
  }
  // Permanent deletions requested while offline go out once we are connected.
  await flushPendingPurges()
  alive()
  // Shared projects seen for the first time on this device start with everything
  // so far marked as seen (activity-feed), so an upgrade is not a wall of unread.
  await ensureFeedBaselines()
  alive()
  // Encrypted task pages (task-pages D3, D4): a new snapshot after a change, and the
  // guests' replies imported. Loaded on demand; it skips itself when there is nothing.
  // Not once the session ended (sign-out, stopSync) while the module loaded.
  void import('./taskPages').then((m) => { alive(); return m.maintainTaskPages() }).catch(() => undefined)
  failures = 0
  const held = await heldCount()
  alive()
  if (held > 0) {
    // Everything else is synced; held changes wait (an unknown field shows as an error: invalid-op-ends D2).
    publish({ state: heldReason === UNKNOWN_FIELD_REASON ? 'error' : 'limited', lastSyncedAt: Date.now(), error: limitMessage(heldReason ?? ''), pending: (await db.outbox.count()) + held })
  } else {
    heldReason = null
    publish({ state: 'idle', lastSyncedAt: Date.now(), error: null })
  }
  markFirstSyncIdle()
  // Files wait for their rows to reach the server (attachments D3): send them now.
  void runUploader().catch(() => undefined)
  // An encryption change stopped while re-uploading files continues here.
  void resumeFileMigration().catch(() => undefined)
}

/** Shows why an exchange failed; an answer that never came is retried with backoff. */
function reportFailure(err: unknown): void {
  if (err instanceof ApiError && err.status === 401) {
    publish({ state: 'unauthenticated' })
    return
  }
  if (err instanceof ApiError && err.code === 'demo_limit') {
    // Demo sandbox write budget (OpenSpec `demo-sandboxes`): nothing was
    // applied, the outbox stays queued and uploads when the budget allows.
    publish({ state: 'limited', error: err.message })
    return
  }
  if (err instanceof ApiError && err.code === 'mfa_enrolment_required') {
    // The owner now requires a second factor for this account. Nothing was
    // accepted, so the outbox stays queued and uploads after enrolment.
    publish({ state: 'restricted', error: t('Set up two-factor authentication to keep syncing.') })
    return
  }
  if (err instanceof LockedError) {
    publish({ state: 'locked', error: null })
    return
  }
  if (isTransientNetworkError(err)) {
    // No answer (the network failed, or the request timed out): offline, and
    // the exchange is tried again with backoff. Any other TypeError is a bug
    // and shows as an error, not as "offline" (client-sync-robustness).
    publish({ state: 'offline' })
    scheduleRetry()
    return
  }
  publish({ state: 'error', error: messageOf(err) })
}

// ---- log generation (server restored from a backup) ----

/** Ops per bulkAdd while re-seeding; the exchange still sends planned batches (outboxBatches.ts). */
const RESEED_CHUNK = 1000

/**
 * Compare the server's log generation with the stored one. The first value a
 * device sees is adopted as is (nothing to compare with); a server that sends
 * none (older build) never triggers a re-seed.
 */
async function generationChanged(generation: string | undefined): Promise<boolean> {
  if (!generation) return false
  const stored = await getMeta<string | null>('generation', null)
  if (stored === null) {
    await setMeta('generation', generation)
    return false
  }
  return stored !== generation
}

/**
 * Re-emit every locally known field as a new op carrying the field's stored
 * clock `(ts, device)`, reset the cursor to 0 and adopt the new generation, in
 * one transaction. The outbox keeps any edits still waiting to upload. Because
 * the clocks are the original ones, the server converges to exactly what this
 * device has, and two devices re-seeding at once converge by the normal rule.
 * Entity ids are unchanged, so nothing is duplicated.
 */
export async function reseedAfterRestore(generation: string): Promise<number> {
  // Never re-send an encrypted account's content while it cannot be encrypted.
  if (await syncBlocked()) throw new LockedError()
  // Never re-upload the local data under a different account than the one signed
  // in: during an account switch the stored marker can still be the previous
  // account's, and reseeding it would push that account's data to the new server
  // (client-data-safety). Refuse until the marker is reconciled; the switch's
  // clear resets the marker and the generation, so no reseed runs after it.
  const owner = ((await db.meta.get('userId'))?.value ?? null) as string | null
  if (syncAccount !== null && owner !== syncAccount) throw new AccountMismatchError()
  let emitted = 0
  await db.transaction('rw', [...entityTables(), db.outbox, db.meta], async () => {
    let chunk: Op[] = []
    const flush = async () => {
      if (chunk.length === 0) return
      await db.outbox.bulkAdd(chunk)
      emitted += chunk.length
      chunk = []
    }
    const me = (await db.meta.get('userId'))?.value
    // Every synced entity kind, from the one registry (client-data-safety).
    for (const entity of ENTITIES) {
      const rows = await tableOf(entity).toArray()
      for (const row of rows) {
        // Only the author writes a comment, attachment or time entry: other members'
        // come back from their own devices.
        if (!writesOwnRow(entity, row, me)) continue
        const clock = (row._clock ?? {}) as Clock
        // A value this device could not decrypt goes back as its envelope, never
        // as the placeholder (OpenSpec e2ee).
        const raw = (row._e2ee as RowEncryption | undefined)?.raw ?? {}
        for (const [field, c] of Object.entries(clock)) {
          // A field family value (`fields.<id>`, `appends.<id>`) lives in a map on the row.
          const value = readField(row, field)
          if (value === undefined && !(field in row)) continue
          // Only an account's own reactions are its to send (editor-everywhere D8).
          if (field.startsWith('reactions.') && field !== `reactions.${me}`) continue
          // uploaded_at is the server's word (attachments D3); a device never sends it.
          if (entity === 'attachment' && field === 'uploaded_at') continue
          chunk.push({ id: uuid(), entity, entityId: row.id as string, field, value: raw[field] ?? value, ts: c.ts, device: c.device })
          if (chunk.length >= RESEED_CHUNK) await flush()
        }
      }
    }
    await flush()
    await db.meta.put({ key: 'cursor', value: 0 })
    await db.meta.put({ key: 'generation', value: generation })
  })
  return emitted
}

// ---- periodic fallback ----

/** After an exchange without an answer: try again soon, backing off up to the cap. */
function scheduleRetry(): void {
  if (!started || retryTimer) return
  const delay = backoffMs(failures)
  failures = Math.min(failures + 1, 10)
  retryTimer = setTimeout(() => {
    retryTimer = null
    requestSync(0)
  }, delay)
}

function armTimer(): void {
  if (!leader) return
  if (timer) clearInterval(timer)
  timer = setInterval(() => void syncNow(), status.get().live ? LIVE_INTERVAL_MS : INTERVAL_MS)
}

function setLive(live: boolean): void {
  if (status.get().live === live) return
  publish({ live })
  if (started) armTimer()
}

// ---- live channel ----

/** Jittered exponential backoff: min(cap, base · 2^n) ± 20 %. */
function backoffMs(n: number): number {
  const base = Math.min(RECONNECT_CAP_MS, RECONNECT_BASE_MS * 2 ** n)
  return Math.round(base * (0.8 + Math.random() * 0.4))
}

function clearLiveTimers(): void {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
  if (openTimer) clearTimeout(openTimer)
  openTimer = null
}

function closeSource(): void {
  if (openTimer) clearTimeout(openTimer)
  openTimer = null
  if (source) {
    const es = source
    source = null
    es.onopen = null
    es.onerror = null
    es.close()
  }
  setLive(false)
}

function scheduleReconnect(): void {
  if (!started || reconnectTimer) return
  const delay = backoffMs(attempts)
  attempts = Math.min(attempts + 1, 10)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    connectLive()
  }, delay)
}

/** One failed attempt: drop the source and try again later with backoff. */
function failLive(es: EventSource): void {
  if (source !== es) return
  closeSource()
  scheduleReconnect()
}

function connectLive(): void {
  // Only the tab that syncs listens for wake-ups (one tab syncs).
  if (!started || !leader || source || typeof EventSource === 'undefined' || quiet()) return
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  void getDeviceId().then(
    (device) => {
      if (!started || !leader || source || quiet()) return
      const es = new EventSource(`${EVENTS_PATH}?device=${encodeURIComponent(device)}`)
      source = es
      openTimer = setTimeout(() => failLive(es), OPEN_TIMEOUT_MS)
      es.onopen = () => {
        if (source !== es) return
        if (openTimer) clearTimeout(openTimer)
        openTimer = null
        attempts = 0
        setLive(true)
        // Cover anything recorded while we were disconnected.
        requestSync(0)
      }
      es.onerror = () => failLive(es)
      es.addEventListener('ops', (ev) => {
        if (source !== es) return
        void onWakeUp((ev as MessageEvent<string>).data)
      })
      // Who is in a note changed (notes-presence D2): every tab hears it.
      es.addEventListener('presence', (ev) => {
        if (source !== es) return
        const msg: Message = { type: 'presence', data: (ev as MessageEvent<string>).data }
        onMessage(msg)
        post(msg)
      })
      // Subscribed calendars changed on the server (calendar-feeds D8).
      es.addEventListener('calendar', () => {
        if (source !== es) return
        void refreshEvents()
      })
    },
    () => scheduleReconnect(),
  )
}

// Closed while the page prints (quietStreams, #2767); reconnecting catches up with a sync.
registerStream({ close: () => { clearLiveTimers(); closeSource() }, open: connectLive })

/** A wake-up names the server's latest cursor; skip the exchange if we already have it. */
async function onWakeUp(data: string): Promise<void> {
  let cursor = Number.NaN
  try {
    cursor = Number((JSON.parse(data) as { cursor?: unknown }).cursor)
  } catch {
    // Malformed payload: fall through and sync anyway, it is only a hint.
  }
  if (Number.isFinite(cursor)) {
    const stored = await getMeta<number>('cursor', 0)
    if (cursor <= stored) return
  } else {
    // A wake-up without a cursor is about membership: someone added, removed or
    // invited this account (member-add-consent D5), so read the notifications
    // too, even when the exchange brings no ops.
    needNotifications = true
  }
  requestSync(0)
}

// ---- lifecycle ----

/** Wire up triggers once the user is authenticated. Idempotent. */
export function startSync(): void {
  if (started) {
    requestSync(0)
    connectLive()
    return
  }
  started = true
  onUploadRequest(() => requestSync(0))
  onPurgePull(() => requestSync(0))
  void refreshLimits()
  // Whether the server shows maps (task-locations D6); offline keeps the last answer.
  void refreshMapsAvailable()
  // Projects kept away from AI assistants (agent-planning-fields D9).
  void refreshAgentExclusions()
  // Shares abandoned on the capture screen leave the hand-over store (attachments D9).
  const idb = platform.indexedDB()
  if (idb) void sweepInbox(idb).catch(() => undefined)
  const offMutation = onLocalMutation(({ push }) => {
    // Reflect the pending edit immediately so the indicator never claims "Synced"
    // while an op is still waiting in the debounce window (or the note's pause).
    if (status.get().state === 'idle') publish({ state: 'syncing', pending: status.get().pending + 1 })
    if (push === 'deferred') {
      deferNotePush()
      return
    }
    clearNotePush()
    requestSync()
  })
  const offs: (() => void)[] = [offMutation, () => onUploadRequest(null), () => onPurgePull(null)]
  offs.push(platform.network.onOnline(() => {
    requestSync(0)
    attempts = 0
    failures = 0
    connectLive()
    void refreshEvents()
  }), platform.visibility.onChange((visible) => {
    if (!visible) return
    requestSync(0)
    // Mobile browsers drop the stream silently in the background; reconnect now
    // instead of waiting out the backoff.
    if (!source) {
      attempts = 0
      connectLive()
    }
  }))
  removeListeners = () => offs.forEach((off) => off())
  electLeader()
}

/** This tab runs the sync loop now: the timer, the live channel, the first exchange. */
const leaderListeners = new Set<(leading: boolean) => void>()

/**
 * Follows whether this tab runs the sync loop (the device relay answers from it
 * only, mcp-device-relay D5). Called at once with the current state.
 */
export function onLeadership(fn: (leading: boolean) => void): () => void {
  leaderListeners.add(fn)
  fn(leader && started)
  return () => leaderListeners.delete(fn)
}

function tellLeadership(): void {
  for (const fn of leaderListeners) fn(leader && started)
}

function lead(): void {
  if (!started) return
  leader = true
  tellLeadership()
  armTimer()
  requestSync(0)
  connectLive()
  // An encryption re-write job interrupted by a reload continues (OpenSpec e2ee).
  void runMigration().then((ran) => ran && requestSync(0), () => undefined)
}

export function stopSync(): void {
  // A new epoch: the running exchange stops at its next step and its request is
  // aborted, so nothing more is written for this session (client-sync-robustness).
  bumpLocalEpoch()
  controller?.abort()
  controller = null
  again = false
  if (timer) clearInterval(timer)
  timer = null
  if (debounce) clearTimeout(debounce)
  debounce = null
  clearNotePush()
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = null
  failures = 0
  removeListeners?.()
  removeListeners = null
  started = false
  tellLeadership()
  needNotifications = true
  clearLiveTimers()
  closeSource()
  attempts = 0
  resign()
  publish({ state: 'idle', pending: 0, lastSyncedAt: null, error: null, live: false, rejected: null })
}

/**
 * Test hook (resetModuleState): stops a running loop and forgets the session's
 * status, refusal notice and held-ops retry, as after a fresh import.
 */
resettable('sync', () => {
  awaitingAccount = false
  if (started) stopSync()
  lastHeldRetry = 0
  heldReason = null
  needNotifications = true
  failures = 0
  attempts = 0
  liveHold?.()
  liveHold = null
})

/**
 * stopSync, then wait until the exchange that was running has stopped. Sign-out
 * awaits this before clearing the local data.
 */
export async function stopSyncAndWait(): Promise<void> {
  const running = current
  stopSync()
  await running?.catch(() => undefined)
}

// A debounced exchange a test's write scheduled never fires into the next test.
onTestTeardown(stopSyncAndWait)

// ---- one tab syncs (client-sync-robustness) ----
//
// Every tab of the app shares one database and one device id. Only the tab that
// holds the lock runs the loop (exchanges, timer, live channel); the others ask
// it to sync over the channel and show the status it broadcasts. When the leader
// closes, the lock passes to another tab. Without a shared lock (platform.leader:
// no Web Locks or BroadcastChannel) every instance syncs on its own.

const LOCK_NAME = 'opentodo-sync'
const CHANNEL_NAME = 'opentodo-sync'
/** A follower's syncNow() resolves after the leader answers, or after this long. */
const FOLLOWER_WAIT_MS = 15_000
/**
 * How often a follower checks that the leader answers, how long it waits, and the
 * misses in a row that make it take over (sync-leader-takeover D1). Tests shorten them.
 */
export const LEADER_PROBE = { everyMs: 20_000, waitMs: 5_000, misses: 2 }
/**
 * An exchange that made no progress for `ms` is given up (sync-exchange-watchdog D1),
 * checked every `checkMs`. Tests shorten them.
 */
export const EXCHANGE_STALL = { ms: 120_000, checkMs: 10_000 }

type Message =
  | { type: 'sync'; id?: string }
  | { type: 'done'; id: string }
  // Is the leader still there (sync-leader-takeover D1)? An active exchange must also be progressing.
  | { type: 'ping'; id: string }
  | { type: 'pong'; id: string }
  | { type: 'status'; snapshot: Snapshot }
  | { type: 'signout' }
  | { type: 'presence'; data: string }

/** True while this tab runs the sync loop (always, without coordination). */
let leader = false
let channel: Channel | null = null
let lockAbort: AbortController | null = null
let releaseLock: (() => void) | null = null
const waiting = new Map<string, () => void>()
const signOutListeners = new Set<() => void>()

function post(msg: Message): void {
  try {
    channel?.post(msg)
  } catch {
    // A closed channel: nothing to tell.
  }
}

function onMessage(msg: Message): void {
  // A presence event of the live stream, told to this tab's open notes (lib/notePresence).
  if (msg.type === 'presence') return void dispatchEvent(new CustomEvent('opentodo:presence', { detail: msg.data }))
  if (msg.type === 'signout') {
    for (const fn of signOutListeners) fn()
    return
  }
  if (leader && msg.type === 'ping') {
    const progress = activeExchangeProgress
    if (running && progress && performance.now() - progress.at >= EXCHANGE_STALL.ms) return
    post({ type: 'pong', id: msg.id })
    return
  }
  if (msg.type === 'pong') {
    pongs.get(msg.id)?.()
    return
  }
  if (leader) {
    if (msg.type === 'sync') {
      const run = () => {
        if (msg.id) {
          const id = msg.id
          void syncNow().finally(() => post({ type: 'done', id }))
        } else requestSync(0)
      }
      // The key may have been entered in the asking tab: read it again from the
      // shared database before syncing for it (end-to-end encryption).
      if (status.get().state === 'locked') void loadEncryptionState().then(run, run)
      else run()
    }
    return
  }
  if (msg.type === 'status') {
    status.set(msg.snapshot)
  } else if (msg.type === 'done') {
    waiting.get(msg.id)?.()
  }
}

function electLeader(): void {
  const locks = platform.leader
  channel = locks && platform.broadcast(CHANNEL_NAME)
  if (!locks || !channel) {
    lead()
    return
  }
  leader = false
  channel.on((m) => onMessage(m as Message))
  requestLock(false)
  // Until the lock is ours, the leader (if any) syncs for this tab too.
  post({ type: 'sync' })
}

/**
 * Waits for the sync lock (or, with `steal`, takes it from a holder that stopped
 * answering) and leads once it is ours. A lock taken away from this tab by another
 * one makes it a follower again (sync-leader-takeover D3).
 */
function requestLock(steal: boolean): void {
  const locks = platform.leader
  if (!locks) return
  const abort = new AbortController()
  lockAbort = abort
  missedPongs = 0
  if (probeTimer) clearInterval(probeTimer)
  probeTimer = setInterval(() => void checkLeader(), LEADER_PROBE.everyMs)
  locks.request(LOCK_NAME, () => new Promise<void>((resolve) => {
    if (abort.signal.aborted || !started) return resolve()
    releaseLock = resolve
    if (probeTimer) clearInterval(probeTimer)
    probeTimer = null
    lead()
  }), steal ? undefined : abort.signal, steal).catch(() => {
    if (leader && started && lockAbort === abort) stepDown()
  })
}

/** Ping replies a follower waits for, by ping id. */
const pongs = new Map<string, () => void>()
let probeTimer: ReturnType<typeof setInterval> | null = null
let missedPongs = 0

/**
 * A follower asks the leader whether it is there. A leader that stays silent for
 * two checks (a frozen or closed-but-not-released tab) loses the lock to this tab
 * (sync-leader-takeover D1, D2): one silent holder never stops a browser's sync again.
 */
async function checkLeader(): Promise<void> {
  if (leader || !started || !channel) return
  const id = uuid()
  const answered = await new Promise<boolean>((resolve) => {
    const timeout = setTimeout(() => { pongs.delete(id); resolve(false) }, LEADER_PROBE.waitMs)
    pongs.set(id, () => { clearTimeout(timeout); pongs.delete(id); resolve(true) })
    post({ type: 'ping', id })
  })
  if (leader || !started) return
  missedPongs = answered ? 0 : missedPongs + 1
  if (missedPongs < LEADER_PROBE.misses) return
  lockAbort?.abort()
  requestLock(true)
}

/** The lock went to another tab: stop leading, and wait for it again as a follower (D3). */
function stepDown(): void {
  leader = false
  tellLeadership()
  if (timer) clearInterval(timer)
  timer = null
  clearLiveTimers()
  closeSource()
  releaseLock = null
  requestLock(false)
}

/** Gives up leadership and the channel; the lock is released once the running exchange stopped. */
function resign(): void {
  leader = false
  if (probeTimer) clearInterval(probeTimer)
  probeTimer = null
  tellLeadership()
  lockAbort?.abort()
  lockAbort = null
  const release = releaseLock
  releaseLock = null
  if (release) void (current ?? Promise.resolve()).catch(() => undefined).finally(release)
  if (channel) {
    channel.close()
    channel = null
  }
  for (const done of waiting.values()) done()
  waiting.clear()
}

/** A follower's syncNow: the leader runs the exchange and says when it is done. */
function syncViaLeader(): Promise<void> {
  const id = uuid()
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timeout)
      waiting.delete(id)
      resolve()
    }
    const timeout = setTimeout(done, FOLLOWER_WAIT_MS)
    waiting.set(id, done)
    post({ type: 'sync', id })
  })
}

/** Whether this tab runs the sync loop (tests and diagnostics). @internal */
export function isSyncLeader(): boolean {
  return leader
}

/** Tells the other tabs that this browser signed out: they stop syncing and reload. */
export function announceSignOut(): void {
  if (channel) {
    post({ type: 'signout' })
    return
  }
  const c = platform.broadcast(CHANNEL_NAME)
  c?.post({ type: 'signout' } satisfies Message)
  c?.close()
}

/** Subscribes to sign-outs in other tabs; returns an unsubscribe function. */
export function onSignOutElsewhere(fn: () => void): () => void {
  signOutListeners.add(fn)
  return () => signOutListeners.delete(fn)
}

/**
 * Runs fn while holding the sync lock, so no tab's exchange runs at the same
 * time (sign-out clears the local data in it). Runs fn directly without a shared lock.
 */
export async function withSyncLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = platform.leader
  return locks ? locks.request(LOCK_NAME, fn) : fn()
}
