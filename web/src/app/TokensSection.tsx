import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import type { ApiToken, TokenScope } from '../lib/assistants'
import { Button, Dialog, DialogFooter } from '../ui'
import { Badge } from '../ui'
import { Field, Input } from '../ui'
import { Icon } from '../ui'
import { ConfirmDialog } from '../ui'
import { EmptyState } from '../ui'
import { ListRow } from '../ui'
import { Notice, RadioGroup, useCopy } from '../ui'
import { useWorkspaceChoices, WorkspaceChoice } from './WorkspaceChoice'
import { SettingRow, SettingsSection } from '../ui'
import type { HueName } from '../ui'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { addDaysISO, formatInstant, todayISO } from '../lib/dates'
import { t } from '../lib/i18n'
import { useOnline } from '../lib/online'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { useSettingsPending } from './settingsPending'
import { resumable, useResume } from './reauthResume'
import { messageOf } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { AiAccessLine } from './AiAccessLine'

/**
 * A secret shown once, with a copy action (API tokens, app passwords). The parent
 * keeps it until the user is done; it is never shown again (web-app "Token shown once").
 */
export function SecretReveal({ what, secret, testId }: { what: string; secret: string; testId?: string }) {
  const { copy, copied, failed } = useCopy()
  return (
    <div className="space-y-2" data-testid="secret-reveal">
      <Notice tone="success">{t('Copy this {what} now. It will not be shown again.', { what })}</Notice>
      <div className="flex items-center gap-2">
        <code tabIndex={0} data-testid={testId} className="min-w-0 flex-1 break-all rounded-control border border-default bg-sunken px-3 py-2 font-mono text-meta text-default">{secret}</code>
        <Button size="sm" icon="copy" onClick={() => void copy(secret)}>{copied ? t('Copied') : t('Copy')}</Button>
      </div>
      {failed && <p className="text-meta text-muted">{t('Copying is blocked here; select the text above and copy it.')}</p>}
    </div>
  )
}

const SCOPE_HUE: Record<TokenScope, HueName> = { full: 'slate', read: 'blue', agent: 'violet', admin: 'red' }
const day = (ms: number) => formatInstant(ms, 'date')

/** The scope badge of a token row (account-access "API tokens in Settings"). */
export function scopeBadge(scope: TokenScope | undefined): string {
  if (scope === 'read') return t('Read only')
  if (scope === 'agent') return t('AI app')
  if (scope === 'admin') return t('Admin')
  return t('Full access')
}

/** A coarse day: "today", "yesterday", then the date in the user's format. */
export function coarseDay(ms: number, now = Date.now()): string {
  const d = todayISO(new Date(ms))
  const today = todayISO(new Date(now))
  if (d === today) return t('today')
  if (d === addDaysISO(today, -1)) return t('yesterday')
  return day(ms)
}

/** "Created 3 Oct · Last used today" (or "· Never used"). */
export function tokenMeta(token: ApiToken, now = Date.now()): string {
  return token.lastUsedAt
    ? t('Created {day} · Last used {used}', { day: day(token.createdAt), used: coarseDay(token.lastUsedAt, now) })
    : t('Created {day} · Never used', { day: day(token.createdAt) })
}

/** The scopes offered in the create dialog, each with one line saying what it allows. */
const SCOPES: { scope: TokenScope; label: () => string; line: () => string }[] = [
  { scope: 'full', label: () => t('Full access'), line: () => t('Everything you can do, except sign-in credentials and administration.') },
  { scope: 'read', label: () => t('Read only'), line: () => t('Reads everything you can; every change is refused.') },
  { scope: 'agent', label: () => t('AI app'), line: () => t('An AI app or agent changes tasks only through its tools, while you and the server owner allow it.') },
  { scope: 'admin', label: () => t('Admin'), line: () => t('Full access plus credentials and administration. Keep it like a password.') },
]

