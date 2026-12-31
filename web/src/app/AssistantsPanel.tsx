import { type ReactNode, useCallback, useRef, useState } from 'react'
import { Skeleton } from '../ui'
import { Button, Dialog, Notice, RadioGroup } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { Switch, useCopy } from '../ui'
import { SecretReveal } from './TokensSection'
import { RelaySettings } from './RelaySettings'
import { OAuthClients } from './OAuthClients'
import { api, isNetworkError, isUnreachable } from '../lib/api'
import { useAction } from '../lib/useAction'
import { useLoaded } from '../lib/useLoaded'
import {
  connectionSnippet, describeAssistantsError, desktopSnippet, loadCachedAccess, loadCachedStatus, writesAllowed,
  type AgentAccess, type McpStatus,
} from '../lib/assistants'
import { useEncryption } from '../lib/e2ee'
import { useOnline } from '../lib/online'
import { t } from '../lib/i18n'
import { cardCopy, noticeCopy, rowCopy } from '../lib/settingsCopy'
import { resumable, useResume } from './reauthResume'
import { AiAccessLine } from './AiAccessLine'
import { AiInstructions } from './AiInstructions'
import { navigate } from './router'
import { publishAiAccess, useAiAccess } from '../lib/aiAccess'

export type CopyTarget = 'endpoint' | 'token' | 'snippet'

export interface AssistantsViewProps {
  isOwner: boolean
  /** The account uses end-to-end encryption (mcp-projects: what remote assistants can do, and ot mcp --decrypt). */
  encrypted?: boolean
  /** False while offline or while the server is unreachable: actions are disabled. */
  connected: boolean
  status: McpStatus | null
  /** The user's own "Allow AI assistants to make changes" switch (null until fetched). */
  access: AgentAccess | null
  busy: boolean
  error: string | null
  /** A token created here, shown exactly once, and its kind. */
  secret: string | null
  secretScope?: 'read' | 'agent'
  copied: CopyTarget | null
  onToggle: (enabled: boolean) => void
  /** Owner: "AI assistants may make changes". */
  onToggleWrites: (enabled: boolean) => void
  /** Everyone: their own switch. */
  onToggleAccess: (allow: boolean) => void
  onCreateToken: (scope: 'read' | 'agent') => void
  onCopy: (target: CopyTarget, text: string) => void
  onDismissSecret: () => void
  /** The owner's OAuth clients (mcp-oauth), given by the panel so this view stays pure. */
  oauthClients?: (disabled: boolean) => ReactNode
}

/** The clients the third step has instructions for (mcp-server "Settings screen for assistants"). */
export type McpClient = 'desktop' | 'code' | 'other'

/** The configuration a client takes, with the endpoint and, right after creation, the token. */
export function clientSnippet(client: McpClient, endpoint: string, token?: string | null): string {
  if (client === 'code') return `claude mcp add --transport http opentodo ${endpoint} --header "Authorization: Bearer ${token || '<your token>'}"`
  if (client === 'desktop') return desktopSnippet(endpoint, token)
  return connectionSnippet(endpoint, token)
}

const CLIENTS: { id: McpClient; label: () => string }[] = [
  { id: 'desktop', label: () => 'Claude Desktop' }, { id: 'code', label: () => 'Claude Code' }, { id: 'other', label: () => t('Other MCP clients') },
]

/** One numbered step of connecting an assistant. */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="space-y-2 py-3" data-mcp-step={n}>
      <h3 className="flex items-center gap-2 text-body font-semibold text-default">
        <span aria-hidden className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-meta text-on-accent-soft">{n}</span>
        {title}
      </h3>
      {children}
    </li>
  )
}

