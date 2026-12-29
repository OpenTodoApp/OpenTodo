import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Badge, Button, Dialog, DialogFooter, Field, Icon, Input, Notice, SettingRow, SettingsSection, StatusIndicator, Switch, toneForHue, useCopy } from '../ui'
import { SecretReveal } from './TokensSection'
import { api, ApiError } from '../lib/api'
import { useLoaded } from '../lib/useLoaded'
import { useAction } from '../lib/useAction'
import type { A2AConnection, AgentAccount, AgentWorkspaceAccess } from '../lib/types'
import { type ApiToken, connectionSnippet } from '../lib/assistants'
import { useMemberships, useProjects } from '../lib/localData'
import type { ProjectRole } from '../lib/types'
import { t } from '../lib/i18n'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { formatInstant } from '../lib/dates'
import { useOnline } from '../lib/online'
import { AiAccessLine } from './AiAccessLine'
import { useCurrentWorkspace } from './WorkspaceControl'
import { loadAiAccess, useAiAccess } from '../lib/aiAccess'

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
    <details className="group space-y-3 border-t border-soft pt-4" data-agent-a2a>
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-focus">
        <div className="flex items-center gap-2">
          <span className="text-faint transition-transform group-open:rotate-90"><Icon name="chevron-right" size="sm" /></span>
          <div>
            <h4 className="text-meta font-semibold text-strong">{t('Hand tasks to another service')}</h4>
            <p className="text-meta text-muted">{t('Pass the tasks assigned to this agent on to a remote agent (A2A).')}</p>
          </div>
        </div>
        {a2a?.connected ? (
          <StatusIndicator tone={toneForHue(a2a.enabled && switchOn ? 'green' : 'slate')}>{a2a.enabled && switchOn ? t('Connected') : t('Paused')}</StatusIndicator>
        ) : (
          <StatusIndicator tone={toneForHue('slate')}>{t('Not connected')}</StatusIndicator>
        )}
      </summary>
      {!switchOn && <Notice tone="info">{t('The server owner has not let agents hand tasks to other services.')}</Notice>}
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
    </details>
  )
}

/**
 * The projects an agent works in: a switch for all your projects of the current
 * workspace (agent-project-access), then each of yours it may join, with a switch
 * (agent-accounts). With the first on, turning one project off leaves the agent out of it.
 */
