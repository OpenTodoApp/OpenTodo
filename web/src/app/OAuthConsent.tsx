// The consent screen of an app connecting to the MCP endpoint through OAuth
// (OpenSpec change mcp-oauth, design D5). /oauth/authorize never issues a code
// by itself: it sends the signed-in browser here, and only Allow asks the
// server for one. A link someone else sent therefore grants nothing unless the
// person reads who is asking and agrees.
import { useEffect, useState } from 'react'
import { Button, Dialog, DialogFooter } from '../ui'
import { api } from '../lib/api'
import type { McpConsentInfo } from '../lib/assistants'
import { t } from '../lib/i18n'
import { useAction } from '../lib/useAction'
import { APP_CLIENT_ID } from '../lib/appSessions'
import { DEVICE_CLIENT_ID } from '../lib/deviceSignIn'
import { AppSignIn } from './AppSignIn'
import { DeviceSignIn } from './DeviceSignIn'
import { useWorkspaceChoices, WorkspaceChoice } from './WorkspaceChoice'

export interface OAuthConsentViewProps {
  info: McpConsentInfo
  busy: boolean
  /** The account's workspaces; the choice is offered when there are two or more (token-workspaces D5). */
  workspaces?: { id: string; name: string }[]
  only?: string[] | null
  onOnlyChange?: (only: string[] | null) => void
  onAllow: () => void
  onDeny: () => void
}

/** Pure rendering of the consent dialog. */
export function OAuthConsentView({ info, busy, onAllow, onDeny, workspaces = [], only = null, onOnlyChange }: OAuthConsentViewProps) {
  // A self-registered client is named after its platform; the name it chose
  // is only quoted below, never the identity (oauth-self-registered-consent).
  const client = info.client.name
  const host = info.redirectHost
  const origin = !info.client.dynamic
    ? t('Your server’s owner added this app. It receives the answer at {host}.', { host })
    : info.client.claimedName
      ? t('This app registered itself with your server as “{name}”. It receives the answer at {host}.', { name: info.client.claimedName, host })
      : t('This app registered itself with your server. It receives the answer at {host}.', { host })
  return (
    <Dialog title={t('Connect {client} to your account?', { client })} onClose={onDeny} dismissable={false} size="md" testId="oauth-consent">
      <div className="space-y-3 text-body">
        <p className="text-default">
          {info.scope === 'agent'
            ? t('{client} will be able to read your tasks, projects and notes and, where you allow AI assistants to make changes, create and change them.', { client })
            : t('{client} will be able to read your tasks, projects and notes.', { client })}
        </p>
        <p className="text-muted">{origin}</p>
        <p className="text-muted">{t('Only allow this if you started connecting {client} yourself just now.', { client })}</p>
        {workspaces.length > 1 && <WorkspaceChoice workspaces={workspaces} only={only} onChange={(v) => onOnlyChange?.(v)} />}
      </div>
      <DialogFooter className="mt-4">
        <Button variant="ghost" onClick={onDeny} disabled={busy} data-oauth-deny>{t('Cancel')}</Button>
        <Button variant="primary" onClick={onAllow} disabled={busy || (only !== null && only.length === 0)} data-oauth-allow>{t('Allow')}</Button>
      </DialogFooter>
    </Dialog>
  )
}

/**
 * The consent for the request `query` describes: the OpenTodo app's built-in
 * client gets its sign-in confirmation (app-sign-in), device sign-in its own
 * (device-sign-in), every other client the MCP consent.
 */
export function OAuthConsent({ query, onDone }: { query: string; onDone: () => void }) {
  const client = new URLSearchParams(query).get('client_id')
  if (client === APP_CLIENT_ID) return <AppSignIn query={query} onDone={onDone} />
  if (client === DEVICE_CLIENT_ID) return <DeviceSignIn query={query} onDone={onDone} />
  return <McpConsent query={query} onDone={onDone} />
}

/**
 * Whether `redirect` leads to an app on this computer: http on 127.0.0.1 or
 * [::1] with any port, the addresses the server registers for local apps
 * (mcp-oauth-loopback-redirects, internal/mcpoauth/loopback.go). The text has
 * to start with the parsed origin, because browsers also read hosts such as
 * 127.1 as 127.0.0.1.
 */
function isLoopbackRedirect(redirect: string): boolean {
  if (/[\s\\#]/.test(redirect)) return false
  try {
    const url = new URL(redirect)
    return url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === '[::1]')
      && url.username === '' && url.password === '' && redirect.startsWith(url.origin)
  } catch {
    return false
  }
}

/** Loads the request `query` describes and sends the browser on with the person's answer. */
function McpConsent({ query, onDone }: { query: string; onDone: () => void }) {
  const [info, setInfo] = useState<McpConsentInfo | null>(null)
  const [failed, setFailed] = useState(false)
  const { busy, run } = useAction({ holdOnSuccess: true, describe: () => null, onError: () => setFailed(true) })
  const workspaces = useWorkspaceChoices()
  const [only, setOnly] = useState<string[] | null>(null)
  useEffect(() => {
    api.getMcpConsent(query).then(setInfo, () => setFailed(true))
  }, [query])
  const answer = (allow: boolean) => run(async () => {
    const { redirect } = await api.answerMcpConsent(query, allow, allow && only ? only : undefined)
    if (/^https:\/\//.test(redirect) || isLoopbackRedirect(redirect)) window.location.assign(redirect)
    else onDone()
  })
  if (failed) {
    return (
      <Dialog title={t('This connection request can’t be used')} onClose={onDone} size="sm" testId="oauth-consent-failed">
        <p className="text-body text-muted">{t('It may have expired or been changed. Start connecting again from the app.')}</p>
        <div className="mt-4 flex justify-end"><Button variant="primary" onClick={onDone}>{t('Close')}</Button></div>
      </Dialog>
    )
  }
  if (!info) return null
  return <OAuthConsentView info={info} busy={busy} workspaces={workspaces} only={only} onOnlyChange={setOnly} onAllow={() => void answer(true)} onDeny={() => void answer(false)} />
}
