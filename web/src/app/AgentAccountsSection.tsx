import { type FormEvent, useCallback, useState } from 'react'
import { Badge, Button, Dialog, Field, Icon, Input, Notice, SettingRow, SettingsSection, StatusIndicator, Switch, toneForHue } from '../ui'
import { SecretReveal } from './TokensSection'
import { api, ApiError } from '../lib/api'
import { useLoaded } from '../lib/useLoaded'
import { useAction } from '../lib/useAction'
import type { A2AConnection, AgentAccount } from '../lib/types'
import { type ApiToken, writesAllowed } from '../lib/assistants'
import { useMemberships, useProjects } from '../lib/localData'
import type { ProjectRole } from '../lib/types'
import { t } from '../lib/i18n'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { formatInstant } from '../lib/dates'
import { useOnline } from '../lib/online'
import { StepGuide } from './StepGuide'
import { navigate } from './router'

type A2AEditorProps = {
  agentId: string
  connected: boolean
  busy: boolean
  switchOn: boolean
  a2a: A2AConnection | null
  a2aCardUrl: string
  setA2ACardUrl: (v: string) => void
  a2aToken: string
  setA2AToken: (v: string) => void
  onSetA2AEnabled: (agentId: string, enabled: boolean) => void
  onSaveA2AToken: (agentId: string) => void
  onDisconnectA2A: (agentId: string) => void
  onConnectA2A: (agentId: string) => void
}

