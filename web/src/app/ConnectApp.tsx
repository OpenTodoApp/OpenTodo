// "Connect an app" in Settings → Sessions (OpenSpec change companion-setup, design D2): this server's
// address as text with Copy and as a QR code, for a companion such as OpenTodoFamily started on its
// own. Nothing is created or sent: the address is all the app learns, and it signs in as usual.
import { Suspense, useState } from 'react'
import { lazy } from '../lib/lazy'
import { Button, Dialog, SettingRow, useCopy } from '../ui'
import { rowCopy } from '../lib/settingsCopy'
import { t } from '../lib/i18n'

const QrCode = lazy(() => import('./QrCode').then((m) => ({ default: m.QrCode })))

/** `address` is the one this page was opened at: the one an app on the same network reaches too. */
export function ConnectAppRow({ address = window.location.origin }: { address?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <SettingRow {...rowCopy('session', 'connect')}
        control={<Button variant="secondary" icon="qr-code" onClick={() => setOpen(true)} data-connect-app-open>{t('Show code')}</Button>} />
      {open && <ConnectAppDialog address={address} onClose={() => setOpen(false)} />}
    </>
  )
}

export function ConnectAppDialog({ address, onClose }: { address: string; onClose: () => void }) {
  const { copy, copied } = useCopy()
  return (
    <Dialog title={t('Connect an app')} onClose={onClose} placement="sheet" size="sm" testId="connect-app-dialog">
      <div className="flex flex-col items-center gap-4">
        <p className="self-start text-body text-muted">{t('Scan the code with the app, or type the address.')}</p>
        <Suspense fallback={<div className="h-48 w-48 rounded-control bg-sunken" />}>
          <QrCode text={address} label={t('QR code of this server’s address')} />
        </Suspense>
        <div className="flex w-full items-center gap-2 rounded-control bg-sunken py-1 ps-3 pe-1">
          <span className="min-w-0 flex-1 break-all text-body text-strong" data-connect-app-address>{address}</span>
          <Button size="sm" icon={copied ? 'check' : 'copy'} onClick={() => void copy(address)}>{copied ? t('Copied') : t('Copy')}</Button>
        </div>
      </div>
    </Dialog>
  )
}
