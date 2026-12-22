import { useRef, useState, type FormEvent } from 'react'
import { Button, Checkbox, ConfirmDialog, Tooltip, TruncatedText, Dialog, Kbd, ErrorText } from '../ui'
import { HelpLink } from './help/HelpLink'
import { api } from '../lib/api'
import { errorText } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { useLoaded } from '../lib/useLoaded'
import { canManage, grantableRoles } from '../lib/sharing'
import { requestSync } from '../lib/sync'
import type { Membership, Project, ProjectRole } from '../lib/types'
import { DEMO_RESTRICTED_NOTE, useDemo } from '../lib/demo'
import { InviteLinksSection } from './InviteLinksSection'
import { PublicLinksSection } from './PublicLinksSection'
import { AgentAccessRow } from './AgentAccessRow'
import { t, msg, translatedMap } from '../lib/i18n'
import { roleLabel } from '../lib/roleNames'
import { useWorkspaceGroups, useWorkspaceState } from '../lib/localData'
import { ShareDirectory } from './ShareDirectory'
import { PendingInvitations } from './PendingInvitations'
import { IncludeSubprojects, SubprojectsNote, useSubprojects, type TreeNote } from './ShareSubprojects'
import { SharePeoplePicker } from './SharePeoplePicker'
import type { ProjectDirectoryUser } from '../lib/workspaceApi'

const ROLE_HINT = translatedMap<ProjectRole>({
  owner: msg('Owner'),
  admin: msg('Admin: edits tasks and the project, manages viewers and editors'),
  editor: msg('Editor: adds, edits, completes and deletes tasks'),
  viewer: msg('Viewer: reads only'),
})

/**
 * Share dialog (OpenSpec `project-sharing`): add a member by exact email with a
 * role, change roles, remove members, leave, transfer ownership. Membership is
 * server data, so every action is a REST call followed by a sync that refreshes
 * the local cache on all devices. Owners and admins can also invite with a
 * single-use link (OpenSpec `project-invite-links`, InviteLinksSection). Someone the owner shares nothing
 * with yet is asked first (OpenSpec change member-add-consent): the add answers "pending" and the address
 * waits under the members until they accept. Adding and removing can include the project's
 * sub-projects (OpenSpec change share-sub-projects). Fully keyboard operable: the email field has
 * focus, Enter shares, Esc closes.
 */
