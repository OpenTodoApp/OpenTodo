// Settings → Data: export, import and sync status (OpenSpec settings-navigation; settings-redesign D3).
import { useEffect, useState } from 'react'
import { useSettingsPending } from './settingsPending'
import { keysOf } from '../lib/shortcuts'
import { formatBytes, refreshLimits, useAttachmentLimits } from '../lib/attachments'
import { useSyncStatus } from '../lib/sync'
import { useEncryption } from '../lib/e2ee'
import { useOnline } from '../lib/online'
import type { ReadableKind } from '../lib/readableExport'
import { DEMO_RESTRICTED_NOTE } from '../lib/demo'
import type { AttachmentLimits, SyncState } from '../lib/types'
import { Button, ConfirmDialog, LinkButton, StatusIndicator, toneForHue, Kbd } from '../ui'
import { Notice } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import type { HueName } from '../ui'
import { followLink } from './settingsLinks'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { cardCopy, rowCopy, SETTINGS_COPY } from '../lib/settingsCopy'

const SYNC: Record<SyncState, { label: string; hue: HueName }> = {
  idle: { get label() { return t('Up to date') }, hue: 'green' },
  syncing: { get label() { return t('Syncing') }, hue: 'blue' },
  reseeding: { get label() { return t('Reloading') }, hue: 'blue' },
  offline: { get label() { return t('Offline') }, hue: 'slate' },
  error: { get label() { return t('Error') }, hue: 'red' },
  unauthenticated: { get label() { return t('Signed out') }, hue: 'orange' },
  restricted: { get label() { return t('Restricted') }, hue: 'orange' },
  locked: { get label() { return t('Locked') }, hue: 'orange' },
  limited: { get label() { return t('Slowed down') }, hue: 'orange' },
}

export interface SyncSummary {
  state: SyncState
  pending: number
  lastSyncedAt: number | null
  error: string | null
  /** Whether live updates are connected; Settings is where a healthy sync is read now (sync-indicator-attention D3). */
  live?: boolean
}

/** Pure rendering of Settings → Data; `sync` comes from the live sync status. */
/** "230 MB of 1 GB used", "12 MB used (no total)". */
export function usageText(l: AttachmentLimits): string {
  return l.quota_bytes > 0 ? t('{used} of {total} used', { used: formatBytes(l.used_bytes), total: formatBytes(l.quota_bytes) }) : t('{used} used (no total)', { used: formatBytes(l.used_bytes) })
}

/** What the readable copy needs to know about this device (OpenSpec change readable-export, design D4). */
export interface ReadableState {
  encrypted: boolean
  unlocked: boolean
  offline: boolean
}

const PLAIN_ONLINE: ReadableState = { encrypted: false, unlocked: false, offline: false }

/**
 * Settings → Data → Readable copy: JSON (encrypted accounts, whose export is
 * ciphertext) and CSV of tasks and notes, built on this device. On an encrypted
 * account each file is confirmed first: it is not encrypted.
 */
export function ReadableCopyRow({ encrypted, unlocked, offline }: ReadableState) {
  const [asking, setAsking] = useState<ReadableKind | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const locked = encrypted && !unlocked
  const download = async (kind: ReadableKind) => {
    setNote(null)
    try {
      const { downloadReadable } = await import('../lib/readableExport')
      const { result, missing, unsynced, untitled } = await downloadReadable(kind, { encrypted })
      if (result !== 'saved') return
      const lines = [
        missing ? t('{n, plural, one {# value could not be read on this device and was left out.} other {# values could not be read on this device and were left out.}}', { n: missing }) : '',
        untitled ? t('{n, plural, one {# task without a title was left out.} other {# tasks without a title were left out.}}', { n: untitled }) : '',
        unsynced ? t('{n, plural, one {# item on this device is not on the server yet and is not in the file. Sync first.} other {# items on this device are not on the server yet and are not in the file. Sync first.}}', { n: unsynced }) : '',
      ].filter(Boolean)
      if (lines.length) setNote(lines.join(' '))
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err))
    }
  }
  const pick = (kind: ReadableKind) => (encrypted ? setAsking(kind) : download(kind))
  const disabled = offline || locked
  return (
    <>
      <SettingRow {...rowCopy('data', 'readable', { variant: encrypted ? 'encrypted' : 'plain' })}
        status={offline ? <span className="text-muted">{t('Needs a connection.')}</span> : locked ? <span className="text-muted">{t('Unlock this device first.')}</span> : undefined}
        control={(
          <span className="flex flex-wrap gap-2" data-testid="readable-copy">
            {encrypted && <Button size="sm" variant="secondary" icon="download" disabled={disabled} onClick={() => pick('json')}>{t('JSON')}</Button>}
            <Button size="sm" variant="secondary" icon="download" disabled={disabled} onClick={() => pick('tasks')}>{t('Tasks (CSV)')}</Button>
            <Button size="sm" variant="secondary" icon="download" disabled={disabled} onClick={() => pick('notes')}>{t('Notes (CSV)')}</Button>
          </span>
        )} />
      {note && <div className="pb-3"><Notice tone="warning">{note}</Notice></div>}
      {asking && (
        <ConfirmDialog tone="default" title={t('Download an unencrypted file?')} confirmLabel={t('Download')}
          consequence={t('This file is not encrypted. Anyone who has it can read your tasks and notes.')}
          onConfirm={() => download(asking)} onCancel={() => setAsking(null)} />
      )}
    </>
  )
}

