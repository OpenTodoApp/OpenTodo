// Settings → Workspaces → Members (OpenSpec change workspaces-settings-v2): each
// person with their avatar; the owner and admins change roles, remove people and
// add them. Existing accounts are found with a searchable picker (name, email or
// pinyin); when no existing user matches, the same entry switches to emailing a
// new-user invitation.
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Combobox, Field, Input, Select, SettingsSection } from '../ui'
import { act, actionErrorMessage } from './actionError'
import { t } from '../lib/i18n'
import { pinyinKeywords } from '../lib/pinyinSearch'
import { roleLabel } from '../lib/roleNames'
import type { PendingMember, User, Workspace, WorkspaceMember, WorkspaceRole } from '../lib/types'
import { workspaceApi, type WorkspaceDirectoryUser } from '../lib/workspaceApi'
import { cardCopy } from '../lib/settingsCopy'
import { PersonAvatar } from './PersonAvatar'
import { PendingInvitations } from './PendingInvitations'

export function WorkspaceMembers({ ws, members, user, canManage, online }: { ws: Workspace; members: WorkspaceMember[]; user: User; canManage: boolean; online: boolean }) {
  const copy = cardCopy('workspace-members', { variant: 'created' })
  // The open invitations come from the server, for the owner and admins only.
  const [pending, setPending] = useState<PendingMember[]>([])
  const load = useCallback(() => {
    if (canManage && online) workspaceApi.pending(ws.id).then(setPending, () => undefined)
  }, [ws.id, canManage, online])
  useEffect(load, [load])
  return (
    <SettingsSection {...copy} id="workspace-members" level={3}>
      <ul className="divide-y divide-(--ot-border)" data-workspace-members>
        {members.map((m) => <MemberRow key={m.userId} ws={ws} m={m} you={m.userId === user.id} canManage={canManage} online={online} />)}
      </ul>
      {canManage && <PendingInvitations pending={pending} disabled={!online} onCancel={(p) => act(workspaceApi.cancelInvitation(ws.id, p.id).then(load))} />}
      {canManage && <AddMember ws={ws} online={online} onAdded={load} />}
    </SettingsSection>
  )
}

function MemberRow({ ws, m, you, canManage, online }: { ws: Workspace; m: WorkspaceMember; you: boolean; canManage: boolean; online: boolean }) {
  const name = m.name || t('Unnamed')
  const editable = canManage && m.role !== 'owner' && !you
  const locked = ws.role === 'admin' && m.role === 'admin'
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0" data-workspace-member={m.userId}>
      <PersonAvatar id={m.userId} name={name} size="md" />
      <span className="min-w-0 flex-1">
        <span className="user-text block truncate font-medium text-default">{name}</span>
        {you && <span className="block text-meta text-muted">{t('You')}</span>}
      </span>
      {editable
        ? (
          <span className="flex basis-full items-center gap-2 sm:basis-auto">
            <Select aria-label={t('Role of {name}', { name })} value={m.role} disabled={!online || locked}
              onChange={(e) => act(workspaceApi.setRole(ws.id, m.userId, e.target.value as WorkspaceRole))}>
              <option value="member">{roleLabel('member')}</option>
              {(ws.role === 'owner' || m.role === 'admin') && <option value="admin">{roleLabel('admin')}</option>}
            </Select>
            <Button variant="ghost" icon="x" disabled={!online || locked} onClick={() => act(workspaceApi.removeMember(ws.id, m.userId))}
              aria-label={t('Remove {name}', { name })}>{t('Remove')}</Button>
          </span>
        )
        : <Badge>{roleLabel(m.role)}</Badge>}
    </li>
  )
}

