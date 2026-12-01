import { useEffect, useState } from 'react'
import { Tooltip } from '../ui'
import { requestSync, useSyncStatus } from '../lib/sync'
import { useDemo } from '../lib/demo'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { showActionToast } from './bulk/toastStore'

/** Fired to show the two-factor enrolment wizard (App listens; OpenSpec `mfa-totp`). */
export const ENROLMENT_EVENT = 'opentodo:mfa-enrolment-required'

/**
 * How long a sync may be missing before the dot says so (sync-leader-takeover D4):
 * well past the live channel's five-minute check, so a quiet hour reads as synced.
 */
export const STALE_SYNC_MS = 15 * 60_000
/**
 * How long changes may wait online before "{n} pending" shows beside the dot (sync-pending-grace):
 * an edit that uploads within it keeps the quiet dot, so the footer does not flash words per edit (#1941).
 */
export const PENDING_GRACE_MS = 5_000
/** When this page started: a tab that never synced says so once this long has passed. */
const OPENED_AT = Date.now()

/** The time, re-read once a minute: a stale sync becomes visible without any other change. */
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** Whether `waiting` has held for PENDING_GRACE_MS without a break; false again once it ends. */
function useWaitedPastGrace(waiting: boolean): boolean {
  const [past, setPast] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const id = setTimeout(() => setPast(true), PENDING_GRACE_MS)
    return () => {
      clearTimeout(id)
      setPast(false)
    }
  }, [waiting])
  return waiting && past
}

/**
 * The sync status as the footer shows it (sync-retry-keeps-words, #1941): every exchange publishes `syncing`
 * before its outcome, so a retry from offline, an error or a limit keeps that state's words and detail
 * until it settles, instead of dropping them for the bare dot on each attempt.
 */
function useShownStatus(): ReturnType<typeof useSyncStatus> & { retrying: boolean } {
  const s = useSyncStatus()
  const [held, setHeld] = useState(s)
  // The last settled status (React's "storing information from previous renders").
  if (s.state !== 'syncing' && s !== held) setHeld(s)
  const retrying = s.state === 'syncing' && held.state !== 'idle' && held.state !== 'syncing'
  return retrying ? { ...s, state: held.state, error: held.error, retrying } : { ...s, retrying }
}

/**
 * Whether this device has not synced for too long while it says it is fine (idle or
 * syncing): data stopped arriving without an error, so the dot must not stay green.
 */
export function syncStale(state: string, lastSyncedAt: number | null, now: number, openedAt = OPENED_AT): boolean {
  if (state !== 'idle' && state !== 'syncing') return false
  return now - (lastSyncedAt ?? openedAt) > STALE_SYNC_MS
}

