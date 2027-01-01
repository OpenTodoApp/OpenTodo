// The partners of one of my habits on its page (habit-partners): who they are, the
// invitations still open, and Invite a partner.
import { useState, type FormEvent } from 'react'
import { endHabitPartner, inviteHabitPartner, type HabitPartnerMode } from '../../../lib/habitPartners'
import { t } from '../../../lib/i18n'
import { useMemberships } from '../../../lib/localData'
import { useOnline } from '../../../lib/online'
import { useSharing } from '../../../lib/sharingFeature'
import type { Task } from '../../../lib/types'
import { useAction } from '../../../lib/useAction'
import { ActionMenu, Avatar, Button, Dialog, DialogFooter, ErrorText, Field, Input, RadioGroup } from '../../../ui'
import { act } from '../../actionError'
import { showBulkToast } from '../../bulk/toastStore'
import { openPartner } from './PartnerSections'
import { personName, personPicture, useCanInvite, usePartners } from './usePartners'

/** The invitation's menu button, as wide as a partner's. */
const CHIP = 'ui-btn ui-btn--ghost ui-btn--sm max-w-full'

export function HabitPartnersRow({ task }: { task: Task }) {
  const views = usePartners()
  const sharing = useSharing().inProject(task.project_id)
  const can = useCanInvite()(task) && sharing
  const [inviting, setInviting] = useState(false)
  const online = useOnline()
  const mine = (views ?? []).filter((v) => v.mine?.id === task.id).map((v) => v.p)
  if (mine.length === 0 && !can) return null
  return (
    <div className="flex flex-wrap items-center gap-2" data-habit-partners>
      {mine.map((p) => p.status === 'active' ? (
        <Button key={p.id} size="sm" variant="secondary" className="max-w-full" onClick={() => openPartner(p.id)} data-partner={p.id}>
          <Avatar id={p.person.id ?? p.id} name={personName(p)} size="xs" src={personPicture(p)} /><span className="truncate">{personName(p)}</span>
        </Button>
      ) : (
        <ActionMenu key={p.id} label={t('{email}, invited', { email: personName(p) })} trigger={<span className="truncate text-muted">{t('{email}, invited', { email: personName(p) })}</span>} triggerClassName={CHIP}
          groups={[{ items: [{ kind: 'action', id: 'withdraw', label: t('Cancel the invitation of {email}', { email: personName(p) }), icon: 'x', disabled: !online, onSelect: () => act(endHabitPartner(p.id)) }] }]} />
      ))}
      {can && <Button size="sm" variant="secondary" icon="users" onClick={() => setInviting(true)} data-invite-partner>{t('Invite a partner')}</Button>}
      {inviting && <InviteDialog task={task} onClose={() => setInviting(false)} />}
    </div>
  )
}

export function InviteDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const online = useOnline()
  const [email, setEmail] = useState('')
  const [mode, setMode] = useState<HabitPartnerMode>('together')
  const { busy, error, run } = useAction()
  // People I already share a project with, as suggestions; no address leaves the device before Invite.
  const known = [...new Set(useMemberships().flatMap((m) => m.members).filter((m) => m.kind !== 'agent').map((m) => m.email))].sort()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await inviteHabitPartner(task.id, email.trim(), mode)
      showBulkToast(t('If {email} has an account on this server, they get an invitation to accept.', { email: email.trim() }), null)
      onClose()
    })
  }
  return (
    <Dialog title={t('Invite a partner')} onClose={onClose} testId="invite-partner">
      <form className="space-y-4" onSubmit={submit}>
        <Field label={t('Email')}>
          <Input autoFocus required type="email" autoComplete="off" list="partner-emails" value={email} onChange={(e) => setEmail(e.target.value)} data-partner-email />
        </Field>
        <datalist id="partner-emails">{known.map((x) => <option key={x} value={x} />)}</datalist>
        <RadioGroup label={t('Who does {habit}?', { habit: task.title || t('Untitled') })} value={mode} onChange={setMode} dataKey="partner-mode" options={[
          { value: 'together', label: t('Both of us'), description: t('Each has their own, and you see each other’s days.') },
          { value: 'watch', label: t('Only me'), description: t('They see your days and cheer.') },
        ]} />
        {!online && <p className="text-meta text-muted">{t('Needs a connection.')}</p>}
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={busy || !online || !email.trim()} data-partner-invite>{t('Invite')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