function AgentProjects({ agentId, agentName, connected }: { agentId: string; agentName: string; connected: boolean }) {
  const projects = useProjects()
  const memberships = useMemberships()
  const { workspace, name: workspaceName, all: everyWorkspace } = useCurrentWorkspace()
  const workspaceId = everyWorkspace ? undefined : workspace?.id
  const { busy, error, run } = useAction({ describe: (err) => (err instanceof ApiError ? err.message : t('Could not reach the server.')) })
  const joined = useLoaded(async () => new Map((await api.listAgentProjects(agentId)).projects.map((p) => [p.id, p.role])), [agentId],
    { initial: new Map<string, ProjectRole>(), when: connected })
  const access = useLoaded(async () => (workspaceId ? api.getAgentWorkspaceAccess(agentId, workspaceId) : null), [agentId, workspaceId],
    { initial: null as AgentWorkspaceAccess | null, when: connected })
  const roles = new Map(memberships.map((m) => [m.projectId, m.role]))
  // Projects you may share: your own, and shared ones where you are an admin.
  const mine = projects.filter((p) => !p.archived && ['owner', 'admin'].includes(roles.get(p.id) ?? 'owner'))
  const allOn = !!access.data?.allProjects
  const reload = async () => joined.setData(new Map((await api.listAgentProjects(agentId)).projects.map((p) => [p.id, p.role])))
  const setAll = (on: boolean) =>
    void run(async () => {
      if (!workspaceId) return
      access.setData(await api.setAgentWorkspaceAccess(agentId, workspaceId, { allProjects: on }))
      await reload()
    })
  const toggle = (projectId: string, on: boolean) =>
    void run(async () => {
      const left = access.data?.leftOut ?? []
      if (allOn && workspaceId && (on ? left.includes(projectId) : !left.includes(projectId))) {
        const leftOut = on ? left.filter((id) => id !== projectId) : [...left, projectId]
        access.setData(await api.setAgentWorkspaceAccess(agentId, workspaceId, { allProjects: true, leftOut }))
      }
      if (on && !allOn) await api.addMemberById(projectId, agentId, 'editor')
      else if (!on && joined.data.has(projectId) && !allOn) await api.removeMember(projectId, agentId)
      await reload()
    })
  return (
    <div className="space-y-3" data-agent-projects>
      <div>
        <h4 className="text-meta font-semibold text-strong">{t('Projects')}</h4>
        <p className="text-meta text-muted">{t('Where the agent works. Its tasks can be assigned to it there.')}</p>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {workspaceId && (
        <div className="flex items-center justify-between gap-2 rounded-control border border-soft bg-surface px-3 py-2 text-meta" data-agent-all-projects>
          <span className="user-text min-w-0 truncate font-medium text-default">{t('All your projects in {workspace}', { workspace: workspaceName })}</span>
          <Switch checked={allOn} disabled={!connected || busy || access.data === null} onChange={setAll}
            label={t('{agent} works in all your projects in {workspace}', { agent: agentName, workspace: workspaceName })} hideLabel />
        </div>
      )}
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
      {mine.length > 0 && joined.data.size === 0 && !allOn && <p className="text-meta text-muted" data-agent-no-projects>{t('It sees nothing until it works in a project.')}</p>}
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
    <div className="space-y-3" data-agent-tokens>
      <div>
        <h4 className="text-meta font-semibold text-strong">{t('API tokens')}</h4>
        <p className="text-meta text-muted">{t('The agent signs in with a token. It sees only the projects above.')}</p>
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

/** The steps of New agent (ai-settings-clarity D4). */
type NewAgentStep = 1 | 2 | 3
const NAME_MAX = 60

/**
 * New agent (ai-settings "Guided agent set-up"): a name, the projects it works in, then its
 * first token with the endpoint and a snippet. The agent exists from the end of step 1, so
 * closing later keeps it and the projects chosen so far. Every step needs a connection.
 */
export function NewAgentDialog({ connected, isOwner, onCreated, onClose }: {
  connected: boolean
  isOwner: boolean
  onCreated: (agent: AgentAccount) => void
  onClose: () => void
}) {
  const [step, setStep] = useState<NewAgentStep>(1)
  const [name, setName] = useState('')
  const [agent, setAgent] = useState<AgentAccount | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const shared = useAiAccess()
  const { copy, copied } = useCopy()
  const { busy, error, run } = useAction({ describe: (err) => (err instanceof ApiError ? err.message : t('Could not reach the server.')) })
  const minted = useRef(false)
  const off = !connected || busy

  const create = (e?: FormEvent) => {
    e?.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    void run(async () => {
      const created = await api.createAgent(trimmed)
      setAgent(created)
      onCreated(created)
      setStep(2)
    })
  }
  // Step 3 makes the agent's first token once, on entering it.
  useEffect(() => {
    if (step !== 3 || !agent || minted.current) return
    minted.current = true
    void run(async () => {
      const res = await api.createAgentToken(agent.id, t('Agent token'))
      setSecret(res.secret)
    })
    void loadAiAccess(connected).catch(() => {})
  }, [step, agent, run, connected])

  const endpoint = shared.status?.endpoint ?? ''
  const snippet = connectionSnippet(endpoint, secret)
  const steps: { n: NewAgentStep; label: string }[] = [{ n: 1, label: t('Name') }, { n: 2, label: t('Projects') }, { n: 3, label: t('Token') }]
  return (
    <Dialog title={t('New agent')} onClose={onClose} size="md" testId="new-agent">
      <ol className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta" data-agent-steps>
        {steps.map((st) => (
          <li key={st.n} aria-current={st.n === step ? 'step' : undefined} data-agent-step={st.n}
            className={`flex items-center gap-1.5 ${st.n === step ? 'font-semibold text-strong' : 'text-muted'}`}>
            <span aria-hidden className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-meta ${st.n === step ? 'bg-accent-soft text-on-accent-soft' : 'bg-sunken'}`}>{st.n}</span>
            {st.label}
          </li>
        ))}
      </ol>
      {!connected && <div className="mb-3"><Notice>{t('Agent accounts need a connection to your server.')}</Notice></div>}
      {error && <div className="mb-3"><Notice tone="danger">{error}</Notice></div>}
      {step === 1 && (
        <form className="space-y-4" onSubmit={create} data-agent-create>
          <Field label={t('Name')} description={t('Shown on the tasks it takes and the changes it makes.')}>
            <Input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Chore manager')} aria-label={t('Agent name')} disabled={off} data-autofocus />
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
            <Button type="submit" variant="primary" busy={busy} disabled={!connected || !name.trim()}>{t('Continue')}</Button>
          </DialogFooter>
        </form>
      )}
      {step === 2 && agent && (
        <div className="space-y-4">
          <AgentProjects agentId={agent.id} agentName={agent.name} connected={connected} />
          <DialogFooter>
            <Button variant="primary" disabled={!connected} onClick={() => setStep(3)}>{t('Continue')}</Button>
          </DialogFooter>
        </div>
      )}
      {step === 3 && agent && (
        <div className="space-y-4" data-agent-token-step>
          {secret ? <div data-agent-secret><SecretReveal what={t('token')} secret={secret} /></div> : <p className="text-meta text-muted">{t('Making its token…')}</p>}
          {endpoint && (
            <div className="space-y-2">
              <p className="text-meta text-muted">{t('Give your agent the endpoint and the token:')}</p>
              <code className="block break-all rounded-control border border-default bg-sunken px-3 py-2 font-mono text-meta text-default" data-agent-endpoint>{endpoint}</code>
              <pre tabIndex={0} aria-label={t('Configuration')} className="overflow-x-auto rounded-control bg-sunken p-2 font-mono text-meta text-default focus-visible:outline-2 focus-visible:outline-focus" data-scroll-x data-agent-snippet>{snippet}</pre>
              <Button size="sm" variant="ghost" icon="copy" onClick={() => void copy(snippet, 'snippet')}>{copied ? t('Copied') : t('Copy configuration')}</Button>
            </div>
          )}
          <AiAccessLine isOwner={isOwner} load={false} />
          <DialogFooter>
            <Button variant="primary" onClick={onClose}>{t('Done')}</Button>
          </DialogFooter>
        </div>
      )}
    </Dialog>
  )
}

/** Where an agent works, under its name in the list: "Works in Home, Garden" or "Works in no project". */
function AgentWorksIn({ agentId, connected }: { agentId: string; connected: boolean }) {
  const projects = useProjects()
  const ids = useLoaded(async () => (await api.listAgentProjects(agentId)).projects.map((p) => p.id), [agentId], { initial: null as string[] | null, when: connected })
  if (!ids.data) return null
  const names = ids.data.map((id) => projects.find((p) => p.id === id)?.name).filter((n): n is string => !!n)
  return <span className="block truncate text-meta text-muted" data-agent-works-in>{names.length ? t('Works in {projects}', { projects: names.join(', ') }) : t('Works in no project')}</span>
}

function AgentsEmpty({ onNew, disabled }: { onNew: () => void; disabled: boolean }) {
  return (
    <div className="flex items-start gap-3.5 py-5" data-agents-empty>
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sunken text-muted">
        <Icon name="users" size="sm" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <p className="text-body font-medium text-strong">{t('No agent accounts yet')}</p>
        <Button variant="primary" size="sm" icon="plus" disabled={disabled} onClick={onNew} data-agent-new>{t('New agent')}</Button>
      </div>
    </div>
  )
}

/**
 * Settings → AI → Agent accounts (OpenSpec changes agent-accounts, a2a-dispatch and
 * ai-settings-clarity D4): the agents first, New agent as a guided dialog, and each
 * agent's panel with its projects, tokens, what it may do and handing tasks on.
 * The owner's switch for handing tasks to other services closes the page.
 */
export function AgentAccountsSection({ connected, isOwner }: { connected: boolean; isOwner: boolean }) {
  const [creating, setCreating] = useState(false)
  // Bumped when a dialog or panel closes, so each row reads where its agent works again.
  const [refresh, setRefresh] = useState(0)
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
      setRefresh((n) => n + 1)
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

  const newAgent = <Button variant="primary" size="sm" icon="plus" disabled={!connected} onClick={() => setCreating(true)} data-agent-new>{t('New agent')}</Button>
  return (
    <>
    <SettingsSection {...cardCopy('agent-accounts')}>
      {!connected && (
        <div className="py-3">
          <Notice tone="info">{t('Agent accounts need a connection to your server.')}</Notice>
        </div>
      )}

      {error && (
        <div className="py-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}

      {agents.length === 0 ? (
        <AgentsEmpty onNew={() => setCreating(true)} disabled={!connected} />
      ) : (
        agents.map((a) => {
          const isOpen = selectedId === a.id
          const initial = (a.name.trim()[0] || 'A').toUpperCase()
          return (
            <div key={a.id} data-agent-row={a.id}>
              {/* The row opens the agent (settings-ai 2.2): its name and state, and everything else in the drawer. */}
              <button type="button" className="-mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 rounded-control px-3 py-3.5 text-start hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
                disabled={!connected || busy} onClick={() => onSelect(a.id)} aria-expanded={isOpen} data-agent-open={a.id}>
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-meta font-semibold ${a.disabledAt ? 'bg-sunken text-faint' : 'bg-accent-soft text-on-accent-soft'}`}
                >
                  {initial}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`truncate text-body font-medium ${a.disabledAt ? 'text-muted' : 'text-strong'}`}>{a.name}</span>
                    {a.disabledAt && <Badge hue="orange">{t('Disabled')}</Badge>}
                  </span>
                  <AgentWorksIn key={refresh} agentId={a.id} connected={connected} />
                </span>
                <Icon name="chevron-right" size="sm" className="shrink-0 text-faint rtl:rotate-180" />
              </button>

              {isOpen && (
                <Dialog title={a.name} onClose={() => onSelect(a.id)} size="lg" placement="side" testId={`agent-detail-${a.id}`}>
                <div className="space-y-6" data-agent-detail={a.id}>
                  <AgentProjects agentId={a.id} agentName={a.name} connected={connected} />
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
                  <AiAccessLine isOwner={isOwner} />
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
      {agents.length > 0 && <div className="py-3">{newAgent}</div>}
    </SettingsSection>
    {isOwner && agents.length > 0 && (
      <SettingsSection title={t('For everyone on this server')} testId="agents-server-section">
        <SettingRow {...rowCopy('agent-accounts', 'a2aSwitch')} scope="server"
          control={<Switch checked={switchOn} disabled={!connected || busy} onChange={onSetSwitch} label={t('Agents may forward tasks')} hideLabel />} />
      </SettingsSection>
    )}
    {creating && (
      <NewAgentDialog connected={connected} isOwner={isOwner} onClose={() => { setCreating(false); setRefresh((n) => n + 1) }}
        onCreated={(created) => agentsRead.setData((prev) => [...prev, created])} />
    )}
    </>
  )
}

/** Settings → AI → Agent accounts. */
export function AgentAccountsPage({ isOwner }: { isOwner: boolean }) {
  const connected = useOnline()
  return <AgentAccountsSection connected={connected} isOwner={isOwner} />
}