export function SyncStatus({ compact = false }: { compact?: boolean } = {}) {
  const dt = useDateTimeFormat()
  const s = useShownStatus()
  const demo = !!useDemo()
  const now = useMinute()
  const stale = syncStale(s.state, s.lastSyncedAt, now)
  const staleText = s.lastSyncedAt
    ? t('Not synced since {time}', { time: dt.formatInstant(s.lastSyncedAt, now - s.lastSyncedAt > 20 * 3_600_000 ? 'datetime' : 'time') })
    : t('Not synced yet')
  const map = stale ? { dot: 'bg-warning', text: staleText } : {
    idle: { dot: 'bg-success', text: s.pending > 0 ? t('{n} pending', { n: s.pending }) : t('Synced') },
    syncing: { dot: 'bg-info animate-pulse', text: s.pending > 0 ? t('{n} pending', { n: s.pending }) : t('Syncing…') },
    reseeding: { dot: 'bg-info animate-pulse', text: t('Re-syncing after restore…') },
    offline: { dot: 'bg-faint', text: s.pending > 0 ? t('Offline · {n} pending', { n: s.pending }) : t('Offline') },
    error: { dot: 'bg-danger', text: t('Sync error') },
    unauthenticated: { dot: 'bg-warning', text: t('Signed out') },
    restricted: { dot: 'bg-warning', text: s.pending > 0 ? t('Set up two-factor · {n} waiting', { n: s.pending }) : t('Set up two-factor to sync') },
    // End-to-end encryption (OpenSpec e2ee): no key on this device, sync paused.
    locked: { dot: 'bg-warning', text: t('Locked') },
    // Demo sandbox write budget used up (OpenSpec `demo-sandboxes`), or a hosted
    // server's limit (multi-tenant-host); changes wait on this device.
    limited: demo
      ? { dot: 'bg-warning', text: s.pending > 0 ? t('Demo limit · {n} waiting', { n: s.pending }) : t('Demo limit reached') }
      : { dot: 'bg-warning', text: s.pending > 0 ? t('Server limit · {n} waiting', { n: s.pending }) : t('Server limit reached') },
  }[s.state]
  // (stale above: the dot's state when data stopped arriving without an error.)
  // Live state is secondary information: shown next to the existing text, and only
  // when it says something (offline and signed out already imply "not live").
  const showLive = s.state !== 'offline' && s.state !== 'unauthenticated' && s.state !== 'restricted' && s.state !== 'locked'
  const liveTitle = s.live ? t('Live updates connected') : t('Live updates disconnected; checking every 30 s')
  const lastSynced = s.lastSyncedAt ? t('Last synced {time}', { time: dt.formatInstant(s.lastSyncedAt, 'time') }) : t('Click to sync now')
  // Quiet (ux-overhaul, app-shell "Sync status is quiet"): the text is visible only
  // while something needs attention (offline, error, pending, locked…); when synced or
  // syncing the dot alone shows (it pulses while syncing) and the text lives in the
  // tooltip and the accessible name, so a routine sync or a quick upload does not flash words (#1941).
  // Pending changes online keep the quiet dot for their first seconds (sync-pending-grace).
  const routine = (s.state === 'idle' || s.state === 'syncing') && !stale
  const pendingShown = useWaitedPastGrace(routine && s.pending > 0)
  const quiet = routine && (s.pending === 0 || !pendingShown)
  // A sync error is not tooltip-only (compact mode and touch have no hover): the
  // pill keeps its label in compact mode too, so the red dot is always named.
  const failed = s.state === 'error' && !!s.error
  const detail = s.state === 'locked' ? t('This device is locked: unlock it with your encryption passphrase to sync.') : s.state === 'restricted' ? t('The server owner requires two-factor authentication for your account. Click to set it up; your changes upload afterwards.') : s.error ?? `${lastSynced} · ${liveTitle}`
  const name = `${map.text}${showLive ? ` · ${liveTitle}` : ''}`
  const button = (
    <button
      type="button"
      onClick={() => {
        if (s.state === 'restricted') return window.dispatchEvent(new Event(ENROLMENT_EVENT))
        // The rail has no room for the sentence and touch has no hover: a tap shows it in full, as a
        // failure toast, which waits behind an Undo offer instead of replacing it.
        if (compact && failed) showActionToast(s.error!)
        requestSync(0)
      }}
      aria-label={quiet ? name : `${name}. ${detail}`}
      data-sync-status={s.state}
      className={`flex min-h-9 min-w-0 items-center gap-2 rounded-control text-meta text-muted hover:bg-sunken dark:hover:bg-raised pointer-coarse:w-full ${compact ? 'justify-center px-0' : 'px-2 py-1'}`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${map.dot}${s.retrying ? ' animate-pulse' : ''}`} />
      {/* Words show only where they fit whole (touch-sidebar-names); changes still pending after the grace
          keep "{n} pending" through each sync, so the row does not change with every sync (#1941). */}
      {(!quiet && !compact || failed) && <span className="ui-whole min-w-0 truncate"><span>{map.text}</span></span>}
    </button>
  )
  return (
    <div className={`min-w-0 pointer-coarse:min-w-11${failed ? ' flex flex-col' : ''}`}>
      <Tooltip label={quiet ? name : detail} side={compact ? 'right' : 'top'}>{button}</Tooltip>
      {/* Announced once when the sync starts failing (a fixed sentence, so a changed detail does not repeat it); the
          detail follows as plain text. In the expanded sidebar it wraps on two lines; the icon rail (about 2.5 rem)
          cannot hold a sentence, so there it stays for assistive technology and a tap shows it in a toast. */}
      {failed && <span role="alert" className="sr-only">{map.text}</span>}
      {failed && <p className={compact ? 'sr-only' : 'line-clamp-2 max-w-full break-words px-2 pb-1 text-meta text-danger'}>{s.error}</p>}
    </div>
  )
}
