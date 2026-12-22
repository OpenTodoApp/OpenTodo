// Sharing a project in the default workspace: pick registered people from a
// searchable multi-select list (name or email) and add them with one role.
// Existing members and pending invitations stay in the list, marked, so they
// cannot be added twice; an email invitation to a new user is a separate entry.
import { useEffect, useMemo, useState } from 'react'
import { Button, Combobox, Icon } from '../ui'
import { t } from '../lib/i18n'
import { roleLabel } from '../lib/roleNames'
import type { ProjectRole } from '../lib/types'
import { workspaceApi, type ProjectDirectoryUser } from '../lib/workspaceApi'
import { PersonAvatar } from './PersonAvatar'

export function SharePeoplePicker({ projectId, existingIds, pendingEmails, roles, role, onRoleChange, busy, onAdd, resetKey }: {
  projectId: string
  existingIds: ReadonlySet<string>
  pendingEmails: ReadonlySet<string>
  roles: ProjectRole[]
  role: ProjectRole
  onRoleChange: (role: ProjectRole) => void
  busy: boolean
  onAdd: (people: ProjectDirectoryUser[]) => void
  /** Bumped by the dialog after a successful add, clearing the chosen people. */
  resetKey: number
}) {
  const [users, setUsers] = useState<ProjectDirectoryUser[]>([])
  const [chosen, setChosen] = useState<string[]>([])
  useEffect(() => {
    let live = true
    workspaceApi.projectDirectory(projectId).then((list) => { if (live) setUsers(list) }, () => { if (live) setUsers([]) })
    return () => { live = false }
  }, [projectId])
  useEffect(() => { setChosen([]) }, [resetKey])
  const byId = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])
  const selected = useMemo(() => [...existingIds, ...chosen], [existingIds, chosen])
  const chosenPeople = chosen.map((id) => byId.get(id)).filter((u): u is ProjectDirectoryUser => !!u)
  return (
    <div className="space-y-2" data-share-people-picker>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-48 flex-1">
          <Combobox<ProjectDirectoryUser>
            label={t('Add member')}
            placeholder={t('Search name or email…')}
            source={users}
            getKey={(u) => u.id}
            getLabel={(u) => u.name || u.email}
            getSecondary={(u) => existingIds.has(u.id)
              ? `${u.email} · ${t('Already in project')}`
              : pendingEmails.has(u.email.toLowerCase()) ? `${u.email} · ${t('Invitation pending')}` : u.email}
            renderLeading={(u) => <PersonAvatar id={u.id} name={u.name || u.email} size="sm" />}
            multiple
            selected={selected}
            emptyText={t('No registered user matches.')}
            onPick={(u) => {
              if (existingIds.has(u.id) || pendingEmails.has(u.email.toLowerCase())) return
              setChosen((ids) => ids.includes(u.id) ? ids.filter((x) => x !== u.id) : [...ids, u.id])
            }}
          />
        </div>
        <select className="ui-input w-auto" aria-label={t('Role')} value={role} disabled={busy} onChange={(e) => onRoleChange(e.target.value as ProjectRole)} data-share-role>
          {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
        </select>
        <Button variant="primary" disabled={busy || chosenPeople.length === 0} onClick={() => onAdd(chosenPeople)} data-share-add-selected>
          {chosenPeople.length > 0 ? t('Add {n} members', { n: chosenPeople.length }) : t('Add members')}
        </Button>
      </div>
      {chosenPeople.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label={t('Selected people')} data-share-chosen>
          {chosenPeople.map((u) => (
            <li key={u.id} className="flex items-center gap-1 rounded-chip border border-soft px-2 py-0.5 text-meta">
              <span>{u.name || u.email}</span>
              <button type="button" className="text-faint hover:text-default" aria-label={t('Remove {name}', { name: u.name || u.email })}
                onClick={() => setChosen((ids) => ids.filter((x) => x !== u.id))}><Icon name="x" size="xs" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