export interface TokensViewProps {
  tokens: ApiToken[] | null
  name: string
  scope: TokenScope
  secret: string | null
  error: string | null
  /** The "New token" dialog is open (form, then the one-time secret). */
  creating?: boolean
  busy?: boolean
  onNameChange: (name: string) => void
  onScopeChange: (scope: TokenScope) => void
  /** The account's workspaces; the choice is offered when there are two or more (token-workspaces). */
  workspaces?: { id: string; name: string }[]
  /** The chosen workspaces, or null for every workspace. */
  only?: string[] | null
  onOnlyChange?: (only: string[] | null) => void
  onCreate: () => void
  onRevoke: (token: ApiToken) => void
  onNew?: () => void
  onCloseNew?: () => void
  /** No connection: the last loaded list stays, actions are disabled. */
  offline?: boolean
  now?: number
  /** Owns the server: the AI app scope's access line offers the owner's switches (ai-settings-clarity D3). */
  isOwner?: boolean
}

/** The names of a token's workspaces, "Only Work, Side" (token-workspaces). */
export function workspaceNames(ids: string[], all: { id: string; name: string }[] = []): string {
  const names = ids.map((id) => all.find((w) => w.id === id)?.name ?? t('a removed workspace'))
  return t('Only {names}', { names: names.join(', ') })
}

/** Pure rendering of Settings → Integrations → API tokens; state lives in TokensSection. */
export function TokensView(p: TokensViewProps) {
  useDateTimeFormat()
  const newButton = <Button variant="primary" size="sm" icon="plus" disabled={p.offline} onClick={p.onNew}>{t('New token')}</Button>
  return (
    <SettingsSection {...cardCopy('tokens', { values: { header: 'Authorization: Bearer <token>' } })} testId="tokens-panel">
      {p.error && <Notice tone="danger">{p.error}</Notice>}
      {p.tokens && p.tokens.length === 0 && (
        <EmptyState icon="key-round" title={t('No API tokens yet')}
          body={t('A token lets a script, the ot command or an AI app use your tasks without your password. You can revoke it any time.')}
          control={newButton} />
      )}
      {p.tokens && p.tokens.length > 0 && (
        <div className="-mx-3">
          {p.tokens.map((token) => (
            <ListRow key={token.id} leading={<Icon name="key-round" size="md" />} label={<span data-token-name>{token.name}</span>}
              meta={<span data-token-meta>{tokenMeta(token, p.now)}{token.workspaces && <> · <span data-token-workspaces>{workspaceNames(token.workspaces, p.workspaces)}</span></>}</span>}
              badges={<Badge hue={SCOPE_HUE[token.scope ?? 'full']}>{scopeBadge(token.scope)}</Badge>}
              menu={<Button variant="ghost" size="sm" disabled={p.offline} aria-label={t('Revoke {name}', { name: token.name })} onClick={() => p.onRevoke(token)} data-token-revoke>{t('Revoke')}</Button>} />
          ))}
        </div>
      )}
      {p.tokens && p.tokens.length > 0 && (
        <SettingRow {...rowCopy('tokens', 'new')} control={newButton} />
      )}
      {p.creating && (
        <Dialog title={p.secret ? t('Token created') : t('New API token')} onClose={() => p.onCloseNew?.()} size="md">
          {p.secret ? (
            <div className="space-y-4">
              <SecretReveal what={t('token')} secret={p.secret} />
              <div className="flex justify-end"><Button variant="primary" onClick={p.onCloseNew}>{t('Done')}</Button></div>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={(e: FormEvent) => { e.preventDefault(); p.onCreate() }}>
              <Field label={t('Name')} description={t('Something you will recognise later, such as the device or script.')}>
                <Input aria-label={t('Token name')} placeholder={t('e.g. laptop CLI')} value={p.name} onChange={(e) => p.onNameChange(e.target.value)} data-autofocus />
              </Field>
              <RadioGroup label={t('Access')} variant="cards" name="token-scope" dataKey="token-scope" value={p.scope} onChange={p.onScopeChange}
                options={SCOPES.map((o) => ({ value: o.scope, label: o.label(), description: o.line() }))} />
              {p.scope === 'agent' && <AiAccessLine isOwner={!!p.isOwner} />}
              {p.scope === 'admin' && (
                <Notice tone="warning">
                  {t('An admin token can turn off two-factor authentication, create more tokens and app passwords, manage accounts and change single sign-on and other secret settings, without your password or a code. Create one only for a script that needs it, keep it like a password and revoke it when you are done.')}
                </Notice>
              )}
              {(p.workspaces?.length ?? 0) > 1 && <WorkspaceChoice workspaces={p.workspaces!} only={p.only ?? null} onChange={(v) => p.onOnlyChange?.(v)} />}
              {p.scope === 'full' && <p className="text-meta text-muted" data-obsidian-hint>{t('For the Obsidian plugin, create a full token named after the device.')}</p>}
              {p.error && <Notice tone="danger">{p.error}</Notice>}
              <DialogFooter>
                <Button variant="ghost" onClick={p.onCloseNew}>{t('Cancel')}</Button>
                <Button variant="primary" type="submit" busy={p.busy}>{t('Create token')}</Button>
              </DialogFooter>
            </form>
          )}
        </Dialog>
      )}
    </SettingsSection>
  )
}

