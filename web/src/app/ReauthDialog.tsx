import { Dialog } from '../ui'
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from 'react'
import { api, ApiError, OIDC_LINK_URL, setReauthHandler } from '../lib/api'
import { t } from '../lib/i18n'
import { rememberForResume, resumePage } from './reauthResume'

// Step-up re-authentication (OpenSpec `mfa-totp`). Sensitive actions answer
// `reauth_required` when the session has not proved its identity in the last
// ten minutes; the API client then calls the handler registered here, which
// opens this dialog. After a successful password or code the original request
// is repeated once by the client. When single sign-on is on, the dialog also
// offers the provider: an account that signs in only with it has no password
// to type, and completing the provider flow again re-authenticates the session
// (credential-freshness). That leaves the page: the provider returns to the
// Settings page it started on, where a resumable action runs again (reauthResume).

export interface ReauthDialogViewProps {
  mode: 'password' | 'code'
  value: string
  busy: boolean
  error: string | null
  onMode: (m: 'password' | 'code') => void
  onValue: (v: string) => void
  onSubmit: () => void
  onCancel: () => void
  /** The single sign-on provider's name, when the server has one. */
  provider?: string
}

/** Presentational dialog, rendered without effects so it can be tested directly. */
export function ReauthDialogView(p: ReauthDialogViewProps) {
  function submit(e: FormEvent) {
    e.preventDefault()
    p.onSubmit()
  }
  return (
    <Dialog title={t('Confirm it\'s you')} onClose={p.onCancel} testId="reauth-dialog">
        <p className="text-body text-muted">
          {p.mode === 'password' ? t('This change needs a recent sign-in. Enter your password to continue.') : t('This change needs a recent sign-in. Enter your current code from your authenticator app to continue.')}
        </p>
        <form className="mt-3 space-y-3" onSubmit={submit}>
          {p.mode === 'password' ? (
            <input className="ui-input" type="password" autoComplete="current-password" aria-label={t('Password')} required autoFocus
              value={p.value} onChange={(e) => p.onValue(e.target.value)} />
          ) : (
            <input className="ui-input font-mono tracking-widest" inputMode="numeric" autoComplete="one-time-code" aria-label={t('Code from your authenticator app')}
              required autoFocus maxLength={7} value={p.value} onChange={(e) => p.onValue(e.target.value)} />
          )}
          {p.error && <p className="text-body text-danger" role="alert">{p.error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <button className="ui-btn ui-btn--primary ui-btn--md" disabled={p.busy}>{p.busy ? t('Checking…') : t('Continue')}</button>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--md" onClick={p.onCancel}>{t('Cancel')}</button>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm ms-auto text-meta" onClick={() => p.onMode(p.mode === 'password' ? 'code' : 'password')}>
              {p.mode === 'password' ? t('Use an app code instead') : t('Use my password instead')}
            </button>
          </div>
        </form>
        {p.provider && (
          <p className="mt-3 text-meta text-muted">
            <a className="text-accent underline" href={ssoReauthUrl(resumePage())} onClick={chooseProvider}>{t('Confirm with {provider} instead', { provider: p.provider })}</a>
          </p>
        )}
    </Dialog>
  )
}

/** The provider flow, asked to come back to `page` when an action there resumes (sso-reauth-resume). */
export function ssoReauthUrl(page: string | null): string {
  return page ? `${OIDC_LINK_URL}&return=${encodeURIComponent(page)}` : OIDC_LINK_URL
}

/** Remembers the running action; when it cannot, the flow returns to the Security page instead. */
function chooseProvider(e: MouseEvent<HTMLAnchorElement>) {
  if (rememberForResume() || e.currentTarget.getAttribute('href') === OIDC_LINK_URL) return
  e.preventDefault()
  location.assign(OIDC_LINK_URL)
}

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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [provider, setProvider] = useState<string | undefined>(undefined)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  useEffect(() => setReauthHandler(() => new Promise<boolean>((resolve) => {
    resolver.current = resolve
    setValue('')
    setError(null)
    setOpen(true)
    // Best effort: without the status the dialog offers password and code only.
    api.authStatus().then((st) => setProvider(st.oidc?.enabled ? st.oidc.displayName || 'SSO' : undefined), () => setProvider(undefined))
  })), [])

  function finish(ok: boolean) {
    setOpen(false)
    setValue('')
    resolver.current?.(ok)
    resolver.current = null
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await api.reauth(mode === 'password' ? { password: value } : { code: value })
      finish(true)
    } catch (err) {
      setError(reauthMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null
  return (
    <ReauthDialogView
      mode={mode} value={value} busy={busy} error={error} provider={provider}
      onMode={(m) => { setMode(m); setValue(''); setError(null) }}
      onValue={setValue} onSubmit={() => void submit()} onCancel={() => finish(false)}
    />
  )
}
