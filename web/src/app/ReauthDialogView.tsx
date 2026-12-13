// The step-up re-authentication dialog (OpenSpec `mfa-totp`), loaded by ReauthHost
// (ReauthDialog.tsx) when the prompt first opens.
import { type FormEvent, type MouseEvent } from 'react'
import { Button, Dialog, ErrorText } from '../ui'
import { OIDC_LINK_URL } from '../lib/api'
import { t } from '../lib/i18n'
import { rememberForResume, resumePage } from './reauthResume'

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
          {p.error && <ErrorText size="body">{p.error}</ErrorText>}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" type="submit" disabled={p.busy}>{p.busy ? t('Checking…') : t('Continue')}</Button>
            <Button variant="ghost" onClick={p.onCancel}>{t('Cancel')}</Button>
            <Button variant="ghost" size="sm" className="ms-auto text-meta" onClick={() => p.onMode(p.mode === 'password' ? 'code' : 'password')}>
              {p.mode === 'password' ? t('Use an app code instead') : t('Use my password instead')}
            </Button>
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