/** The owner's switches, for everyone on this server (ai-settings-clarity D3). */
function OwnerSwitches({ p, disabled, guard }: { p: AssistantsViewProps; disabled: boolean; guard: (fn: (v: boolean) => void) => (v: boolean) => void }) {
  const status = p.status!
  const ownerWrites = !!status.writes_enabled
  return (
    <div data-mcp-owner className="divide-y divide-soft">
      <SettingRow {...rowCopy('assistants', 'endpoint', { variant: status.enabled ? 'on' : 'off' })} scope="server"
        control={<Switch checked={status.enabled} disabled={disabled} onChange={guard(p.onToggle)} label={t('AI apps may connect')} hideLabel />} />
      {status.enabled && (
        <SettingRow {...rowCopy('assistants', 'writes', { variant: ownerWrites ? 'on' : 'off' })} scope="server"
          control={<Switch checked={ownerWrites} disabled={disabled} onChange={guard(p.onToggleWrites)} label={t('AI may change tasks')} hideLabel />} />
      )}
    </div>
  )
}

/** The three steps: endpoint, token, the client's configuration. */
export function ConnectSteps({ p, disabled }: { p: AssistantsViewProps; disabled: boolean }) {
  const [choice, setChoice] = useState<'read' | 'agent'>('read')
  const [client, setClient] = useState<McpClient>('desktop')
  const endpoint = p.status?.endpoint ?? ''
  const canOfferAgent = writesAllowed(p.status, p.access)
  const scope = canOfferAgent ? choice : 'read'
  const snippet = clientSnippet(client, endpoint, p.secret)
  const copyLabel = (item: CopyTarget, label: string) => (p.copied === item ? t('Copied') : label)
  const options: { scope: 'read' | 'agent'; label: string; line: string }[] = [
    { scope: 'read', label: t('Read only'), line: t('The app can read your tasks and projects but never change them.') },
    ...(canOfferAgent ? [{ scope: 'agent' as const, label: t('Can make changes'), line: t('The app can also add and change tasks, while you allow it.') }] : []),
  ]
  return (
    <ol className="divide-y divide-(--ot-border)" data-mcp-steps>
      <Step n={1} title={t('Endpoint')}>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded-control border border-default bg-sunken px-3 py-2 font-mono text-meta text-default" data-mcp-endpoint>{endpoint}</code>
          <Button size="sm" icon="copy" onClick={() => p.onCopy('endpoint', endpoint)}>{copyLabel('endpoint', t('Copy URL'))}</Button>
        </div>
      </Step>
      <Step n={2} title={t('Token')}>
        <p className="text-meta text-muted" data-mcp-token-apps>{t('For apps you paste a token into, such as Claude Desktop or Claude Code. ChatGPT, claude.ai and Gemini sign in with OAuth instead: give them the endpoint.')}</p>
        <RadioGroup label={t('What the app may do')} hideLabel variant="cards" name="mcp-token-scope" dataKey="mcp-scope"
          value={scope} onChange={setChoice} options={options.map((o) => ({ value: o.scope, label: o.label, description: o.line }))} />
        {p.secret ? (
          <div className="space-y-2">
            <SecretReveal what={p.secretScope === 'agent' ? t('token for an assistant that can make changes') : t('read-only token')} secret={p.secret} />
            <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={p.onDismissSecret}>{t('Done')}</Button></div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={disabled} busy={p.busy} onClick={() => p.onCreateToken(scope)} data-mcp-create>{t('Create token')}</Button>
            <Button variant="ghost" onClick={() => navigate({ view: 'settings', section: 'integrations', page: 'tokens' })} data-mcp-tokens>{t('Your tokens')}</Button>
          </div>
        )}
      </Step>
      <Step n={3} title={t('Add it to your app')}>
        <div role="radiogroup" aria-label={t('App')} className="flex flex-wrap gap-1" data-mcp-clients>
          {CLIENTS.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={client === c.id} onClick={() => setClient(c.id)} data-mcp-client={c.id}
              className={`rounded-control border px-3 py-1 text-meta font-medium ${client === c.id ? 'border-accent bg-accent-soft text-on-accent-soft' : 'border-default text-default hover:bg-sunken'}`}>
              {c.label()}
            </button>
          ))}
        </div>
        <p className="text-meta text-muted">{client === 'desktop'
          ? t('Install the ot command line tool, then in Claude Desktop open Settings → Developer → Edit Config, add this entry to claude_desktop_config.json and restart. Without ot, add the endpoint in Settings → Connectors → Add custom connector instead; it signs in with OAuth.')
          : client === 'code' ? t('Run this in a terminal.')
          : t('Add a remote MCP server (streamable HTTP) with the endpoint and send the token as the Authorization header. Clients that take a JSON entry accept this.')}</p>
        <pre tabIndex={0} aria-label={t('Configuration')} className="overflow-x-auto rounded-control bg-sunken p-2 font-mono text-meta text-default focus-visible:outline-2 focus-visible:outline-focus" data-scroll-x data-mcp-snippet>{snippet}</pre>
        <Button size="sm" variant="ghost" icon="copy" className="mt-1" onClick={() => p.onCopy('snippet', snippet)}>{copyLabel('snippet', t('Copy configuration'))}</Button>
        <p className="text-meta text-faint">{t('Tell the app your time zone: due dates are evaluated in the time zone it passes (UTC otherwise). Changes made offline on a device appear once it syncs.')}</p>
      </Step>
    </ol>
  )
}

