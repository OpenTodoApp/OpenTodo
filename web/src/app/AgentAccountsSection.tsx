import { useCallback, useState } from 'react'
import { Button, Input, Notice, SettingsSection, Switch } from '../ui'
import { SecretReveal } from './TokensSection'
import { api, ApiError } from '../lib/api'
import { useLoaded } from '../lib/useLoaded'
import { useAction } from '../lib/useAction'
import type { A2AConnection, AgentAccount } from '../lib/types'
import type { ApiToken } from '../lib/assistants'
import { t } from '../lib/i18n'
import { cardCopy } from '../lib/settingsCopy'
import { formatInstant } from '../lib/dates'

/**
 * Settings → AI assistants → Agent accounts (OpenSpec changes `agent-accounts` and
 * `a2a-dispatch`): create, rename, disable, reactivate and delete human-owned agent
 * accounts, mint and revoke their `agent`-scoped API tokens, and connect an account to
 * a remote A2A agent. The owner also switches A2A delegation on or off for the server.
 */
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

  const onCreate = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    void run(async () => {
      const created = await api.createAgent(trimmed)
      agentsRead.setData((prev) => [...prev, created])
      setName('')
    })
  }

  const onToggleDisable = (a: AgentAccount) => void run(async () => {
    const updated = a.disabledAt ? await api.reactivateAgent(a.id) : await api.disableAgent(a.id)
    agentsRead.setData((prev) => prev.map((x) => (x.id === a.id ? updated : x)))
  })

  const onDelete = (a: AgentAccount) => void run(async () => {
    await api.deleteAgent(a.id)
    agentsRead.setData((prev) => prev.filter((x) => x.id !== a.id))
    if (selectedId === a.id) {
      setSelectedId(null)
      setTokens([])
      setA2A(null)
    }
  })

  const onSelect = (id: string) => {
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

  const onMintToken = (agentId: string) => void run(async () => {
    const res = await api.createAgentToken(agentId, tokenName.trim() || t('Agent token'))
    setSecret(res.secret)
    setTokenName('')
    setTokens((prev) => [res.token, ...prev])
  })

  const onRevokeToken = (agentId: string, tokenId: string) => void run(async () => {
    await api.deleteAgentToken(agentId, tokenId)
    setTokens((prev) => prev.filter((tok) => tok.id !== tokenId))
  })

  const onSetSwitch = (on: boolean) => void run(async () => {
    const res = await api.setA2ASetting(on)
    a2aSwitchRead.setData(res.enabled)
  })

  const onConnectA2A = (agentId: string) => void run(async () => {
    const c = await api.putAgentA2A(agentId, { card_url: a2aCardUrl.trim(), token: a2aToken })
    setA2A(c)
    setA2AToken('')
  })

  const onSaveA2AToken = (agentId: string) => void run(async () => {
    if (!a2a?.card_url) return
    const c = await api.putAgentA2A(agentId, { card_url: a2a.card_url, token: a2aToken })
    setA2A(c)
    setA2AToken('')
  })

  const onSetA2AEnabled = (agentId: string, enabled: boolean) => void run(async () => {
    setA2A(await api.putAgentA2A(agentId, { enabled }))
  })

  const onDisconnectA2A = (agentId: string) => void run(async () => {
    await api.deleteAgentA2A(agentId)
    setA2A({ connected: false, enabled: false, credential_set: false, open_delegations: 0 })
    setA2AToken('')
  })

  const a2aEditor = (agentId: string) => {
    const off = !connected || busy
    return (
      <div className="space-y-2">
        <span className="font-medium text-default">{t('A2A connection')}</span>
        {!switchOn && <Notice tone="info">{t('The server owner has not enabled A2A delegation.')}</Notice>}
        {isOwner && (
          <Switch checked={switchOn} disabled={!connected || busy} onChange={onSetSwitch} label={t('Allow A2A delegation on this server')} />
        )}
        {a2a?.connected ? (
          <>
            <div className="space-y-0.5 text-meta text-muted">
              <div className="truncate">{a2a.card_url}</div>
              <div>{t('Open tasks')}: {a2a.open_delegations}</div>
              {a2a.last_ok_at ? <div>{t('Last reply')}: {formatInstant(a2a.last_ok_at, 'datetime')}</div> : null}
            </div>
            {a2a.last_error && <Notice tone="danger">{a2a.last_error}</Notice>}
            <Switch checked={a2a.enabled} disabled={off || !switchOn} onChange={(v) => onSetA2AEnabled(agentId, v)} label={t('Send tasks to this agent')} />
            <div className="flex gap-2">
              <Input
                type="password"
                value={a2aToken}
                onChange={(e) => setA2AToken(e.target.value)}
                placeholder={t('Remote agent token')}
                aria-label={t('Remote agent token')}
                disabled={off}
              />
              <Button variant="secondary" size="sm" disabled={off || !a2aToken.trim()} onClick={() => onSaveA2AToken(agentId)}>
                {t('Save token')}
              </Button>
              <Button variant="ghost" size="sm" disabled={off} onClick={() => onDisconnectA2A(agentId)}>
                {t('Disconnect')}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Input
              value={a2aCardUrl}
              onChange={(e) => setA2ACardUrl(e.target.value)}
              placeholder="https://agent.example/.well-known/agent-card.json"
              aria-label={t('Agent card address')}
              disabled={off || !switchOn}
            />
            <Input
              type="password"
              value={a2aToken}
              onChange={(e) => setA2AToken(e.target.value)}
              placeholder={t('Remote agent token')}
              aria-label={t('Remote agent token')}
              disabled={off || !switchOn}
            />
            <Button variant="secondary" size="sm" disabled={off || !switchOn || !a2aCardUrl.trim() || !a2aToken.trim()} onClick={() => onConnectA2A(agentId)}>
              {t('Connect')}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <SettingsSection {...cardCopy('agent-accounts')}>
      {!connected && (
        <Notice tone="info">{t('Agent accounts need a connection to your server.')}</Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {secret && (
        <SecretReveal what={t('Agent token')} secret={secret} />
      )}
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('Agent name (e.g. Chore manager)')}
          disabled={!connected || busy}
          aria-label={t('Agent name')}
        />
        <Button variant="primary" disabled={!connected || busy || !name.trim()} onClick={onCreate}>
          {t('Create agent')}
        </Button>
      </div>
      {agents.length > 0 && (
        <ul className="divide-y divide-subtle rounded-control border border-default">
          {agents.map((a) => (
            <li key={a.id} className="space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-medium text-default">{a.name}</span>
                  <span className="ms-2 rounded-control bg-subtle px-1.5 py-0.5 text-meta text-muted">{t('Agent')}</span>
                  {a.disabledAt && <span className="ms-2 text-meta text-muted">{t('Disabled')}</span>}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" disabled={!connected || busy} onClick={() => onSelect(a.id)}>
                    {selectedId === a.id ? t('Hide tokens') : t('Tokens')}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!connected || busy} onClick={() => onToggleDisable(a)}>
                    {a.disabledAt ? t('Reactivate') : t('Disable')}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={!connected || busy} onClick={() => onDelete(a)}>
                    {t('Delete')}
                  </Button>
                </div>
              </div>
              {selectedId === a.id && (
                <div className="space-y-2 border-t border-subtle pt-2">
                  <div className="flex gap-2">
                    <Input
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value)}
                      placeholder={t('Token name')}
                      disabled={!connected || busy}
                      aria-label={t('Token name')}
                    />
                    <Button variant="secondary" size="sm" disabled={!connected || busy} onClick={() => onMintToken(a.id)}>
                      {t('New token')}
                    </Button>
                  </div>
                  {tokens.length > 0 && (
                    <ul className="space-y-1 text-meta">
                      {tokens.map((tok) => (
                        <li key={tok.id} className="flex items-center justify-between">
                          <span className="text-default">{tok.name}</span>
                          <Button variant="ghost" size="sm" disabled={!connected || busy} onClick={() => onRevokeToken(a.id, tok.id)}>
                            {t('Revoke')}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {a2aEditor(a.id)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
