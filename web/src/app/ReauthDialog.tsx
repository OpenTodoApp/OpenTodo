import { Suspense, useEffect, useRef, useState } from 'react'
import { api, ApiError, setReauthHandler } from '../lib/api'
import { t } from '../lib/i18n'
import { lazy } from '../lib/lazy'
import { useAction } from '../lib/useAction'

// Step-up re-authentication (OpenSpec `mfa-totp`). Sensitive actions answer
// `reauth_required` when the session has not proved its identity in the last
// ten minutes; the API client then calls the handler registered here, which
// opens this dialog. After a successful password or code the original request
// is repeated once by the client. When single sign-on is on, the dialog also
// offers the provider: an account that signs in only with it has no password
// to type, and completing the provider flow again re-authenticates the session
// (credential-freshness). That leaves the page: the provider returns to the
// Settings page it started on, where a resumable action runs again (reauthResume).
// The dialog itself (ReauthDialogView) loads when the prompt first opens.

const ReauthDialogView = lazy(() => import('./ReauthDialogView').then((m) => ({ default: m.ReauthDialogView })))

export function reauthMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return t('Your server cannot be reached. Try again when you are online.')
  switch (err.code) {
    case 'invalid_credentials':
      return t('That password is not correct.')
    case 'mfa_code_invalid':
      return t('That code is not valid. Type the newest code from your app.')
    case 'rate_limited':
      return t('Too many attempts. Wait a minute and try again.')
    case 'account_locked':
      return t('Too many failed attempts for this account. Wait 15 minutes and try again.')
    default:
      return err.message
  }
}

/** Mounted once at the app root: registers the prompt with the API client. */
export function ReauthHost() {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'password' | 'code'>('password')
  const [value, setValue] = useState('')
  const { busy, error, setError, run } = useAction({ describe: reauthMessage })
  const [provider, setProvider] = useState<string | undefined>(undefined)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  useEffect(() => setReauthHandler(() => new Promise<boolean>((resolve) => {
    resolver.current = resolve
    setValue('')
    setError(null)
    setOpen(true)
    // Best effort: without the status the dialog offers password and code only.
    api.authStatus().then((st) => setProvider(st.oidc?.enabled ? st.oidc.displayName || 'SSO' : undefined), () => setProvider(undefined))
  })), [setError])

  function finish(ok: boolean) {
    setOpen(false)
    setValue('')
    resolver.current?.(ok)
    resolver.current = null
  }

  const submit = () => run(async () => {
    await api.reauth(mode === 'password' ? { password: value } : { code: value })
    finish(true)
  })

  if (!open) return null
  return (
    <Suspense fallback={null}><ReauthDialogView
      mode={mode} value={value} busy={busy} error={error} provider={provider}
      onMode={(m) => { setMode(m); setValue(''); setError(null) }}
      onValue={setValue} onSubmit={() => void submit()} onCancel={() => finish(false)}
    /></Suspense>
  )
}
