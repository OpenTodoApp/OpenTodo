// A shell's background run (shell-reminders-on D4): the shell loads the app without
// a screen to sync, refresh the reminder schedule and the widgets, or perform a
// notification's button. It used to run for a fixed time. In a run that lists
// `background` the app says when it is done, so a quick run ends early and a slow
// one is not cut off. Loaded only in such a run (main.tsx).
import { db } from './db'
import { resettable } from './moduleState'
import { backgroundDone, has } from './shell'
import { notificationAddsSaved, reminderActionsApplied, reminderActionsFailed, shellUrlAction, stopShellActions, widgetHabitsStored } from './shellActions'
import { syncSnapshot } from './sync'

/** The app gives up waiting after this long; the shell has its own, longer limit. */
export const BACKGROUND_LIMIT_MS = 45_000
/** A run where sync never starts (signed out, a login wall) ends after this long. */
export const BACKGROUND_NO_SYNC_MS = 10_000
/** The publishers hand over half a second after the last change; wait a little longer. */
export const BACKGROUND_SETTLE_MS = 1_000
/** The push subscription gets this long to follow the shell's registration. */
export const BACKGROUND_PUSH_MS = 10_000
/** Filing the captures from Siri gets this long before the run goes on without them. */
export const BACKGROUND_CAPTURE_MS = 10_000
const POLL_MS = 250

export interface BackgroundState {
  /** Milliseconds since the run started. */
  elapsed: number
  sync: { state: string; lastSyncedAt: number | null }
  /** The run was opened at a notification's button, and the button has not been applied yet. */
  actionPending: boolean
  /** Operations still waiting to be sent. */
  outbox: number
}

/**
 * Whether the run has nothing left to wait for: the limit passed; or the action (if
 * any) is stored, and sync either finished with nothing left to send, or cannot run
 * now (offline, an error, never started).
 */
export function backgroundSettled(s: BackgroundState): boolean {
  if (s.elapsed >= BACKGROUND_LIMIT_MS) return true
  if (s.actionPending) return false
  if (s.sync.state === 'syncing') return false
  if (s.sync.lastSyncedAt == null) return s.sync.state !== 'idle' || s.elapsed >= BACKGROUND_NO_SYNC_MS
  if (s.sync.state === 'idle' || s.sync.state === 'limited') return s.outbox === 0
  // Offline or failing: what is stored on the device goes out with the next sync.
  return true
}

let running = false
resettable('shellBackground', () => { running = false })

/** Waits until the run is settled, lets the publishers hand over, and tells the shell. */
export async function startBackgroundRun(opts: { now?: () => number; sleep?: (ms: number) => Promise<void>; search?: string } = {}): Promise<void> {
  if (running) return
  running = true
  const now = opts.now ?? Date.now
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const started = now()
  const action = shellUrlAction(opts.search ?? location.search)
  // A quick-add notification's reply is saved in the run (android-quick-add-notification D4).
  const wantsAction = action?.kind === 'reminder' || action?.kind === 'complete' || (action?.kind === 'add' && !!action.text.trim())
  // Each hidden page handles one address. Its action can finish before this chunk loads.
  // Captures from Siri are filed first, so the run also waits for their sync (apple-shortcuts D2).
  if (has('capture')) await Promise.race([import('./shellCaptures').then((m) => m.fileCaptures()).catch(() => undefined), sleep(BACKGROUND_CAPTURE_MS)])
  for (;;) {
    const snap = syncSnapshot()
    const outbox = await db.outbox.count().catch(() => 0)
    const settled = backgroundSettled({
      elapsed: now() - started,
      sync: { state: snap.state, lastSyncedAt: snap.lastSyncedAt },
      actionPending: wantsAction && reminderActionsApplied() === 0 && reminderActionsFailed() === 0,
      outbox,
    })
    if (settled) break
    await sleep(POLL_MS)
  }
  await sleep(BACKGROUND_SETTLE_MS)
  // A new endpoint from the UnifiedPush app is subscribed before the run ends (shell-push D6).
  if (has('push')) await Promise.race([import('./shellPush').then((m) => m.syncShellPush()).catch(() => undefined), sleep(BACKGROUND_PUSH_MS)])
  // How far the schedule handed over in this run reaches is told before it ends (ios-push-relay D8).
  if (has('apple-push')) await Promise.race([import('./applePush').then((m) => m.syncApplePush()).catch(() => undefined), sleep(BACKGROUND_PUSH_MS)])
  // A reply that is not in `added` comes back as a notification (android-quick-add-notification D4).
  // An action not applied by now (it failed, or is still waiting) is `failed`: the shell runs it
  // again, so one still waiting stops rather than write as well (#2183).
  const failed = wantsAction && reminderActionsApplied() === 0
  if (failed) stopShellActions()
  const habits = widgetHabitsStored()
  // A local receipt ends the tap, even offline. The shell can retry just the sync.
  const pending = (!action || habits.length > 0) && (await db.outbox.count().catch(() => 1)) > 0
  // A late sync can restart the publishers' debounce just before the WebView closes.
  if (habits.length) {
    await import('./shellPublish').then(async (m) => {
      if (has('widgets')) await m.publishToday()
      // Replacing future alarms is independent of closing notifications already on screen.
      if (has('reminders') || has('withdraw-reminders')) await m.publishReminders()
    }).catch(() => undefined)
  }
  backgroundDone({
    added: [...notificationAddsSaved()],
    ...(habits.length ? { habits } : {}),
    ...(pending ? { syncPending: true } : {}),
    ...(failed ? { failed } : {}),
  })
}