export function ShareDialog({ project, userId, cached, section, onPublicLinks, onClose }: {
  project: Project
  userId: string
  /** The locally cached membership, shown until the server answers (and offline). */
  cached: Membership | undefined
  /** Opened from the "Public" badge: show the public links section first in view. */
  section?: 'public'
  /** The number of active public links, after each load (the project header's badge). */
  onPublicLinks?: (active: number) => void
  onClose: () => void
}) {
  const { data: membership, setData: setMembership } = useLoaded<Membership | undefined>(() => api.listMembers(project.id), [project.id], { initial: cached })
  const [email, setEmail] = useState('')
  const myRole: ProjectRole = membership?.role ?? 'owner'
  // A demo instance refuses every membership change (OpenSpec `demo-mode`): the dialog only lists members.
  const locked = useDemo() !== null
  const roles = locked ? [] : grantableRoles(myRole)
  const [role, setRole] = useState<ProjectRole>('editor')
  const { busy, error, run: attempt } = useAction({
    describe: (err) => errorText(err, { capitalise: false, offline: t('The server could not be reached; sharing needs a connection.') }),
  })
  // Handing over the project and leaving it are confirmed in the app's own dialog.
  const [asking, setAsking] = useState<{ kind: 'transfer'; userId: string; name: string } | { kind: 'leave' } | { kind: 'remove'; userId: string; name: string; subprojects: number } | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  // The address of the last add that became an invitation, for the note under the form.
  const [invited, setInvited] = useState<string | null>(null)
  // The separate email-invitation entry stays closed until asked for.
  const [emailEntry, setEmailEntry] = useState(false)
  const [pickerReset, setPickerReset] = useState(0)
  // In a created workspace the dialog shares from its directory (workspaces "A created workspace is a closed directory").
  const wsState = useWorkspaceState()
  const directory = wsState.list.find((w) => w.id === wsState.current && !w.default)
  const groupNames = useWorkspaceGroups()
  const groupName = (id: string) => groupNames.find((g) => g.id === id)?.name ?? ''
  // Sub-projects (share-sub-projects): included by default when there are any to include.
  const subs = useSubprojects(project.id)
  const [includeSubs, setIncludeSubs] = useState(true)
  const [alsoSubs, setAlsoSubs] = useState(true)
  const [treeNote, setTreeNote] = useState<TreeNote | null>(null)

  async function run(action: () => Promise<Membership | void>, after?: () => void) {
    await attempt(async () => {
      setTreeNote(null)
      const m = await action()
      if (m) setMembership(m)
      after?.()
      requestSync(0)
    })
  }

  /** Runs a change and notes what it did to the sub-projects (`kind`), from its answer's `subprojects`. */
  function runTree(kind: TreeNote['kind'], action: () => Promise<Membership | void>, after?: () => void) {
    return run(async () => {
      const m = await action()
      if (m?.subprojects) setTreeNote({ kind, project: project.name, result: m.subprojects })
      return m
    }, after)
  }

  /** Removes a member; with sub-projects to remove them from too, asks first. */
  function remove(userId: string, name: string) {
    const subprojects = subs.removable(userId).length
    if (subprojects > 0) {
      setAlsoSubs(true)
      setAsking({ kind: 'remove', userId, name, subprojects })
      return
    }
    void run(async () => { await api.removeMember(project.id, userId); return api.listMembers(project.id) })
  }

  function share(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    const address = email.trim()
    const tree = includeSubs && subs.shareable(role).length > 0
    void runTree('add', async () => {
      const res = await api.addMember(project.id, address, role, tree)
      if ('pending' in res) {
        setInvited(address)
        return api.listMembers(project.id)
      }
      setInvited(null)
      return res
    }, () => {
      setEmail('')
      emailRef.current?.focus()
    })
  }

  function sharePeople(people: ProjectDirectoryUser[]) {
    if (people.length === 0) return
    const tree = includeSubs && subs.shareable(role).length > 0
    void runTree('add', async () => {
      const pending: string[] = []
      for (const person of people) {
        const res = await api.addMember(project.id, person.email, role, tree)
        if ('pending' in res) pending.push(person.email)
      }
      setInvited(pending.length > 0 ? pending.join(', ') : null)
      setPickerReset((n) => n + 1)
      return api.listMembers(project.id)
    })
  }

  const members = membership?.members ?? []
  const existingIds = new Set(members.map((m) => m.userId))
  const pendingEmails = new Set((membership?.pending ?? []).map((p) => p.email.toLowerCase()))
  const shareable = roles.length > 0 ? subs.shareable(role).length : 0
  return (
    <Dialog title={<span className="user-text">{t('Share “{name}”', { name: project.name })}</span>} label={t('Share {name}', { name: project.name })} onClose={onClose} size="md">
        {directory && roles.length > 0 && <ShareDirectory projectId={project.id} workspace={directory} membership={membership} roles={roles} busy={busy} run={(kind, a) => void runTree(kind, a)} />}
        {!directory && roles.length > 0 && (
          <div className="mb-4 space-y-2" data-share-people>
            <SharePeoplePicker projectId={project.id} existingIds={existingIds} pendingEmails={pendingEmails} roles={roles}
              role={role} onRoleChange={setRole} busy={busy} onAdd={sharePeople} resetKey={pickerReset} />
            <div className="flex flex-wrap items-center gap-2">
              <IncludeSubprojects count={shareable} checked={includeSubs} onChange={setIncludeSubs} disabled={busy} />
              <Button variant="ghost" size="sm" onClick={() => setEmailEntry((v) => !v)} aria-expanded={emailEntry} data-share-email-toggle>
                {t('Invite by email')}
              </Button>
            </div>
            {emailEntry && (
              <form onSubmit={share} className="flex flex-wrap gap-2 border-t border-soft pt-2" data-share-email-invite>
                <input ref={emailRef} type="email" className="ui-input min-w-0 flex-[1_1_8rem]" placeholder={t('Email')}
                  aria-label={t('Email')} value={email} onChange={(e) => setEmail(e.target.value)} />
                <Button variant="primary" type="submit" disabled={busy || !email.trim()}>{t('Share')}</Button>
              </form>
            )}
          </div>
        )}
        {invited && !directory && roles.length > 0 && (
          <p role="status" className="-mt-2 mb-4 text-meta text-muted" data-invited-note>
            {t('If {email} has an account on this server, they get an invitation to accept. For someone without an account, create an invite link.', { email: invited })}
          </p>
        )}
        {roles.length > 0 && <InviteLinksSection projectId={project.id} myRole={myRole} />}
        {!locked && (myRole === 'owner' || myRole === 'admin') && <PublicLinksSection projectId={project.id} focus={section === 'public'} onChange={onPublicLinks} />}
        <AgentAccessRow projectId={project.id} projectName={project.name} canChange={!locked && (myRole === 'owner' || myRole === 'admin')} />
        {locked && <p className="mb-3 text-body text-muted" data-testid="demo-share-note">{t('Sharing changes: {note}', { note: t(DEMO_RESTRICTED_NOTE) })}</p>}
        {treeNote && <SubprojectsNote note={treeNote} name={subs.name} />}
        {error && <ErrorText size="body" className="mb-3">{error}</ErrorText>}
        <ul aria-label={t('Members')} className="space-y-1">
          {members.map((m) => {
            const self = m.userId === userId
            const manage = !locked && !self && canManage(myRole, m.role)
            return (
              <li key={m.userId} className="flex items-center gap-2 rounded-control px-1 py-1 text-body">
                {/* Each line keeps its full text when cut (ux-fixes-phone D2). */}
                <span className="min-w-0 flex-1">
                  <TruncatedText className="block" text={self ? t('{name} (you)', { name: m.name || m.email }) : m.name || m.email} />
                  <TruncatedText className="block text-meta text-faint" text={m.via?.length ? t('{email} · via {groups}', { email: m.email, groups: m.via.map((g) => g.name || groupName(g.id)).join(', ') }) : m.email} />
                </span>
                {manage ? (
                  <select className="ui-input w-auto py-1 text-meta" aria-label={t('Role of {name}', { name: m.name || m.email })} value={m.role} disabled={busy}
                    onChange={(e) => void run(() => api.setMemberRole(project.id, m.userId, e.target.value as ProjectRole))}>
                    {[...new Set([...grantableRoles(myRole), m.role])].map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                  </select>
                ) : (
                  <Tooltip label={ROLE_HINT[m.role]}><span className="rounded-chip text-meta text-muted" tabIndex={0}>{roleLabel(m.role)}</span></Tooltip>
                )}
                {manage && (
                  <Button variant="ghost" size="sm" className="px-2 py-0.5 text-meta" disabled={busy} aria-label={t('Remove {name}', { name: m.name || m.email })}
                    onClick={() => remove(m.userId, m.name || m.email)}>{t('Remove')}</Button>
                )}
                {!locked && myRole === 'owner' && !self && (
                  <Button variant="ghost" size="sm" className="px-2 py-0.5 text-meta" disabled={busy} aria-label={t('Make owner: {name}', { name: m.name || m.email })}
                    onClick={() => setAsking({ kind: 'transfer', userId: m.userId, name: m.name || m.email })}>
                    {t('Make owner')}
                  </Button>
                )}
                {!locked && self && m.role !== 'owner' && (
                  <Button variant="ghost" size="sm" className="px-2 py-0.5 text-meta" disabled={busy}
                    onClick={() => setAsking({ kind: 'leave' })}>
                    {t('Leave')}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        {!locked && membership?.pending && (
          <PendingInvitations pending={membership.pending} disabled={busy}
            onCancel={(p) => void run(async () => { await api.cancelProjectInvitation(project.id, p.id); return api.listMembers(project.id) })} />
        )}
        <p className="mt-3 flex justify-end text-meta">
          <HelpLink screen="share-dialog" topic={t('Sharing projects')} />
        </p>
        <Button variant="ghost" className="mt-3 w-full" onClick={onClose}>{t('Close')} <Kbd hint k="Esc" only className="ms-1" /></Button>
        {asking?.kind === 'transfer' && (
          <ConfirmDialog title={t('Make {name} the owner?', { name: asking.name })} confirmLabel={t('Make owner')}
            consequence={t('Make {name} the owner of “{project}”? You become an admin.', { name: asking.name, project: project.name })}
            onConfirm={() => run(() => api.transferProject(project.id, asking.userId))} onCancel={() => setAsking(null)} />
        )}
        {asking?.kind === 'remove' && (
          <ConfirmDialog title={t('Remove {name} from “{project}”?', { name: asking.name, project: project.name })} confirmLabel={t('Remove')}
            consequence={<Checkbox checked={alsoSubs} onChange={(e) => setAlsoSubs(e.target.checked)}
              label={t('Also remove from sub-projects ({n})', { n: asking.subprojects })} data-remove-subprojects />}
            onConfirm={() => runTree('remove', async () => {
              const res = await api.removeMember(project.id, asking.userId, alsoSubs)
              return { ...await api.listMembers(project.id), subprojects: res?.subprojects }
            })} onCancel={() => setAsking(null)} />
        )}
        {asking?.kind === 'leave' && (
          <ConfirmDialog title={t('Leave “{project}”?', { project: project.name })} confirmLabel={t('Leave')}
            consequence={t('It disappears from your devices.')}
            onConfirm={() => run(async () => { await api.removeMember(project.id, 'me') }, onClose)} onCancel={() => setAsking(null)} />
        )}
    </Dialog>
  )
}
