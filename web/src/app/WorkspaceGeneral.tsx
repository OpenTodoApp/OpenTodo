// Settings → Workspaces → General (OpenSpec change workspaces-settings-v2, D3):
// the workspace's name, colour and icon for the owner and admins, then the
// danger zone: Transfer and Delete for the owner, Leave for everyone else. The
// default workspace has the identity only. settings-foundation D8: the name and colour
// save together with the save bar; the icon applies when picked. The owner opens
// the workspace's Fields… dialog from here (workspace-fields). Every member names
// the priority levels for themselves here (priority-names-per-workspace D3) and sets
// their own look in the workspace (workspace-look, lazy).
import { Suspense, useState } from 'react'
import { lazy } from '../lib/lazy'
import { Button, ConfirmDialog, Field, IconPicker, Input, Menu, Select, SettingRow, SettingsSection, Switch, useDraft } from '../ui'
import { setShownInAll } from '../lib/allWorkspaces'
import { useMembershipMap, useProjectsOfEveryWorkspace, useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { readAllHidden } from '../lib/workspaces'
import { SettingsSaveBar } from './SettingsSaveBar'
import { act, actionErrorMessage } from './actionError'
import { t } from '../lib/i18n'
import { useAction } from '../lib/useAction'
import type { Membership, Project, User, Workspace, WorkspaceMember } from '../lib/types'
import { workspaceApi } from '../lib/workspaceApi'
import { WorkspaceColours } from './NewWorkspaceDialog'
import { WorkspaceMark } from './WorkspaceControl'
import { cardCopy, rowCopy } from '../lib/settingsCopy'
import { manages } from './workspaceRoles'
import { WorkspacePrioritiesSection } from './PrioritiesSettings'

const WorkspaceLook = lazy(() => import('./WorkspaceLook'))
const FieldsDialog = lazy(() => import('./FieldsDialog').then((m) => ({ default: m.FieldsDialog })))

export function WorkspaceGeneral({ ws, members, user, online }: { ws: Workspace; members: WorkspaceMember[]; user: User; online: boolean }) {
  return (
    <div className="space-y-8">
      {manages(ws.role)
        ? <IdentitySection ws={ws} online={online} />
        : <p className="text-meta text-muted">{t('Only the owner and admins can change the name, colour and icon.')}</p>}
      <ShowInAllRow ws={ws} />
      <WorkspacePrioritiesSection workspace={ws.id} />
      <Suspense fallback={null}><WorkspaceLook ws={ws} /></Suspense>
      {ws.role === 'owner' && <FieldsRow ws={ws} />}
      {ws.default
        ? <p className="text-meta text-muted" data-default-workspace-note>{cardCopy('workspace-members', { variant: 'default' }).description}</p>
        : <DangerSection ws={ws} members={members} user={user} online={online} />}
    </div>
  )
}

/** The name and colour are one form with the save bar (settings-foundation D8); the icon applies when picked. */
export function IdentitySection({ ws, online }: { ws: Workspace; online: boolean }) {
  const form = useDraft({ name: ws.name, color: ws.color })
  const { busy, error, setError, run } = useAction({ describe: actionErrorMessage })
  const name = form.draft.name.trim()
  const dirty = name !== ws.name || form.draft.color !== ws.color
  const save = () => run(() => workspaceApi.update(ws.id, { ...(name !== ws.name ? { name } : {}), ...(form.draft.color !== ws.color ? { color: form.draft.color } : {}) }))
  return (
    <SettingsSection {...cardCopy('workspace-identity')} id="workspace-identity" level={3}>
      <div className="pb-3">
        <Field label={t('Name')} error={name ? undefined : t('A workspace needs a name.')}>
          <Input value={form.draft.name} maxLength={60} disabled={!online} onChange={(e) => form.set({ name: e.target.value })} className="min-w-0 flex-1" data-workspace-name />
        </Field>
      </div>
      <SettingRow label={t('Colour')} control={<WorkspaceColours value={form.draft.color} onPick={(color) => { if (online) form.set({ color }) }} />} />
      <SettingRow label={t('Icon')} control={
        <Menu kind="dialog" label={t('Choose icon')} align="end" className="p-1 in-data-[overlay=sheet]:px-2" triggerClassName="ui-btn ui-btn--secondary ui-btn--md" triggerProps={{ disabled: !online }}
          trigger={<><WorkspaceMark workspace={ws} />{t('Choose icon')}</>}>
          {(close) => (
            <IconPicker value={ws.icon || null} onClose={close}
              onPick={(icon) => { act(workspaceApi.update(ws.id, { icon: icon ?? '' })); close() }} />
          )}
        </Menu>
      } />
      <SettingsSaveBar dirty={dirty} invalid={!name} busy={busy} error={error}
        disabledReason={online ? undefined : t('Workspaces need a connection to your server. The lists below are from this device.')}
        onDiscard={() => { form.reset(); setError(null) }} onSave={() => void save()} />
    </SettingsSection>
  )
}

/**
 * "Show in All workspaces" (all-workspaces D3): the person's own choice, synced as one
 * `user_prefs` op, so everyone sees it and it works offline. Only with two or more workspaces.
 */
function ShowInAllRow({ ws }: { ws: Workspace }) {
  const state = useWorkspaceState()
  const prefs = useUserPrefsRow()
  if (state.list.length < 2 || prefs === undefined) return null
  const shown = !readAllHidden(prefs).includes(ws.id)
  return (
    <SettingRow label={t('Show in All workspaces')} htmlFor="workspace-show-in-all" control={
      <Switch id="workspace-show-in-all" checked={shown} onChange={(on) => act(setShownInAll(ws.id, on))} label={t('Show in All workspaces')} hideLabel />
    } />
  )
}

/** The workspace's fields (workspace-fields): ops, so they work offline too. */
function FieldsRow({ ws }: { ws: Workspace }) {
  const [open, setOpen] = useState(false)
  return (
    <div data-workspace-fields={ws.id}>
      <Button onClick={() => setOpen(true)}>{t('Fields…')}</Button>
      {open && <FieldsDialog workspace={ws} onClose={() => setOpen(false)} />}
    </div>
  )
}

function DangerSection({ ws, members, user, online }: { ws: Workspace; members: WorkspaceMember[]; user: User; online: boolean }) {
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null)
  const [target, setTarget] = useState('')
  const others = members.filter((m) => m.userId !== user.id)
  return (
    <SettingsSection {...cardCopy('workspace-danger')} id="workspace-danger" level={3}>
      {ws.role === 'owner'
        ? <>
          <SettingRow {...rowCopy('workspace-danger', 'transfer')} control={<>
            <Select aria-label={t('New owner')} value={target} disabled={!online || others.length === 0} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('Choose a member')}</option>
              {others.map((m) => <option key={m.userId} value={m.userId}>{m.name || t('Unnamed')}</option>)}
            </Select>
            <Button disabled={!online || !target} onClick={() => act(workspaceApi.transfer(ws.id, target))}>{t('Transfer')}</Button>
          </>} />
          <SettingRow {...rowCopy('workspace-danger', 'delete')}
            control={<Button variant="danger" disabled={!online} onClick={() => setConfirm('delete')}>{t('Delete')}</Button>} />
        </>
        : <SettingRow {...rowCopy('workspace-danger', 'leave')}
          control={<Button variant="danger" disabled={!online} onClick={() => setConfirm('leave')}>{t('Leave')}</Button>} />}
      {confirm && (
        <ConfirmDialog title={confirm === 'delete' ? t('Delete {name}?', { name: ws.name }) : t('Leave {name}?', { name: ws.name })}
          consequence={confirm === 'delete' ? t('The workspace is removed for everyone.') : <LeaveConsequence ws={ws} user={user} />}
          confirmLabel={confirm === 'delete' ? t('Delete') : t('Leave')}
          onConfirm={() => { act(confirm === 'delete' ? workspaceApi.remove(ws.id) : workspaceApi.leave(ws.id)); setConfirm(null) }}
          onCancel={() => setConfirm(null)} />
      )}
    </SettingsSection>
  )
}

/**
 * The top-level projects the person owns in a workspace (#3428): they stay theirs
 * after leaving and show in the default workspace, so the leave dialog names them.
 */
export function ownProjectsIn(wsId: string, userId: string, projects: readonly Project[], memberships: ReadonlyMap<string, Membership>): Project[] {
  return projects.filter((p) => p.workspace_id === wsId && !p.parent_id && (memberships.get(p.id)?.ownerId ?? userId) === userId)
}

function LeaveConsequence({ ws, user }: { ws: Workspace; user: User }) {
  const state = useWorkspaceState()
  const own = ownProjectsIn(ws.id, user.id, useProjectsOfEveryWorkspace(), useMembershipMap())
  const home = state.list.find((w) => w.id === state.defaultId)?.name ?? t('Personal')
  return (
    <div className="space-y-2" data-leave-consequence>
      <p>{t('Projects shared with you in this workspace leave your devices.')}</p>
      {own.length > 0 && <>
        <p>{t('Your own projects stay yours and show in {workspace}:', { workspace: home })}</p>
        <ul className="list-disc ps-5" data-leave-own-projects>
          {own.map((p) => <li key={p.id}>{p.name}</li>)}
        </ul>
      </>}
    </div>
  )
}