/** Pure rendering of Settings → AI → AI apps; state lives in AssistantsPanel. */
export function AssistantsView(p: AssistantsViewProps) {
  // Offline disables the controls; a request in flight only ignores input, so
  // keyboard focus stays on the control instead of falling back to the page.
  const disabled = !p.connected
  const guard = (fn: (v: boolean) => void) => (v: boolean) => { if (!p.busy) fn(v) }
  const [connectOpen, setConnectOpen] = useState(false)
  const endpoint = p.status?.endpoint ?? ''
  return (
    <div className="space-y-6">
    <SettingsSection {...cardCopy('assistants')} testId="assistants-panel">
      {!p.connected && <Notice>{noticeCopy('assistants', 'offline')}</Notice>}
      {p.status === null ? (
        p.connected ? <Skeleton shape="line" count={3} label={t('Loading assistant access')} /> : <p className="py-2 text-meta text-faint">{t('Nothing fetched yet.')}</p>
      ) : <AiAccessLine isOwner={p.isOwner} ownerSwitches={false} load={false} connected={p.connected}
          state={{ status: p.status, access: p.access }} onMine={guard(p.onToggleAccess)} />}

      {p.status?.enabled && (
        <SettingRow id="mcp-connect" label={t('Connect an app')}
          description={<code className="break-all font-mono text-meta text-muted" data-mcp-endpoint>{endpoint}</code>}
          control={<Button variant="primary" size="sm" disabled={disabled} onClick={() => setConnectOpen(true)} data-mcp-connect-open>{t('Connect an app…')}</Button>} />
      )}

      {(connectOpen || !!p.secret) && p.status?.enabled && (
        <Dialog title={t('Connect an AI app')} onClose={() => { setConnectOpen(false); if (p.secret) p.onDismissSecret() }} size="lg">
          <ConnectSteps p={p} disabled={disabled} />
        </Dialog>
      )}

      {p.error && <Notice tone="danger">{p.error}</Notice>}

      {p.encrypted && p.status?.enabled && (
        <div data-assistants-encrypted><Notice>
          {t.rich('Your account uses end-to-end encryption, so a remote assistant sees your text as “Encrypted item” and can change only colours, icons, order and dates. To let an assistant on your computer read and write your text, run {unlock} once, then connect it with {bridge}. Your AI provider then receives that text in plain form; the server still receives only ciphertext.', {
            unlock: <code>ot encryption unlock</code>, bridge: <code>ot mcp --decrypt</code>,
          })}
        </Notice></div>
      )}

      {p.encrypted && p.status?.enabled && <RelaySettings />}
    </SettingsSection>
      {p.status?.enabled && p.access?.instructions !== undefined && (
        <AiInstructions saved={p.access.instructions} connected={p.connected} encrypted={!!p.encrypted} />
      )}
      {p.isOwner && p.status && (
        <SettingsSection title={t('For everyone on this server')} testId="assistants-server-section">
          <OwnerSwitches p={p} disabled={disabled} guard={guard} />
          {/* Apps that sign in instead of taking a token (mcp-oauth). */}
          {p.status.enabled && p.oauthClients?.(disabled)}
        </SettingsSection>
      )}
    </div>
  )
}

