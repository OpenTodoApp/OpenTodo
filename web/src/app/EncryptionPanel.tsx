import { type FormEvent, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { Button, Dialog, StatusIndicator, useCopy } from '../ui'
import { Field, Input } from '../ui'
import { Checkbox } from '../ui'
import { ConfirmDialog } from '../ui'
import { Notice } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { MIN_PASSPHRASE_LENGTH } from '../lib/crypto'
import { formatInstant } from '../lib/dates'
import {
  changePassphrase, commitEnable, disableEncryption, disableWithoutKey, lock, prepareEnable, purgeHistory,
  resetPassphrase, reuploadKeyRecord, useEncryption, type EncryptionSnapshot, type PreparedEnable,
} from '../lib/e2ee'
import { startMigration } from '../lib/e2eeSync'
import { FileMigrationPaused, runFileMigration, waitForUploads } from '../lib/attachments'
import { requestSync } from '../lib/sync'
import { t, msg } from '../lib/i18n'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { useAction } from '../lib/useAction'
import { encryptionMessage, LostKeysConfirm } from './encryptionShared'
// Loaded with the Encryption page only (routines-ai-step: Run my routines on this device).
const OlderVersionsDialog = lazy(() => import('./OlderVersionsDialog').then((m) => ({ default: m.OlderVersionsDialog })))
const RoutinesDeviceSettings = lazy(() => import('./routines/RoutinesDevice').then((m) => ({ default: m.RoutinesDeviceSettings })))

// Settings → End-to-end encryption (OpenSpec `e2ee`, task 4.1). The pure
// EncryptionView renders every state from props (tested with static markup);
// EncryptionPanel holds the flow. Passphrases and recovery keys live in
// component state only, never in storage, and never reach the server.

/** What the server and integrations still see, shown before enabling (design D2). */
export const PLAINTEXT_FIELDS = msg('due dates, priority, completion and deletion times, ordering, project and parent links, project colours, archived state, label assignments and counts')
export const ENCRYPTED_FIELDS = msg('task titles, descriptions and calendar extras, project, label, section and saved-view names, saved-view queries and your comments')

export type Mode =
  | { kind: 'idle' }
  | { kind: 'passphrase' }
  | { kind: 'recovery'; recoveryKey: string; acknowledged: boolean }
  | { kind: 'change' }
  | { kind: 'reset' }
  | { kind: 'newRecovery'; recoveryKey: string }
  | { kind: 'confirmPurge' }
  | { kind: 'confirmDisable' }
  | { kind: 'confirmLost' }
  | { kind: 'older' }
  | { kind: 'confirmReupload' }

export interface EncryptionViewProps {
  state: EncryptionSnapshot
  mode: Mode
  busy: boolean
  error: string | null
  notice: string | null
  onMode: (m: Mode) => void
  onSubmitPassphrase: (passphrase: string, confirm: string) => void
  /** The recovery key shown is on the clipboard. */
  copied?: boolean
  onCopy: () => void
  onDownload: () => void
  onAcknowledge: (v: boolean) => void
  onEnable: () => void
  onChange: (current: string, next: string, confirm: string) => void
  onReset: (recoveryKey: string, next: string, confirm: string) => void
  onPurge: () => void
  onLock: () => void
  onDisable: () => void
  onLost: () => void
  /** The server serves an older key record (e2ee-rollback D6): replace it with this device's. */
  onReuploadRecord?: () => void
  /** "Run my routines on this device" (routines-ai-step D7), shown while encryption is on. */
  routines?: ReactNode
}

function PassphraseFields({ prefix }: { prefix: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t('New passphrase')} description={t('At least {MIN_PASSPHRASE_LENGTH} characters.', { MIN_PASSPHRASE_LENGTH })}>
        <Input type="password" name={`${prefix}-new`} autoComplete="new-password" minLength={MIN_PASSPHRASE_LENGTH} required />
      </Field>
      <Field label={t('Repeat it')}>
        <Input type="password" name={`${prefix}-confirm`} autoComplete="new-password" minLength={MIN_PASSPHRASE_LENGTH} required />
      </Field>
    </div>
  )
}

const field = (e: FormEvent<HTMLFormElement>, name: string) => (e.currentTarget.elements.namedItem(name) as HTMLInputElement | null)?.value ?? ''

