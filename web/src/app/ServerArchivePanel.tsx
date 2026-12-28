// The whole server as one backup archive, the format `opentodo restore` reads.
// Settings → Server → Download your data (OpenSpec `multi-tenant-host`, "Owners
// can take their data away"): on a hosted service, so moving to a self-hosted
// server takes one download. Settings → Server → Backups → Download a backup
// (OpenSpec `backups`, "Download a backup from the browser"): on a self-hosted
// server, encrypted with the backup passphrase when there is one.
import { useEffect, useState } from 'react'
import { api, ApiError, isNetworkError } from '../lib/api'
import { useOnline } from '../lib/online'
import { Button, ErrorText, Notice, SettingRow, SettingsSection, StatusIndicator } from '../ui'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import { messageOf } from '../lib/errorText'
import { useAction } from '../lib/useAction'

type ArchiveCard = 'server-archive' | 'backup-download'

export function ServerArchiveView({ card = 'server-archive', encrypted, online, busy, error, onDownload }: {
  card?: ArchiveCard
  /** A self-hosted server's download: whether the backup passphrase encrypts it (undefined while unknown, and on a host). */
  encrypted?: boolean
  online: boolean
  busy: boolean
  error: string | null
  onDownload: () => void
}) {
  const status = encrypted === undefined ? undefined
    : encrypted ? <StatusIndicator tone="ok" icon="lock">{t('Encrypted with your passphrase')}</StatusIndicator> : t('Not encrypted')
  return (
    <SettingsSection {...cardCopy(card)} testId={card}>
      {!online && <div className="pb-3"><Notice>{noticeCopy(card, 'offline')}</Notice></div>}
      <SettingRow {...rowCopy(card, 'archive')} status={status}
        control={<Button size="sm" disabled={!online} busy={busy} onClick={onDownload}>{t('Download archive')}</Button>} />
      {error && <ErrorText className="pt-2">{error}</ErrorText>}
    </SettingsSection>
  )
}

export function archiveErrorMessage(err: unknown): string {
  if (isNetworkError(err)) return t('Your server cannot be reached. Try again when you are online.')
  if (err instanceof ApiError && err.code === 'reauth_required') return t('Confirm your password, then download again.')
  return messageOf(err)
}

export function ServerArchivePanel({ card = 'server-archive' }: { card?: ArchiveCard }) {
  const online = useOnline()
  const { busy, error, run } = useAction({ describe: archiveErrorMessage })
  const [encrypted, setEncrypted] = useState<boolean | undefined>(undefined)
  useEffect(() => {
    if (card !== 'backup-download' || !online) return
    let live = true
    api.backupStatus().then((s) => { if (live) setEncrypted(s.encrypted) }, () => {})
    return () => { live = false }
  }, [card, online])
  const download = () => run(async () => {
    const { blob, filename } = await api.downloadServerArchive()
    await (await import('../lib/saveFile')).saveFile(blob, filename)
  })
  return <ServerArchiveView card={card} encrypted={encrypted} online={online} busy={busy} error={error} onDownload={() => void download()} />
}
