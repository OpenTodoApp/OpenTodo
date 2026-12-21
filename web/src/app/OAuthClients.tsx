import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, CopyButton, Dialog, Field, Input, Notice, Select, SettingRow } from '../ui'
import { SecretReveal } from './TokensSection'
import { api, isNetworkError } from '../lib/api'
import { describeAssistantsError, oauthClientApp, type McpOAuthClient, type McpOAuthPlatform, type McpOAuthTarget } from '../lib/assistants'
import { t } from '../lib/i18n'
import { rowCopy } from '../lib/settingsCopy'
import { useAction } from '../lib/useAction'

/** The App choice for a custom redirect address. */
const CUSTOM = 'custom'

/**
 * OAuth clients for the MCP endpoint (OpenSpec changes mcp-oauth and
 * mcp-oauth-connector-redirects): the way in for an app that signs in instead
 * of taking a pasted token, such as Gemini, ChatGPT or Claude. A client is made
 * for one of the platforms the server knows, or for one exact redirect address.
 * The secret exists in the create response only, so it is shown once, next to
 * the client id the app also needs.
 */
export function OAuthClients({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const [clients, setClients] = useState<McpOAuthClient[] | null>(null)
  const [platforms, setPlatforms] = useState<McpOAuthPlatform[]>([])
  const [app, setApp] = useState('google')
  const [redirect, setRedirect] = useState('')
  const [name, setName] = useState('')
  const [scope, setScope] = useState<'read' | 'agent'>('read')
  const [created, setCreated] = useState<{ client: McpOAuthClient; secret: string } | null>(null)
  const { busy, error, setError, run } = useAction({ describe: describeAssistantsError })

  const load = useCallback(async () => {
    try {
      const res = await api.getMcpOAuthClients()
      setClients(res.clients)
      setPlatforms(res.platforms ?? [])
      setError(null)
    } catch (err) {
      if (!isNetworkError(err)) setError(describeAssistantsError(err))
    }
  }, [setError])
  useEffect(() => {
    void load()
  }, [load])

  const platform = platforms.find((p) => p.id === app)
  const custom = app === CUSTOM
  const create = async () => {
    const address = redirect.trim()
    if (custom && !address) {
      setError(t('Enter the address the app returns to after you sign in.'))
      return
    }
    // A platform's addresses, or the one exact address typed; before the list
    // has loaded, the server's default (Google's preset).
    const target: McpOAuthTarget | undefined = custom ? { redirect_uris: [address] } : platform ? { platform: platform.id } : undefined
    await run(async () => {
      setCreated(await api.createMcpOAuthClient(name.trim() || platform?.name || '', scope, target))
      setName('')
      setRedirect('')
      await load()
    })
  }
  const remove = (id: string) => run(async () => {
    await api.deleteMcpOAuthClient(id)
    if (created?.client.id === id) setCreated(null)
    await load()
  })

  const count = clients?.length ?? 0

  return (
    <div data-mcp-oauth>
      <SettingRow
        {...rowCopy('assistants', 'oauthApps')}
        status={count > 0 ? <Badge hue="slate">{count === 1 ? t('1 client') : t('{n} clients', { n: count })}</Badge> : undefined}
        control={
          <Button variant="secondary" size="sm" className="whitespace-nowrap" disabled={disabled} onClick={() => setOpen(true)} data-mcp-oauth-open>
            {count > 0 ? t('Manage…') : t('Add OAuth app…')}
          </Button>
        }
      />

      {open && (
        <Dialog title={t('Apps that sign in with OAuth')} onClose={() => { setOpen(false); setCreated(null) }} size="lg">
          <div className="space-y-5">
            <p className="text-meta text-muted">
              {t('Some apps, such as Gemini, ChatGPT and Claude, sign in with OAuth instead of taking a pasted token: create a client here for the app and paste its client ID and secret into it.')}
            </p>

            <div className="space-y-3 rounded-card border border-soft bg-sunken/50 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {platforms.length > 0 && (
                  <Field label={t('App')}>
                    <Select value={app} onChange={(e) => setApp(e.target.value)} disabled={disabled || busy} data-oauth-client-app>
                      {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      <option value={CUSTOM}>{t('Other app')}</option>
                    </Select>
                  </Field>
                )}
                <Field label={t('What the assistant may do')}>
                  <Select value={scope} onChange={(e) => setScope(e.target.value === 'agent' ? 'agent' : 'read')} disabled={disabled || busy} data-oauth-client-scope>
                    <option value="read">{t('Read only')}</option>
                    <option value="agent">{t('Can make changes')}</option>
                  </Select>
                </Field>
              </div>
              <Field label={t('Client name')}>
                <Input value={name} onChange={(e) => setName(e.target.value)} disabled={disabled || busy} placeholder={platform?.name} data-oauth-client-name />
              </Field>
              {custom && (
                <Field label={t('Redirect address')} description={t('The exact address the app returns to after you sign in, starting with https://. The app’s documentation names it.')}>
                  <Input value={redirect} onChange={(e) => setRedirect(e.target.value)} disabled={disabled || busy} type="url" inputMode="url"
                    spellCheck={false} autoComplete="off" className="font-mono" data-oauth-client-redirect />
                </Field>
              )}
              <div className="flex justify-end pt-1">
                <Button variant="primary" size="sm" disabled={disabled || busy} busy={busy} onClick={() => void create()} data-oauth-create>
                  {t('Create client')}
                </Button>
              </div>
            </div>

            {created && (
              <div className="space-y-2 rounded-card border border-soft bg-surface p-4" data-oauth-created>
                <SettingRow {...rowCopy('assistants', 'oauthClient')}
                  control={<div className="flex items-center gap-2">
                    <code className="max-w-64 truncate rounded-control border border-default bg-sunken px-2 py-1 font-mono text-meta text-default">{created.client.id}</code>
                    <CopyButton size="sm" icon="copy" text={created.client.id}
                      onCopy={(ok) => ok || setError(t('Could not access the clipboard; select the text and copy it manually.'))}>{t('Copy')}</CopyButton>
                  </div>} />
                <SecretReveal what={t('client secret')} secret={created.secret} />
                <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => setCreated(null)}>{t('Done')}</Button></div>
              </div>
            )}

            {clients && clients.length === 0 && <p className="text-meta text-faint">{t('No OAuth clients yet.')}</p>}
            {clients && clients.length > 0 && (
              <div className="divide-y divide-soft rounded-card border border-soft bg-surface px-4">
                {clients.map((c) => (
                  <SettingRow key={c.id} data-oauth-client={c.id}
                    label={<span className="flex flex-wrap items-center gap-2">{c.name}
                      {oauthClientApp(c, platforms) && <span className="rounded-full bg-sunken px-2 text-meta text-muted" data-oauth-client-for>{oauthClientApp(c, platforms)}</span>}
                      <span className="rounded-full bg-sunken px-2 text-meta text-muted">{c.scope === 'agent' ? t('Can make changes') : t('Read only')}</span>
                      {c.dynamic && <span className="rounded-full bg-sunken px-2 text-meta text-faint">{t('Registered by the app')}</span>}
                    </span>}
                    description={<code className="font-mono text-meta text-faint">{c.id}</code>}
                    control={<Button size="sm" variant="ghost" disabled={disabled || busy} onClick={() => void remove(c.id)}>{t('Delete client')}</Button>} />
                ))}
              </div>
            )}

            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
