import { useEffect, useRef, useState, type RefObject } from 'react'
import { copyText } from '../lib/clipboard'
import { t } from '../lib/i18n'
import { requestSync } from '../lib/sync'
import type { SyncState } from '../lib/types'
import { Button, Popover } from '../ui'
import type { ShownStatus } from './SyncStatus'

/** Pure diagnostic text copied from the sync details popover, suitable for bug reports and AI assistants. */
function formatSyncDiagnostics(info: {
  label: string
  state: SyncState
  pending: number
  lastSyncedAt: number | null
  online: boolean
  origin: string
}): string {
  const lines = [
    `Status: ${info.label} (${info.state})`,
    `Pending changes: ${info.pending}`,
    `Last synced: ${info.lastSyncedAt ? new Date(info.lastSyncedAt).toISOString() : 'never'}`,
    `Online: ${info.online ? 'yes' : 'no'}`,
    ...(info.origin ? [`Server: ${info.origin}`] : []),
  ]
  return lines.join('\n')
}

export default function SyncDetails({ anchor, text, detail, status: s, close }: {
  anchor: RefObject<HTMLButtonElement | null>
  text: string
  detail: string | null
  status: ShownStatus
  close: () => void
}) {
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current) }, [])
  const diagnostics = formatSyncDiagnostics({
    label: text,
    state: s.state,
    pending: s.pending,
    lastSyncedAt: s.lastSyncedAt,
    online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    origin: typeof location === 'undefined' ? '' : location.origin,
  })
  const handleCopy = () => {
    void copyText(diagnostics).then(() => {
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    }).catch(() => setCopied(false))
  }
  return (
    <Popover open onClose={close} anchor={anchor} label={text} side="top" align="start" width="sm:w-80" className="p-3">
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
  )
}