function RecoveryKeyBox(p: { recoveryKey: string; copied: boolean; onCopy: () => void; onDownload: () => void }) {
  return (
    <div className="space-y-2">
      <p className="text-body text-default">{t('Your recovery key. It is shown once; store it somewhere safe and separate from this device (a password manager or paper):')}</p>
      <code className="block select-all rounded-control border border-input bg-sunken p-3 font-mono text-body break-all text-default" data-recovery-key>{p.recoveryKey}</code>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={p.copied ? 'check' : 'copy'} onClick={p.onCopy}>{p.copied ? t('Copied') : t('Copy recovery key')}</Button>
        <Button variant="secondary" icon="download" onClick={p.onDownload}>{t('Download as text')}</Button>
      </div>
    </div>
  )
}

/** Closes an inline form on Escape and moves focus into its first field when it opens. */
function InlineForm({ onCancel, onSubmit, children }: { onCancel: () => void; onSubmit: (e: FormEvent<HTMLFormElement>) => void; children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLInputElement>('input:not([type="hidden"])')?.focus() }, [])
  return (
    <form ref={ref} className="space-y-3 py-3" onSubmit={(e) => { e.preventDefault(); onSubmit(e) }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}>
      {children}
    </form>
  )
}

export function EncryptionView(p: EncryptionViewProps) {
  const { state, mode } = p
  const progress = state.migration
  const idle = () => p.onMode({ kind: 'idle' })
  const status = state.enabled ? (state.unlocked ? 'on' : 'locked') : 'off'
  return (
    <SettingsSection {...cardCopy('e2ee')}>
      {p.error && <Notice tone="danger">{p.error}</Notice>}
      {p.notice && <Notice tone="success">{p.notice}</Notice>}
      {/* Older versions the server sent and this device refused (e2ee-rollback D4, D6). */}
      {state.olderRecord && state.olderRecordDetail && (
        <Notice tone="warning" action={p.onReuploadRecord && <Button variant="secondary" size="sm" disabled={p.busy} onClick={() => p.onMode({ kind: 'confirmReupload' })}>{t('Upload this device’s key record')}</Button>}>
          {t('The server sent an older encryption key record (version {served}, {servedDate}) than this device’s (version {mine}, {mineDate}). This device kept its own.', {
            served: state.olderRecordDetail.served.version, servedDate: formatInstant(state.olderRecordDetail.served.createdAt, 'date'),
            mine: state.olderRecordDetail.mine.version, mineDate: formatInstant(state.olderRecordDetail.mine.createdAt, 'date'),
          })}
        </Notice>
      )}
      {mode.kind === 'confirmReupload' && state.olderRecordDetail && p.onReuploadRecord && (
        <ConfirmDialog title={t('Upload this device’s key record?')} confirmLabel={t('Upload this device’s key record')} onCancel={idle} onConfirm={p.onReuploadRecord}
          consequence={t('It replaces the key record on the server with this device’s, as version {next}. Other devices keep working and adopt it. If this device missed a passphrase change made elsewhere, its older passphrase is the one that works again.', { next: state.olderRecordDetail.served.version + 1 })} />
      )}
      {!!state.olderVersions && (
        <Notice tone="warning" action={<Button variant="secondary" size="sm" onClick={() => p.onMode({ kind: 'older' })}>{t('Details')}</Button>}>
          {t('The server sent older versions of {n, plural, one {# item} other {# items}}. This device kept its own.', { n: state.olderVersions })}
        </Notice>
      )}
      {mode.kind === 'older' && <Suspense fallback={null}><OlderVersionsDialog onClose={idle} /></Suspense>}
      {progress && (
        <Notice>
          {t('{mode, select, encrypt {Encrypting} other {Decrypting}} your {what, select, files {files: {done} of {total} files} other {data: {done} of {total}}}…', { mode: progress.mode, what: progress.files ? 'files' : 'data', done: progress.done, total: progress.total })}
          <progress className="ms-2 align-middle" max={Math.max(progress.total, 1)} value={progress.done} />
        </Notice>
      )}

      <SettingRow {...rowCopy('e2ee', 'status')} status={
        <span className="flex flex-wrap items-center gap-2" data-testid="e2ee-status">
          <StatusIndicator tone={status === 'on' ? 'ok' : status === 'locked' ? 'warn' : 'off'}>
            {status === 'on' ? t('On') : status === 'locked' ? t('Locked on this device') : t('Off')}
          </StatusIndicator>
          {state.enabled && <span className="text-muted">{state.unlocked ? t('Unlocked on this device · key version {version}', { version: state.keyVersion }) : t('This device is locked · key version {version}', { version: state.keyVersion })}</span>}
        </span>
      } control={!state.enabled && mode.kind === 'idle' && (
        <Button variant="primary" onClick={() => p.onMode({ kind: 'passphrase' })}>{t('Set up encryption')}</Button>
      )} />

      {!state.enabled && mode.kind === 'idle' && (
        <p className="py-3 text-meta text-muted">
          {t('Still visible to the server: {PLAINTEXT_FIELDS}. Shared projects are not encrypted, and new projects cannot be shared while encryption is on.', { PLAINTEXT_FIELDS: t(PLAINTEXT_FIELDS) })}
          {' '}{t('Your name, email and profile picture are account data and are never encrypted.')}
        </p>
      )}

      {mode.kind === 'passphrase' && (
        <InlineForm onCancel={idle} onSubmit={(e) => p.onSubmitPassphrase(field(e, 'enable-new'), field(e, 'enable-confirm'))}>
          <p className="text-meta text-muted">{t('Choose a passphrase you will enter once on each device. Long and memorable beats short and complex.')}</p>
          <PassphraseFields prefix="enable" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={idle}>{t('Cancel')}</Button>
            <Button variant="primary" type="submit" busy={p.busy}>{p.busy ? t('Deriving keys…') : t('Next')}</Button>
          </div>
        </InlineForm>
      )}

      {mode.kind === 'recovery' && (
        <div className="space-y-3 py-3">
          <RecoveryKeyBox recoveryKey={mode.recoveryKey} copied={!!p.copied} onCopy={p.onCopy} onDownload={p.onDownload} />
          <Checkbox checked={mode.acknowledged} onChange={(e) => p.onAcknowledge(e.target.checked)}
            label={t('I saved the recovery key. I understand that if I lose both my passphrase and the recovery key, my encrypted content cannot be recovered by anyone, including the server owner.')} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={idle}>{t('Cancel')}</Button>
            <Button variant="primary" disabled={!mode.acknowledged || p.busy} onClick={p.onEnable}>{p.busy ? t('Turning on…') : t('Turn on encryption')}</Button>
          </div>
        </div>
      )}

      {state.enabled && (mode.kind === 'idle' || mode.kind === 'confirmPurge' || mode.kind === 'confirmDisable' || mode.kind === 'confirmLost') && (
        <>
          <p className="py-3 text-meta text-muted">
            {t('Encrypted: {ENCRYPTED_FIELDS}. Visible to the server: {PLAINTEXT_FIELDS}. Keep your recovery key safe: without it and your passphrase, encrypted content is lost.', { ENCRYPTED_FIELDS: t(ENCRYPTED_FIELDS), PLAINTEXT_FIELDS: t(PLAINTEXT_FIELDS) })}
          </p>
          {state.unlocked && (
            <SettingRow {...rowCopy('e2ee', 'passphrase')}
              control={<Button variant="secondary" onClick={() => p.onMode({ kind: 'change' })}>{t('Change passphrase')}</Button>} />
          )}
          <SettingRow {...rowCopy('e2ee', 'forgot')}
            control={<Button variant="secondary" onClick={() => p.onMode({ kind: 'reset' })}>{t('Reset passphrase with recovery key')}</Button>} />
          <SettingRow {...rowCopy('e2ee', 'history')}
            control={<Button variant="secondary" onClick={() => p.onMode({ kind: 'confirmPurge' })}>{t('Purge plaintext history')}</Button>} />
          {state.unlocked && (
            <SettingRow {...rowCopy('e2ee', 'device')}
              control={<Button variant="secondary" icon="lock" onClick={p.onLock}>{t('Lock this device')}</Button>} />
          )}
          {state.unlocked ? (
            <SettingRow {...rowCopy('e2ee', 'off')}
              control={<Button variant="danger" onClick={() => p.onMode({ kind: 'confirmDisable' })}>{t('Turn off encryption')}</Button>} />
          ) : (
            <SettingRow {...rowCopy('e2ee', 'lost')}
              control={<Button variant="danger" onClick={() => p.onMode({ kind: 'confirmLost' })}>{t('I lost my passphrase and recovery key')}</Button>} />
          )}
          {p.routines}
        </>
      )}

      {mode.kind === 'change' && (
        <InlineForm onCancel={idle} onSubmit={(e) => p.onChange(field(e, 'current'), field(e, 'change-new'), field(e, 'change-confirm'))}>
          <p className="text-meta text-muted">{t('Your content is not re-encrypted; other devices keep working. New devices use the new passphrase.')}</p>
          <Field label={t('Current passphrase')}><Input type="password" name="current" autoComplete="current-password" required /></Field>
          <PassphraseFields prefix="change" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={idle}>{t('Cancel')}</Button>
            <Button variant="primary" type="submit" busy={p.busy}>{p.busy ? t('Saving…') : t('Change passphrase')}</Button>
          </div>
        </InlineForm>
      )}

      {mode.kind === 'reset' && (
        <InlineForm onCancel={idle} onSubmit={(e) => p.onReset(field(e, 'recovery'), field(e, 'reset-new'), field(e, 'reset-confirm'))}>
          <p className="text-meta text-muted">{t('Forgot the passphrase? Your recovery key sets a new one and is then replaced by a new recovery key.')}</p>
          <Field label={t('Recovery key')}><Input className="font-mono" name="recovery" autoComplete="off" spellCheck={false} required /></Field>
          <PassphraseFields prefix="reset" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={idle}>{t('Cancel')}</Button>
            <Button variant="primary" type="submit" busy={p.busy}>{p.busy ? t('Checking…') : t('Reset passphrase')}</Button>
          </div>
        </InlineForm>
      )}

      {mode.kind === 'newRecovery' && (
        <div className="space-y-3 py-3">
          <Notice tone="success">{t('Passphrase reset. Your old recovery key no longer works.')}</Notice>
          <RecoveryKeyBox recoveryKey={mode.recoveryKey} copied={!!p.copied} onCopy={p.onCopy} onDownload={p.onDownload} />
          <div className="flex justify-end"><Button variant="primary" onClick={idle}>{t('I saved it')}</Button></div>
        </div>
      )}

      {mode.kind === 'confirmPurge' && (
        <ConfirmDialog title={t('Purge plaintext history?')} confirmLabel={p.busy ? t('Purging…') : t('Purge history')} onCancel={idle} onConfirm={p.onPurge}
          consequence={t('Deletes earlier (superseded) versions of your titles, descriptions and names from the server\'s history, including any plaintext from before encryption was on. Revision history for those fields is gone afterwards. Backups made before now, and copies of the database, may still contain plaintext: delete them if that matters to you.')} />
      )}

      {mode.kind === 'confirmDisable' && (
        <ConfirmDialog title={t('Turn off encryption?')} confirmLabel={p.busy ? t('Turning off…') : t('Turn off encryption')} onCancel={idle} onConfirm={p.onDisable}
          consequence={t('Your content is decrypted on this device and synced in plaintext again; the key record is deleted from the server. You will be asked to confirm your password.')} />
      )}

      {mode.kind === 'confirmLost' && (
        <Dialog title={t('Lost both keys')} onClose={idle} dismissable={false} role="alertdialog">
          <LostKeysConfirm busy={p.busy} onConfirm={p.onLost} onCancel={idle} />
        </Dialog>
      )}
    </SettingsSection>
  )
}

