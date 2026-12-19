import { lazy } from '../lib/lazy'
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, Tooltip } from '../ui'
import { useSyncStatus } from '../lib/sync'
import type { SyncState } from '../lib/types'
import { useDemo } from '../lib/demo'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'

/** Fired to show the two-factor enrolment wizard (App listens; OpenSpec `mfa-totp`). */
export const ENROLMENT_EVENT = 'opentodo:mfa-enrolment-required'

/**
 * How long a sync may be missing before the footer says so (sync-leader-takeover D4):
 * well past the live channel's five-minute check, so a quiet hour reads as synced.
 */
export const STALE_SYNC_MS = 15 * 60_000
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

/**
 * The sync status as the footer shows it (sync-retry-keeps-words, #1941): every exchange publishes `syncing`
 * before its outcome, so a retry from offline, an error or a limit keeps that state's words and detail
 * until it settles, instead of hiding them on each attempt.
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
 * Whether this device has not synced for too long while it says it is fine (idle,
 * syncing or re-syncing after a restore): data stopped arriving without an error, so the footer must say so.
 */
export function syncStale(state: string, lastSyncedAt: number | null, now: number, openedAt = OPENED_AT): boolean {
  if (state !== 'idle' && state !== 'syncing' && state !== 'reseeding') return false
  return now - (lastSyncedAt ?? openedAt) > STALE_SYNC_MS
}

/** How much a sync state needs the person (sync-indicator-attention D1). */
export type SyncSeverity = 'healthy' | 'warning' | 'error'

/**
 * Healthy (synced, syncing, re-syncing after a restore) shows nothing; a warning goes
 * away on its own (offline, a stale sync, a demo's write budget, which refills and which
 * the demo banner explains); an error waits for the person: sign in, unlock, set up
 * two-factor, free space under a server's limit, or a change the server refused.
 */
export function syncSeverity(state: SyncState, stale: boolean, demo = false): SyncSeverity {
  if (stale || state === 'offline' || (demo && state === 'limited')) return 'warning'
  if (state === 'idle' || state === 'syncing' || state === 'reseeding') return 'healthy'
  return 'error'
}

const LOOK = {
  warning: { icon: 'hourglass', tone: 'text-warning', words: 'text-muted' },
  error: { icon: 'circle-alert', tone: 'text-danger', words: 'text-danger' },
} as const

/**
 * The sync status (sync-indicator-attention, #2132): nothing while sync is healthy, so
 * `fallback` (the brand line) keeps its place; a warning or an error takes that place
 * in the same one-line slot, so nothing moves when it appears. Words and a shaped icon
 * say the severity, never the colour alone.
 */
export function SyncStatus({ compact = false, fallback = null }: { compact?: boolean; fallback?: ReactNode } = {}) {
  const status = useShownStatus()
  const demo = !!useDemo()
  const now = useMinute()
  return <SyncStatusView status={status} now={now} demo={demo} compact={compact} fallback={fallback} />
}

/** The status as shown, for a settled or retrying sync. */
export type ShownStatus = Pick<ReturnType<typeof useSyncStatus>, 'state' | 'pending' | 'lastSyncedAt' | 'error'> & { retrying: boolean }

const SyncDetails = lazy(() => import('./SyncDetails'))

/** Pure rendering of SyncStatus, for the workbench. @internal */
export function SyncStatusView({ status: s, now, demo = false, compact = false, fallback = null }: { status: ShownStatus; now: number; demo?: boolean; compact?: boolean; fallback?: ReactNode }) {
  const dt = useDateTimeFormat()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const stale = syncStale(s.state, s.lastSyncedAt, now)
  const severity = syncSeverity(s.state, stale, demo)
  if (open && (severity === 'healthy' || s.state === 'restricted')) {
    setOpen(false)
  }
  if (severity === 'healthy') return <>{fallback}</>
  const since = s.lastSyncedAt
    ? t('Not synced since {time}', { time: dt.formatInstant(s.lastSyncedAt, now - s.lastSyncedAt > 20 * 3_600_000 ? 'datetime' : 'time') })
    : t('Not synced yet')
  const text = stale ? since : {
    idle: '', syncing: '', reseeding: '',
    offline: s.pending > 0 ? t('Offline · {n} pending', { n: s.pending }) : t('Offline'),
    error: t('Sync error'),
    unauthenticated: t('Signed out'),
    restricted: s.pending > 0 ? t('Set up two-factor · {n} waiting', { n: s.pending }) : t('Set up two-factor to sync'),
    // End-to-end encryption (OpenSpec e2ee): no key on this device, sync paused.
    locked: t('Locked'),
    // Demo sandbox write budget used up (OpenSpec `demo-sandboxes`), or a hosted
    // server's limit (multi-tenant-host); changes wait on this device.
    limited: demo
      ? (s.pending > 0 ? t('Demo limit · {n} waiting', { n: s.pending }) : t('Demo limit reached'))
      : (s.pending > 0 ? t('Server limit · {n} waiting', { n: s.pending }) : t('Server limit reached')),
  }[s.state]
  // The detail: the server's sentence, what to do, or since when nothing synced (offline for long stays readable).
  const detail = s.state === 'locked' ? t('This device is locked: unlock it with your encryption passphrase to sync.')
    : s.state === 'restricted' ? t('The server owner requires two-factor authentication for your account. Click to set it up; your changes upload afterwards.')
    : s.error ?? (stale ? null : s.lastSyncedAt ? t('Last synced {time}', { time: dt.formatInstant(s.lastSyncedAt, now - s.lastSyncedAt > 20 * 3_600_000 ? 'datetime' : 'time') }) : since)
  const name = detail ? `${text}. ${detail}` : text
  // A sync error with the server's sentence: announced once, and a tap opens the details popover with Copy and Retry.
  const failed = s.state === 'error' && !!s.error
  const look = LOOK[severity]
  return (
    <div className="min-w-0" data-sync-attention={severity}>
      {/* Expanded, the words are visible: the tooltip carries only a detail they do not say. */}
      <Tooltip label={compact ? name : detail ?? text} disabled={open || (!compact && !detail)} side={compact ? 'right' : 'top'}>
        <button
          ref={anchor}
          type="button"
          onClick={() => {
            if (s.state === 'restricted') return window.dispatchEvent(new Event(ENROLMENT_EVENT))
            setOpen((v) => !v)
          }}
          aria-label={name}
          aria-haspopup={s.state === 'restricted' ? undefined : 'dialog'}
          aria-expanded={open || undefined}
          data-sync-status={s.state}
          // The brand line's slot (sidebar-brand-and-row-grid D1): the same height, so the footer does not move.
          className={`touch-target mt-1 flex h-6 w-full min-w-0 items-center gap-1.5 rounded-control text-meta hover:bg-sunken dark:hover:bg-raised ${compact ? 'justify-center' : 'px-1.5'}`}
        >
          <Icon name={look.icon} size={14} className={`${look.tone}${s.retrying ? ' animate-pulse motion-reduce:animate-none' : ''}`} />
          {!compact && <span className={`min-w-0 truncate ${look.words}`}>{text}</span>}
        </button>
      </Tooltip>
      {open && <Suspense fallback={null}>
        <SyncDetails anchor={anchor} text={text} detail={detail} status={s} close={() => setOpen(false)} />
      </Suspense>}
      {/* Announced once when the sync starts failing (a fixed sentence, so a changed detail does not repeat it). */}
      {failed && <span role="alert" className="sr-only">{text}</span>}
    </div>
  )
}
