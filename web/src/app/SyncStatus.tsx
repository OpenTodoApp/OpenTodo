import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Icon, Popover, Tooltip } from '../ui'
import { requestSync, useSyncStatus } from '../lib/sync'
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
type ShownStatus = Pick<ReturnType<typeof useSyncStatus>, 'state' | 'pending' | 'lastSyncedAt' | 'error'> & { retrying: boolean }

/** Pure diagnostic text copied from the sync details popover, suitable for bug reports and AI assistants. */
export function formatSyncDiagnostics(info: {
  label: string
  state: SyncState
  error: string | null
  detail: string | null
  pending: number
  lastSyncedAt: number | null
  online: boolean
  origin: string
}): string {
  const lines = [
    `Status: ${info.label} (${info.state})`,
    ...(info.error ? [`Error: ${info.error}`] : info.detail ? [`Detail: ${info.detail}`] : []),
    `Pending changes: ${info.pending}`,
    `Last synced: ${info.lastSyncedAt ? new Date(info.lastSyncedAt).toISOString() : 'never'}`,
    `Online: ${info.online ? 'yes' : 'no'}`,
    ...(info.origin ? [`Server: ${info.origin}`] : []),
  ]
  return lines.join('\n')
}

async function copyDiagnostics(text: string): Promise<boolean> {
  const native = (window as unknown as { opentodoNative?: { postMessage: (m: string) => void } }).opentodoNative
  if (native) {
    try {
      native.postMessage(JSON.stringify({ method: 'copyText', args: [text] }))
      return true
    } catch { /* fall through */ }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

/** Pure rendering of SyncStatus, for the workbench. @internal */
export function SyncStatusView({ status: s, now, demo = false, compact = false, fallback = null }: { status: ShownStatus; now: number; demo?: boolean; compact?: boolean; fallback?: ReactNode }) {
  const dt = useDateTimeFormat()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current) }, [])
  const stale = syncStale(s.state, s.lastSyncedAt, now)
  const severity = syncSeverity(s.state, stale, demo)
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
  // A sync error with the server's sentence: announced once, and a tap opens the details popover with Copy + Close.
  const failed = s.state === 'error' && !!s.error
  const look = LOOK[severity]
  const diagnostics = formatSyncDiagnostics({
    label: text,
    state: s.state,
    error: s.error,
    detail,
    pending: s.pending,
    lastSyncedAt: s.lastSyncedAt,
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    origin: typeof location === 'undefined' ? '' : location.origin,
  })
  const close = () => { setOpen(false); setCopied(false) }
  const handleCopy = () => {
    void copyDiagnostics(diagnostics).then((ok) => {
      if (!ok) return
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <div className="min-w-0" data-sync-attention={severity}>
      {/* Expanded, the words are visible: the tooltip carries only a detail they do not say. */}
      <Tooltip label={compact ? name : detail ?? text} disabled={open || (!compact && !detail)} side={compact ? 'right' : 'top'}>
        <button
          ref={anchor}
          type="button"
          onClick={() => {
            if (s.state === 'restricted') return window.dispatchEvent(new Event(ENROLMENT_EVENT))
            setCopied(false)
            setOpen((v) => !v)
          }}
          aria-label={name}
          aria-haspopup={s.state === 'restricted' ? undefined : 'dialog'}
          aria-expanded={open || undefined}
          data-sync-status={s.state}
          data-sync-popover-capable="1"
          // The brand line's slot (sidebar-brand-and-row-grid D1): the same height, so the footer does not move.
          className={`touch-target mt-1 flex h-6 w-full min-w-0 items-center gap-1.5 rounded-control text-meta hover:bg-sunken dark:hover:bg-raised ${compact ? 'justify-center' : 'px-1.5'}`}
        >
          <Icon name={look.icon} size={14} className={`${look.tone}${s.retrying ? ' animate-pulse motion-reduce:animate-none' : ''}`} />
          {!compact && <span className={`min-w-0 truncate ${look.words}`}>{text}</span>}
        </button>
      </Tooltip>
      <Popover open={open} onClose={close} anchor={anchor} label={text} side="top" align="start" width="sm:w-80" className="p-3">
        <div className="space-y-3" data-sync-popover>
          {detail && <p className="select-text break-words text-body text-strong" data-sync-popover-detail>{detail}</p>}
          <pre className="max-h-40 overflow-auto rounded-control border border-soft bg-sunken p-2 font-mono text-meta text-muted whitespace-pre-wrap break-words select-text" data-sync-popover-diagnostics>{diagnostics}</pre>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" icon={copied ? 'check' : 'copy'} onClick={handleCopy} data-sync-copy>{copied ? t('Copied') : t('Copy')}</Button>
            <Button variant="secondary" size="sm" icon="rotate-ccw" onClick={() => requestSync(0)} data-sync-retry>{t('Retry')}</Button>
            <Button variant="primary" size="sm" onClick={close} data-sync-close>{t('Close')}</Button>
          </div>
        </div>
      </Popover>
      {/* Announced once when the sync starts failing (a fixed sentence, so a changed detail does not repeat it). */}
      {failed && <span role="alert" className="sr-only">{text}</span>}
    </div>
  )
}
