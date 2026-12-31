// What AI may do (OpenSpec change ai-settings-clarity, design D3): one line wherever
// access is given (AI apps, an agent's panel, the token dialog), the switch that keeps
// it from "read and change" and whose it is, and that switch in place when it is the
// viewer's or they own the server. Offline it shows the last answer, switches disabled.
import { useEffect } from 'react'
import { Notice, SettingRow, StatusIndicator, Switch } from '../ui'
import { api } from '../lib/api'
import { aiAccess, loadAiAccess, publishAiAccess, useAiAccess, type AiAccessState } from '../lib/aiAccess'
import { describeAssistantsError } from '../lib/assistants'
import { useEncryption } from '../lib/e2ee'
import { t } from '../lib/i18n'
import { useOnline } from '../lib/online'
import { usePeopleEnabled } from '../lib/peoplePrefs'
import { useAction } from '../lib/useAction'

export interface AiAccessLineProps {
  /** Owns the server (not hosted): the owner's switches are theirs to turn on. */
  isOwner: boolean
  /** Offer the owner's missing switch here; off where the page already shows them. */
  ownerSwitches?: boolean
  /** Read the switches on mount; off where the page reads them itself. */
  load?: boolean
  /** The switches as a page that holds them passes them, instead of the shared state. */
  state?: AiAccessState
  /** The viewer's switch, as a page that holds it changes it. */
  onMine?: (allow: boolean) => void
  /** False offline or while the server is unreachable, when the page knows better than the browser. */
  connected?: boolean
}

export function AiAccessLine({ isOwner, ownerSwitches = true, load = true, state, onMine, connected }: AiAccessLineProps) {
  const online = useOnline()
  const fromStore = useAiAccess()
  const shared = state ?? fromStore
  // An encrypted account's people are readable on its devices only.
  const encrypted = useEncryption().enabled
  const people = usePeopleEnabled() && !encrypted
  const { busy, error, run } = useAction({ describe: describeAssistantsError })
  useEffect(() => { if (load) void loadAiAccess(online).catch(() => {}) }, [load, online])
  const { answer, missing } = aiAccess(shared)
  const disabled = !(connected ?? online) || busy
  const words = { none: t('Nothing'), read: t('Read your tasks'), change: t('Read and change your tasks') }[answer]
  const why = missing === 'endpoint'
    ? (isOwner ? t('Your server switch “AI apps may connect” is off.') : t('The server owner has not let AI apps connect. Ask them to turn it on.'))
    : missing === 'owner-writes'
      ? (isOwner ? t('Your server switch “AI may change tasks” is off.') : t('The server owner has not allowed changes. Ask them to turn it on.'))
      : missing === 'mine' ? t('Your switch is off.') : undefined

  const setEndpoint = (on: boolean) => void run(async () => publishAiAccess({ status: await api.setMcpSettings(on) }))
  const setOwnerWrites = (on: boolean) => void run(async () => publishAiAccess({ status: await api.setMcpWrites(on) }))
  const setPeople = (on: boolean) => void run(async () => publishAiAccess({ access: await api.setAgentPeople(on) }))
  const setMine = onMine ?? ((on: boolean) => void run(async () => publishAiAccess({ access: await api.setAgentAccess(on) })))

  return (
    <div role="group" aria-label={t('What AI may do')} className="divide-y divide-soft" data-ai-access={shared.status ? answer : undefined} data-ai-access-missing={shared.status && missing ? missing : undefined}>
      <SettingRow label={t('What AI may do')} description={shared.status ? why : undefined}
        status={shared.status ? <StatusIndicator tone={answer === 'change' ? 'ok' : answer === 'read' ? 'warn' : 'off'}>{words}</StatusIndicator> : undefined} />
      {isOwner && ownerSwitches && missing === 'endpoint' && shared.status && (
        <SettingRow label={t('AI apps may connect')} scope="server"
          control={<Switch checked={false} disabled={disabled} onChange={setEndpoint} label={t('AI apps may connect')} hideLabel />} />
      )}
      {isOwner && ownerSwitches && missing === 'owner-writes' && (
        <SettingRow label={t('AI may change tasks')} scope="server"
          control={<Switch checked={false} disabled={disabled} onChange={setOwnerWrites} label={t('AI may change tasks')} hideLabel />} />
      )}
      {shared.status?.enabled && (
        <SettingRow label={t('Let AI apps and agents change my tasks')}
          control={<Switch checked={!!shared.access?.allow_writes} disabled={disabled || !shared.access} onChange={setMine} label={t('Let AI apps and agents change my tasks')} hideLabel />} />
      )}
      {people && shared.status?.enabled && shared.access?.allow_people !== undefined && (
        <SettingRow label={t('Let AI apps see my people')}
          control={<Switch checked={shared.access.allow_people} disabled={disabled} onChange={setPeople} label={t('Let AI apps see my people')} hideLabel />} />
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  )
}