/** Settings → AI → AI apps: the owner's switches, what AI may do, the endpoint and token shortcuts. */
export function AssistantsPanel({ isOwner, onTokenCreated }: { isOwner: boolean; onTokenCreated?: () => void }) {
  const online = useOnline()
  const encryption = useEncryption()
  const [secretScope, setSecretScope] = useState<'read' | 'agent'>('read')
  const { busy, error, setError, run } = useAction({
    describe: describeAssistantsError,
    onError: (err) => { if (isNetworkError(err)) statusRead.setError(err) },
  })
  const [secret, setSecret] = useState<string | null>(null)
  const { copy, copied, target, reset: resetCopied } = useCopy()

  // Offline: what this device kept from the last load.
  const cached = useLoaded(async () => ({ status: await loadCachedStatus(), access: await loadCachedAccess() }), [], { initial: { status: null, access: null } }).data
  // A read the server refuses shows its text, the status's over the access's; one that cannot reach
  // it marks the panel offline. A superseded read writes nothing.
  const statusRefused = useRef(false)
  const report = useCallback((signal: AbortSignal, isStatus: boolean) => (err: unknown): never => {
    if (!signal.aborted && !isNetworkError(err)) {
      if (isStatus) statusRefused.current = true
      if (isStatus || !statusRefused.current) setError(describeAssistantsError(err))
    }
    throw err
  }, [setError])
  const statusRead = useLoaded<McpStatus | null>(async (signal) => {
    statusRefused.current = false
    const s = await api.getMcpSettings().catch(report(signal, true))
    if (!signal.aborted) publishAiAccess({ status: s })
    return s
  }, [report], { initial: null, when: online })
  const accessRead = useLoaded<AgentAccess | null>(async (signal) => {
    const a = await api.getAgentAccess().catch(report(signal, false))
    if (!signal.aborted) publishAiAccess({ access: a })
    return a
  }, [report], { initial: null, when: online })
  // The switches are shared with every "What AI may do" line (ai-settings-clarity D3).
  const shared = useAiAccess()
  const status = shared.status ?? statusRead.data ?? cached.status
  const access = shared.access ?? accessRead.data ?? cached.access
  const connected = online && !isUnreachable(statusRead.error) && !isUnreachable(accessRead.error)

  const createToken = (scope: 'read' | 'agent') => void run(async () => {
    const res = await resumable('assistant-token', { scope }, () => api.createToken(scope === 'agent' ? 'AI app (can make changes)' : 'AI app', scope))
    setSecret(res.secret)
    setSecretScope(scope)
    resetCopied()
    onTokenCreated?.()
  })
  // Back from "Confirm with SSO": the token is created (sso-reauth-resume).
  useResume('assistant-token', (input) => {
    if (input.scope === 'read' || input.scope === 'agent') createToken(input.scope)
  })

  return (
      <AssistantsView
        isOwner={isOwner} encrypted={encryption.enabled} connected={connected} status={status} access={access} busy={busy} error={error}
        secret={secret} secretScope={secretScope} copied={copied ? target as CopyTarget : null}
        oauthClients={(disabled) => <OAuthClients disabled={disabled} />}
        onToggle={(enabled) => void run(async () => {
          const s = await api.setMcpSettings(enabled)
          statusRead.setData(s)
          publishAiAccess({ status: s })
        })}
        onToggleWrites={(enabled) => void run(async () => {
          const s = await api.setMcpWrites(enabled)
          statusRead.setData(s)
          publishAiAccess({ status: s, ...(access ? { access: { ...access, owner_allows_writes: !!s.writes_enabled } } : {}) })
        })}
        onToggleAccess={(allow) => void run(async () => {
          const a = await api.setAgentAccess(allow)
          accessRead.setData(a)
          publishAiAccess({ access: a })
        })}
        onCreateToken={createToken}
        onCopy={(item, text) => {
          void copy(text, item).then((ok) => ok || setError(t('Could not access the clipboard; select the text and copy it manually.')))
        }}
        onDismissSecret={() => {
          setSecret(null)
          resetCopied()
        }}
      />
  )
}