export function YourDataView({ demo, isOwner, sync, attachments = null, readable = PLAIN_ONLINE }: { demo: boolean; isOwner: boolean; sync: SyncSummary; attachments?: AttachmentLimits | null; readable?: ReadableState }) {
  const dt = useDateTimeFormat()
  const s = SYNC[sync.state] ?? { label: sync.state, hue: 'slate' as HueName }
  // While it syncs, whether changes arrive within seconds or on the 30-second check (offline-first-sync "Sync triggers and status").
  const live = sync.live === undefined || (sync.state !== 'idle' && sync.state !== 'syncing') ? null
    : sync.live ? t('Live updates connected') : t('Live updates disconnected; checking every 30 s')
  return (
    <SettingsSection {...cardCopy('data')} testId="data-panel">
      <SettingRow {...rowCopy('data', 'export')}
        control={(
          <>
            <LinkButton size="sm" icon="download" href="/api/v1/export" download="opentodo-export.json">{t('Download export (JSON)')}</LinkButton>
            {!demo && attachments && (attachments.enabled || attachments.used_bytes > 0) && (
              <LinkButton size="sm" icon="paperclip" href="/api/v1/export?format=zip" download="opentodo-export.zip">{t('Download export with files (ZIP)')}</LinkButton>
            )}
          </>
        )} />
      <ReadableCopyRow {...readable} />
      {!demo && attachments && (attachments.enabled || attachments.used_bytes > 0) && (
        <SettingRow {...rowCopy('data', 'attachments', { variant: attachments.enabled ? 'on' : 'off', values: { bytes: formatBytes(attachments.max_file_bytes) } })}
          status={<span data-testid="attachment-usage">{usageText(attachments)}</span>} />
      )}
      <SettingRow label={rowCopy('data', 'import').label}
        description={<>{t.rich(SETTINGS_COPY.data.rows.import.description, { kbd: <Kbd hint k={keysOf('go.import')} /> })}</>}
        status={demo ? <span id="demo-import-note" className="text-muted">{t('Import: {note}', { note: t(DEMO_RESTRICTED_NOTE) })}</span> : undefined}
        control={demo
          ? <Button size="sm" disabled aria-describedby="demo-import-note">{t('Import data')}</Button>
          : <LinkButton size="sm" icon="upload" href="/settings/import" onClick={(e) => followLink(e, { view: 'import' })}>{t('Import data')}</LinkButton>} />
      <SettingRow {...rowCopy('data', 'sync')}
        status={(
          // The badge on its own line: its word changes while syncing and must not rewrap the sentence (motion-polish D2).
          <span className="flex flex-col items-start gap-1" data-testid="sync-summary">
            <StatusIndicator tone={toneForHue(s.hue)}>{s.label}</StatusIndicator>
            <span className="text-muted">
              {sync.pending ? t('{n, plural, one {# change waiting to upload.} other {# changes waiting to upload.}}', { n: sync.pending }) : t('No changes waiting.')}
              {sync.lastSyncedAt ? ` ${t('Last synced {instant}.', { instant: dt.formatInstant(sync.lastSyncedAt, 'datetime') })}` : ''}
              {/* Its own line in the muted text, so the badge stays one short word (sync-indicator-attention D3). */}
              {live && <span className="block" data-testid="sync-live">{live}</span>}
            </span>
          </span>
        )} />
      {sync.error && sync.state === 'error' && <div className="py-3"><Notice tone="danger">{sync.error}</Notice></div>}
      {isOwner && (
        <SettingRow {...rowCopy('data', 'backups')}
          status={(
            <span data-testid="backups-link">
              {t.rich('Backups of the whole server are under <a>Settings → Server</a>.', { a: (chunks) => <a className="text-accent underline" href="/settings/server/backups" onClick={(e) => followLink(e, { view: 'settings', section: 'server', page: 'backups' })}>{chunks}</a> })}
            </span>
          )} />
      )}
    </SettingsSection>
  )
}

export function YourDataSection({ demo, isOwner }: { demo: boolean; isOwner: boolean }) {
  const sync = useSyncStatus()
  const attachments = useAttachmentLimits()
  const { enabled, unlocked } = useEncryption()
  const online = useOnline()
  // The export row gains its attachments button from the server's answer: the section waits for it (motion-polish D3).
  const [refreshed, setRefreshed] = useState(false)
  useEffect(() => { void refreshLimits().finally(() => setRefreshed(true)) }, [])
  useSettingsPending(!refreshed)
  return <YourDataView demo={demo} isOwner={isOwner} sync={sync} attachments={attachments} readable={{ encrypted: enabled, unlocked, offline: !online }} />
}