/** The A2A block of an open agent: the remote card address, token and delegation switch. */
function A2AEditor({ agentId, connected, busy, switchOn, a2a, a2aCardUrl, setA2ACardUrl, a2aToken, setA2AToken, onSetA2AEnabled, onSaveA2AToken, onDisconnectA2A, onConnectA2A }: A2AEditorProps) {
  const off = !connected || busy
  return (
    <div className="space-y-3 border-t border-soft pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-meta font-semibold text-strong">{t('A2A delegation')}</h4>
          <p className="text-meta text-muted">{t('Forward assigned tasks to a remote A2A agent.')}</p>
        </div>
        {a2a?.connected ? (
          <StatusIndicator tone={toneForHue(a2a.enabled && switchOn ? 'green' : 'slate')}>{a2a.enabled && switchOn ? t('Connected') : t('Paused')}</StatusIndicator>
        ) : (
          <StatusIndicator tone={toneForHue('slate')}>{t('Not connected')}</StatusIndicator>
        )}
      </div>
      {!switchOn && <Notice tone="info">{t('The server owner has not enabled A2A delegation.')}</Notice>}
      {a2a?.connected ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-soft bg-surface px-3 py-2 text-meta text-muted">
            <code className="min-w-0 flex-1 truncate font-mono text-default">{a2a.card_url}</code>
            <span>
              {t('Open tasks')}: <strong className="font-medium text-default">{a2a.open_delegations}</strong>
            </span>
            {a2a.last_ok_at ? (
              <span>
                {t('Last reply')}: {formatInstant(a2a.last_ok_at, 'datetime')}
              </span>
            ) : null}
          </div>
          {a2a.last_error && <Notice tone="danger">{a2a.last_error}</Notice>}
          <Switch checked={a2a.enabled} disabled={off || !switchOn} onChange={(v) => onSetA2AEnabled(agentId, v)} label={t('Send tasks to this agent')} />
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="password"
              value={a2aToken}
              onChange={(e) => setA2AToken(e.target.value)}
              placeholder={t('Replace remote agent token')}
              aria-label={t('Remote agent token')}
              disabled={off}
              className="min-w-44 flex-1"
            />
            <Button variant="secondary" size="sm" className="shrink-0 whitespace-nowrap" disabled={off || !a2aToken.trim()} onClick={() => onSaveA2AToken(agentId)}>
              {t('Save token')}
            </Button>
            <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" disabled={off} onClick={() => onDisconnectA2A(agentId)}>
              {t('Disconnect')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('Agent card address')}>
              <Input
                value={a2aCardUrl}
                onChange={(e) => setA2ACardUrl(e.target.value)}
                placeholder="https://agent.example/.well-known/agent-card.json"
                aria-label={t('Agent card address')}
                disabled={off || !switchOn}
                className="font-mono text-meta"
              />
            </Field>
            <Field label={t('Remote agent token')}>
              <Input
                type="password"
                value={a2aToken}
                onChange={(e) => setA2AToken(e.target.value)}
                placeholder={t('Remote agent token')}
                aria-label={t('Remote agent token')}
                disabled={off || !switchOn}
              />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" className="whitespace-nowrap" disabled={off || !switchOn || !a2aCardUrl.trim() || !a2aToken.trim()} onClick={() => onConnectA2A(agentId)}>
              {t('Connect')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** The projects an agent works in: each of yours it may join, with a switch (agent-accounts). */
function AgentProjects({ agentId, agentName, connected }: { agentId: string; agentName: string; connected: boolean }) {
  const projects = useProjects()
  const memberships = useMemberships()
  const { busy, error, run } = useAction({ describe: (err) => (err instanceof ApiError ? err.message : t('Could not reach the server.')) })
  const joined = useLoaded(async () => new Map((await api.listAgentProjects(agentId)).projects.map((p) => [p.id, p.role])), [agentId],
    { initial: new Map<string, ProjectRole>(), when: connected })
  const access = useLoaded(async () => writesAllowed(await api.getMcpSettings(), await api.getAgentAccess()), [], { initial: true, when: connected })
  const roles = new Map(memberships.map((m) => [m.projectId, m.role]))
  // Projects you may share: your own, and shared ones where you are an admin.
  const mine = projects.filter((p) => !p.archived && ['owner', 'admin'].includes(roles.get(p.id) ?? 'owner'))
  const toggle = (projectId: string, on: boolean) =>
    void run(async () => {
      if (on) await api.addMemberById(projectId, agentId, 'editor')
      else await api.removeMember(projectId, agentId)
      joined.setData((prev) => {
        const next = new Map(prev)
        if (on) next.set(projectId, 'editor')
        else next.delete(projectId)
        return next
      })
    })
  return (
    <div className="space-y-3" data-agent-projects>
      <div>
        <h4 className="text-meta font-semibold text-strong">{t('Projects')}</h4>
        <p className="text-meta text-muted">{t('Where the agent works. Its tasks can be assigned to it there.')}</p>
      </div>
      {!access.data && (
        <Notice tone="info">
          {t.rich('It can read these projects but not change them until AI apps may make changes in <a>Connected apps</a>.', { a: (chunks) => <a className="underline" href="/settings/ai/mcp" onClick={(e) => { e.preventDefault(); navigate({ view: 'settings', section: 'ai', page: 'mcp' }) }}>{chunks}</a> })}
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {mine.length === 0 ? (
        <p className="text-meta text-faint">{t('No projects yet.')}</p>
      ) : (
        <ul className="divide-y divide-soft rounded-control border border-soft bg-surface px-3 text-meta">
          {mine.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-2">
              <span className="truncate font-medium text-default">{p.name}</span>
              <Switch checked={joined.data.has(p.id)} disabled={!connected || busy} onChange={(on) => toggle(p.id, on)}
                label={t('{agent} works in {project}', { agent: agentName, project: p.name })} hideLabel />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

type AgentTokensProps = {
  agentId: string
  connected: boolean
  busy: boolean
  tokens: ApiToken[]
  tokenName: string
  setTokenName: (v: string) => void
  onMintToken: (agentId: string) => void
  onRevokeToken: (agentId: string, tokenId: string) => void
  secret: string | null
  onSecretDone: () => void
}

/** The API tokens of an open agent: mint a scoped token, or revoke one. */
function AgentTokens({ agentId, connected, busy, tokens, tokenName, setTokenName, onMintToken, onRevokeToken, secret, onSecretDone }: AgentTokensProps) {
  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-meta font-semibold text-strong">{t('API tokens')}</h4>
        <p className="text-meta text-muted">{t('The agent signs in to the API or MCP with a token. It sees only the projects below.')}</p>
      </div>
      {secret && (
        <div className="space-y-2" data-agent-secret>
          <SecretReveal what={t('token')} secret={secret} />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={onSecretDone}>{t('Done')}</Button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Input
          value={tokenName}
          onChange={(e) => setTokenName(e.target.value)}
          placeholder={t('Token name (e.g. Laptop)')}
          disabled={!connected || busy}
          aria-label={t('Token name')}
          className="min-w-0 flex-1"
        />
        <Button variant="secondary" size="sm" className="shrink-0 whitespace-nowrap" disabled={!connected || busy} onClick={() => onMintToken(agentId)}>
          {t('New token')}
        </Button>
      </div>
      {tokens.length === 0 ? (
        <p className="text-meta text-faint">{t('No tokens yet.')}</p>
      ) : (
        <ul className="divide-y divide-soft rounded-control border border-soft bg-surface px-3 text-meta">
          {tokens.map((tok) => (
            <li key={tok.id} className="flex items-center justify-between gap-2 py-2">
              <span className="truncate font-medium text-default">{tok.name}</span>
              <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" disabled={!connected || busy} onClick={() => onRevokeToken(agentId, tok.id)}>
                {t('Revoke')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Settings → AI assistants → Agent accounts (OpenSpec changes `agent-accounts` and
 * `a2a-dispatch`): create, rename, disable, reactivate and delete human-owned agent
 * accounts, mint and revoke their `agent`-scoped API tokens, and connect an account to
 * a remote A2A agent. The owner also switches A2A delegation on or off for the server.
 */
function AgentAccountsGuide() {
  return (
    <StepGuide
      testId="agents-guide"
      title={t('How agent accounts work')}
      summary={t('An agent account is a separate identity for an AI bot — like a teammate you can invite to a shared project and assign tasks to. It only sees projects it is invited to, and every change carries its name.')}
      steps={[
        { title: t('Create & get a token'), detail: t('Create an agent below, then open Manage to make a token or link an A2A agent.') },
        { title: t('Add it to a project'), detail: t('Open Manage and switch on the projects it works in.') },
        { title: t('Assign tasks'), detail: t('Your bot reads and updates assigned tasks with its token, or receives them over A2A.') },
      ]}
    />
  )
}

function AgentsEmpty() {
  return (
    <div className="flex items-start gap-3.5 py-5" data-agents-empty>
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sunken text-muted">
        <Icon name="sparkles" size="sm" />
      </span>
      <div className="min-w-0">
        <p className="text-body font-medium text-strong">{t('No agent accounts yet')}</p>
        <p className="mt-0.5 text-meta leading-relaxed text-muted">
          {t('Create a dedicated identity for an AI agent so you can assign tasks to it in shared projects, mint scoped tokens, or delegate work via A2A.')}
        </p>
      </div>
    </div>
  )
}

export function AgentAccountsSection({ connected, isOwner }: { connected: boolean; isOwner: boolean }) {
  const [name, setName] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tokenName, setTokenName] = useState('')
  const [secret, setSecret] = useState<string | null>(null)
  const [tokens, setTokens] = useState<ApiToken[]>([])
  const [a2a, setA2A] = useState<A2AConnection | null>(null)
  const [a2aCardUrl, setA2ACardUrl] = useState('')
  // The remote agent's token is write-only: it is typed here and never read back.
  const [a2aToken, setA2AToken] = useState('')
  const { busy, error, run } = useAction({
    describe: (err) => (err instanceof ApiError ? err.message : t('Could not reach the server.')),
  })

  const agentsRead = useLoaded(async () => (await api.listAgents()).agents, [], { initial: [] as AgentAccount[], when: connected })
  const agents = agentsRead.data
  const a2aSwitchRead = useLoaded(async () => (await api.getA2ASetting()).enabled, [], { initial: false, when: connected })
  const switchOn = a2aSwitchRead.data

  const loadTokens = useCallback(async (id: string) => {
    const res = await api.listAgentTokens(id)
    setTokens(res.tokens)
  }, [])

  const onCreate = (e?: FormEvent) => {
    e?.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    void run(async () => {
      const created = await api.createAgent(trimmed)
      agentsRead.setData((prev) => [...prev, created])
      setName('')
    })
  }

  const onToggleDisable = (a: AgentAccount) =>
    void run(async () => {
      const updated = a.disabledAt ? await api.reactivateAgent(a.id) : await api.disableAgent(a.id)
      agentsRead.setData((prev) => prev.map((x) => (x.id === a.id ? updated : x)))
    })

  const onDelete = (a: AgentAccount) =>
    void run(async () => {
      await api.deleteAgent(a.id)
      agentsRead.setData((prev) => prev.filter((x) => x.id !== a.id))
      if (selectedId === a.id) {
        setSelectedId(null)
        setTokens([])
        setA2A(null)
      }
    })

  const onSelect = (id: string) => {
    setSecret(null)
    if (selectedId === id) {
      setSelectedId(null)
      setTokens([])
      setA2A(null)
      return
    }
    setSelectedId(id)
    setA2ACardUrl('')
    setA2AToken('')
    void run(async () => {
      await loadTokens(id)
      setA2A(await api.getAgentA2A(id))
    })
  }

  const onMintToken = (agentId: string) =>
    void run(async () => {
      const res = await api.createAgentToken(agentId, tokenName.trim() || t('Agent token'))
      setSecret(res.secret)
      setTokenName('')
      setTokens((prev) => [res.token, ...prev])
    })

  const onRevokeToken = (agentId: string, tokenId: string) =>
    void run(async () => {
      await api.deleteAgentToken(agentId, tokenId)
      setTokens((prev) => prev.filter((tok) => tok.id !== tokenId))
    })

  const onSetSwitch = (on: boolean) =>
    void run(async () => {
      const res = await api.setA2ASetting(on)
      a2aSwitchRead.setData(res.enabled)
    })

  // Connecting and re-saving the token both PUT the card address with the typed token.
  const saveA2A = (agentId: string, cardUrl: string) =>
    void run(async () => {
      const c = await api.putAgentA2A(agentId, { card_url: cardUrl, token: a2aToken })
      setA2A(c)
      setA2AToken('')
    })
  const onConnectA2A = (agentId: string) => saveA2A(agentId, a2aCardUrl.trim())
  const onSaveA2AToken = (agentId: string) => a2a?.card_url && saveA2A(agentId, a2a.card_url)

  const onSetA2AEnabled = (agentId: string, enabled: boolean) =>
    void run(async () => {
      setA2A(await api.putAgentA2A(agentId, { enabled }))
    })

  const onDisconnectA2A = (agentId: string) =>
    void run(async () => {
      await api.deleteAgentA2A(agentId)
      setA2A({
        connected: false,
        enabled: false,
        credential_set: false,
        open_delegations: 0,
      })
      setA2AToken('')
    })

  return (
    <SettingsSection {...cardCopy('agent-accounts')}>
      {!connected && (
        <div className="py-3">
          <Notice tone="info">{t('Agent accounts need a connection to your server.')}</Notice>
        </div>
      )}

      {isOwner && (
        <SettingRow
          {...rowCopy('agent-accounts', 'a2aSwitch')}
          scope="server"
          control={<Switch checked={switchOn} disabled={!connected || busy} onChange={onSetSwitch} label={t('Allow A2A delegation on this server')} hideLabel />}
        />
      )}

      {error && (
        <div className="py-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}

      <AgentAccountsGuide />

      <form onSubmit={onCreate} className="flex items-center gap-2.5 py-4" data-agent-create>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('New agent name (e.g. Chore manager)')}
          disabled={!connected || busy}
          aria-label={t('Agent name')}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="primary" size="sm" className="shrink-0 whitespace-nowrap" disabled={!connected || busy || !name.trim()}>
          {t('Create agent')}
        </Button>
      </form>

      {agents.length === 0 ? (
        <AgentsEmpty />
      ) : (
        agents.map((a) => {
          const isOpen = selectedId === a.id
          const initial = (a.name.trim()[0] || 'A').toUpperCase()
          return (
            <div key={a.id} className="py-4" data-agent-row={a.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-meta font-semibold ${a.disabledAt ? 'bg-sunken text-faint' : 'bg-accent-soft text-on-accent-soft'}`}
                  >
                    {initial}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`truncate text-body font-medium ${a.disabledAt ? 'text-muted line-through' : 'text-strong'}`}>{a.name}</span>
                      <Badge hue="slate">{t('Agent')}</Badge>
                      {a.disabledAt && <Badge hue="orange">{t('Disabled')}</Badge>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button variant={isOpen ? 'secondary' : 'ghost'} size="sm" className="whitespace-nowrap" disabled={!connected || busy} onClick={() => onSelect(a.id)}>
                    {isOpen ? t('Close') : t('Manage')}
                  </Button>
                </div>
              </div>

              {isOpen && (
                <Dialog title={a.name} onClose={() => onSelect(a.id)} size="lg" placement="side" testId={`agent-detail-${a.id}`}>
                <div className="space-y-6" data-agent-detail={a.id}>
                  <AgentTokens
                    agentId={a.id}
                    connected={connected}
                    busy={busy}
                    tokens={tokens}
                    tokenName={tokenName}
                    setTokenName={setTokenName}
                    onMintToken={onMintToken}
                    onRevokeToken={onRevokeToken}
                    secret={secret}
                    onSecretDone={() => setSecret(null)}
                  />
                  <AgentProjects agentId={a.id} agentName={a.name} connected={connected} />
                  <A2AEditor
                    agentId={a.id}
                    connected={connected}
                    busy={busy}
                    switchOn={switchOn}
                    a2a={a2a}
                    a2aCardUrl={a2aCardUrl}
                    setA2ACardUrl={setA2ACardUrl}
                    a2aToken={a2aToken}
                    setA2AToken={setA2AToken}
                    onSetA2AEnabled={onSetA2AEnabled}
                    onSaveA2AToken={onSaveA2AToken}
                    onDisconnectA2A={onDisconnectA2A}
                    onConnectA2A={onConnectA2A}
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-soft pt-4">
                    <Button variant="secondary" size="sm" disabled={!connected || busy} onClick={() => onToggleDisable(a)}>
                      {a.disabledAt ? t('Reactivate') : t('Disable')}
                    </Button>
                    <Button variant="danger" size="sm" disabled={!connected || busy} onClick={() => onDelete(a)}>
                      {t('Delete')}
                    </Button>
                  </div>
                </div>
                </Dialog>
              )}
            </div>
          )
        })
      )}
    </SettingsSection>
  )
}

/** Settings → AI → Agent accounts: its own page, so the connected apps page stays short. */
export function AgentAccountsPage({ isOwner }: { isOwner: boolean }) {
  const connected = useOnline()
  return <AgentAccountsSection connected={connected} isOwner={isOwner} />
}