function download(text: string) {
  const blob = new Blob([`${t('OpenTodo recovery key')}\n\n${text}\n\n${t('Keep it secret. With it, anyone who can sign in to your account can read your encrypted tasks.')}\n`], { type: 'text/plain' })
  void import('../lib/saveFile').then((m) => m.saveFile(blob, 'opentodo-recovery-key.txt'))
}

export function EncryptionPanel() {
  const state = useEncryption()
  const [mode, setMode] = useState<Mode>({ kind: 'idle' })
  const [notice, setNotice] = useState<string | null>(null)
  const { busy, error, setError, run } = useAction({ describe: encryptionMessage, onStart: () => setNotice(null) })
  const [prepared, setPrepared] = useState<PreparedEnable | null>(null)
  // Only whether the copy worked: the key itself stays in `mode` (no copy target).
  const recoveryCopy = useCopy()
  // Bumped by every step the user picks (Cancel included): a key derivation that
  // settles after it is dropped instead of showing its recovery key.
  const step = useRef(0)

  const checkNew = (next: string, confirm: string) => {
    if (next.length < MIN_PASSPHRASE_LENGTH) throw new Error(t('The passphrase needs at least {n} characters.', { n: MIN_PASSPHRASE_LENGTH }))
    if (next !== confirm) throw new Error(t('The two passphrases do not match.'))
  }
  const recoveryText = mode.kind === 'recovery' || mode.kind === 'newRecovery' ? mode.recoveryKey : ''

  return (
    <EncryptionView
      state={state} mode={mode} busy={busy} error={error} notice={notice} copied={recoveryCopy.copied} routines={<Suspense fallback={null}><RoutinesDeviceSettings /></Suspense>}
      onMode={(m) => {
        step.current++
        // Leaving the recovery step forgets the key material prepared for it.
        setPrepared(null)
        recoveryCopy.reset()
        setError(null)
        setMode(m)
      }}
      onSubmitPassphrase={(next, confirm) => void run(async () => {
        checkNew(next, confirm)
        const mine = ++step.current
        const prep = await prepareEnable(next)
        if (mine !== step.current) return
        setPrepared(prep)
        recoveryCopy.reset()
        setMode({ kind: 'recovery', recoveryKey: prep.recoveryKey, acknowledged: false })
      })}
      // "Copied" only once the key is really on the clipboard (issue 525).
      onCopy={() => void recoveryCopy.copy(recoveryText)}
      onDownload={() => download(recoveryText)}
      onAcknowledge={(v) => mode.kind === 'recovery' && setMode({ ...mode, acknowledged: v })}
      onEnable={() => void run(async () => {
        if (!prepared) throw new Error(t('Start again: choose a passphrase.'))
        const { digestDisabled, issueConnectionsStopped } = await commitEnable(prepared)
        // The weekly email digest would carry task titles: the server turned it off (stats-and-review).
        // Issue polls would write issue text in plaintext: the server stopped the connections (issue-import D11).
        const digestNote = (digestDisabled ? ` ${t('Your weekly email digest was turned off, because it would contain your task titles.')}` : '')
          + (issueConnectionsStopped.length ? ` ${t('Your issue connections were stopped, because their polls would write issue text unencrypted: {names}.', { names: issueConnectionsStopped.join(', ') })}` : '')
        setPrepared(null)
        setMode({ kind: 'idle' })
        await startMigration('encrypt')
        requestSync(0)
        // Then the files (OpenSpec attachments D8): each is re-uploaded encrypted.
        try {
          await runFileMigration('encrypt')
        } catch (err) {
          if (!(err instanceof FileMigrationPaused)) throw err
          setNotice(t('Encryption is on. Your content was re-written as ciphertext; your files continue encrypting when you are online.') + digestNote)
          return
        }
        setNotice(t('Encryption is on. Your content was re-written as ciphertext and is being uploaded.') + digestNote)
      })}
      onChange={(current, next, confirm) => void run(async () => {
        checkNew(next, confirm)
        await changePassphrase(current, next)
        setMode({ kind: 'idle' })
        setNotice(t('Passphrase changed. Use the new one on new devices.'))
      })}
      onReset={(recovery, next, confirm) => void run(async () => {
        checkNew(next, confirm)
        const { recoveryKey } = await resetPassphrase(recovery, next)
        recoveryCopy.reset()
        setMode({ kind: 'newRecovery', recoveryKey })
        requestSync(0)
      })}
      onPurge={() => void run(async () => {
        const res = await purgeHistory()
        setMode({ kind: 'idle' })
        setNotice(`${t('{n, plural, one {# earlier version deleted.} other {# earlier versions deleted.}}', { n: res.purged })} ${res.notice}`)
      })}
      onLock={() => void run(async () => {
        await lock()
      })}
      // Only an unlocked device can seal the record it uploads (e2ee-rollback D9).
      onReuploadRecord={state.unlocked ? () => void run(async () => {
        await reuploadKeyRecord()
        setMode({ kind: 'idle' })
      }) : undefined}
      onDisable={() => void run(async () => {
        // Files first, while the key record still exists: each is re-uploaded
        // decrypted, and the record goes only once the last one is stored (D8).
        try {
          await runFileMigration('decrypt')
        } catch (err) {
          if (err instanceof FileMigrationPaused) throw new Error(t('Your files need a connection to be decrypted. Encryption stays on; try again when you are online.'))
          throw err
        }
        if (!(await waitForUploads())) throw new Error(t('Some decrypted files have not finished uploading. Encryption stays on until they have; try again in a moment.'))
        await disableEncryption()
        setMode({ kind: 'idle' })
        await startMigration('decrypt')
        requestSync(0)
        setNotice(t('Encryption is off. Your content is being uploaded in plaintext again.'))
      })}
      onLost={() => void run(async () => {
        await disableWithoutKey()
        setMode({ kind: 'idle' })
        requestSync(0)
        setNotice(t('Encryption is off. Encrypted content that cannot be decrypted is moved to the Trash as it syncs.'))
      })}
    />
  )
}