function AddMember({ ws, online, onAdded }: { ws: Workspace; online: boolean; onAdded: () => void }) {
  const [role, setRole] = useState<WorkspaceRole>('member')
  const [users, setUsers] = useState<WorkspaceDirectoryUser[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The address of the last add that became an invitation, for the note below.
  const [invited, setInvited] = useState<string | null>(null)
  const [added, setAdded] = useState<string | null>(null)
  // New-user invitation path: the search had no matching existing account.
  const [invite, setInvite] = useState(false)
  const [email, setEmail] = useState('')
  const loadDirectory = useCallback(() => {
    if (!online) return
    workspaceApi.directory(ws.id).then(setUsers, () => setUsers([]))
  }, [ws.id, online])
  useEffect(loadDirectory, [loadDirectory])
  const directory = users ?? []

  async function addExisting(person: WorkspaceDirectoryUser) {
    setError(null)
    setInvited(null)
    setAdded(null)
    try {
      const res = await workspaceApi.addMember(ws.id, person.email, role)
      if ('pending' in res) setInvited(person.email)
      else setAdded(person.name || person.email)
      onAdded()
      loadDirectory()
    } catch (err) {
      setError(actionErrorMessage(err))
    }
  }

  async function inviteNew() {
    setError(null)
    setInvited(null)
    setAdded(null)
    const address = email.trim()
    if (!address) return
    try {
      const res = await workspaceApi.addMember(ws.id, address, role)
      setInvited('pending' in res ? address : null)
      setEmail('')
      setInvite(false)
      onAdded()
      loadDirectory()
    } catch (err) {
      setError(actionErrorMessage(err))
    }
  }

  const roleSelect = (
    <Select aria-label={t('Role')} value={role} disabled={!online} onChange={(e) => setRole(e.target.value as WorkspaceRole)}>
      <option value="member">{roleLabel('member')}</option>
      {ws.role === 'owner' && <option value="admin">{roleLabel('admin')}</option>}
    </Select>
  )

  if (invite) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); void inviteNew() }} className="border-t border-default pt-4" data-add-workspace-member data-new-user-invite>
        <Field label={t('Invite a new user by email')} description={t('No existing user matched. Enter an email address to send this person a new-user invitation.')} error={error ?? undefined}>
          <div className="flex flex-wrap gap-2">
            <Input type="email" value={email} autoFocus disabled={!online} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1" data-new-user-email />
            {roleSelect}
            <Button type="submit" disabled={!online || !email.trim()}>{t('Send invitation')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInvite(false); setEmail(''); setError(null) }}>{t('Back')}</Button>
          </div>
        </Field>
        {invited && (
          <p role="status" className="mt-2 text-meta text-muted" data-invited-note>
            {t('If {email} has an account on this server, they get an invitation to accept.', { email: invited })}
          </p>
        )}
      </form>
    )
  }

  return (
    <div className="border-t border-default pt-4" data-add-workspace-member>
      <Field label={t('Add member')} description={t('Search an existing user by name, email or pinyin. If no one matches, you can invite a new user by email.')} error={error ?? undefined}>
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-48 flex-1" data-member-picker>
            <Combobox<WorkspaceDirectoryUser>
              label={t('Find a user')}
              placeholder={t('Search name, email or pinyin…')}
              source={directory}
              getKey={(u) => u.id}
              getLabel={(u) => u.name || u.email}
              getSecondary={(u) => u.email}
              getKeywords={(u) => `${pinyinKeywords(u.name)} ${u.email}`}
              renderLeading={(u) => <PersonAvatar id={u.id} name={u.name || u.email} size="sm" />}
              emptyText={t('No existing user matches.')}
              createLabel={(q) => t('No existing user matched “{query}” — invite a new user by email', { query: q })}
              onPick={(u) => { void addExisting(u) }}
              onCreate={(q) => { setError(null); setInvite(true); setEmail(q.includes('@') ? q : '') }}
            />
          </div>
          {roleSelect}
        </div>
      </Field>
      {added && <p role="status" className="mt-2 text-meta text-muted" data-added-note>{t('{name} was added to the workspace.', { name: added })}</p>}
      {invited && (
        <p role="status" className="mt-2 text-meta text-muted" data-invited-note>
          {t('If {email} has an account on this server, they get an invitation to accept.', { email: invited })}
        </p>
      )}
    </div>
  )
}