/** Settings → API tokens. `reloadKey` changes when another section created a token. */
export function TokensSection({ reloadKey = 0, isOwner = false }: { reloadKey?: number; isOwner?: boolean }) {
  const [tokens, setTokens] = useState<ApiToken[] | null>(null)
  useSettingsPending(tokens === null)
  const [name, setName] = useState('')
  const [scope, setScope] = useState<TokenScope>('full')
  const [only, setOnly] = useState<string[] | null>(null)
  const workspaces = useWorkspaceChoices()
  const [secret, setSecret] = useState<string | null>(null)
  const { busy, error, setError, run } = useAction({ describe: messageOf })
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<ApiToken | null>(null)
  const online = useOnline()

  const load = useCallback(async () => {
    try {
      setTokens((await api.listTokens()).tokens)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('You are offline. Tokens are managed on your server.'))
    }
  }, [setError])
  useEffect(() => {
    void load()
  }, [load, reloadKey])

  const create = (tokenName: string, tokenScope: TokenScope, tokenOnly: string[] | null) => run(async () => {
    if (tokenOnly && tokenOnly.length === 0) throw new Error(t('Choose at least one workspace.'))
    const res = await resumable('api-token', { name: tokenName, scope: tokenScope, only: tokenOnly },
      () => api.createToken(tokenName || 'API token', tokenScope, tokenOnly ?? undefined))
    setSecret(res.secret)
    setName('')
    await load()
  })

  // Back from "Confirm with SSO": the dialog opens again and the token is created (sso-reauth-resume).
  useResume('api-token', (input) => {
    const tokenName = typeof input.name === 'string' ? input.name : ''
    const tokenScope = SCOPES.some((o) => o.scope === input.scope) ? input.scope as TokenScope : 'full'
    const tokenOnly = Array.isArray(input.only) ? input.only : null
    setName(tokenName)
    setScope(tokenScope)
    setOnly(tokenOnly)
    setSecret(null)
    setCreating(true)
    void create(tokenName, tokenScope, tokenOnly)
  })

  return (
    <>
      <TokensView isOwner={isOwner}
        tokens={tokens} name={name} scope={scope} secret={secret} error={error} creating={creating} busy={busy} offline={!online}
        onNameChange={setName} onScopeChange={setScope} workspaces={workspaces} only={only} onOnlyChange={setOnly}
        onNew={() => { setError(null); setSecret(null); setCreating(true) }}
        onCloseNew={() => { setCreating(false); setSecret(null); setName(''); setScope('full'); setOnly(null) }}
        onCreate={() => void create(name, scope, only)}
        onRevoke={setRevoking}
      />
      {revoking && (
        <ConfirmDialog title={t('Revoke “{name}”?', { name: revoking.name })} confirmLabel={t('Revoke token')}
          consequence={t('Scripts, apps and assistants using this token stop working at once. You cannot undo this.')}
          onConfirm={() => api.deleteToken(revoking.id).then(load)} onCancel={() => setRevoking(null)} />
      )}
    </>
  )
}
