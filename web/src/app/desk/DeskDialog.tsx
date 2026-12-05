// The project menu's "Desk…" (OpenSpec change desk-forms, design D3, D7): desk mode
// for the owner and admins, refused with its reason while the owner switch is off or
// the account is end-to-end encrypted, and the desk's request forms. Editors build
// forms, the owner and admins also share them; viewers see them read-only. Every
// change is an op (lib/desk.ts); only a form's link needs the server.
import { Suspense, useEffect, useState } from 'react'
import { lazy } from '../../lib/lazy'
import { createForm, deleteForm, deskRefusal, deskRefusalText, MAX_FORMS, setProjectDesk, useDeskForms, type DeskRefusal } from '../../lib/desk'
import { t } from '../../lib/i18n'
import { useOutgoingEmail } from '../../lib/outgoingEmail'
import { canEditProject, canEditTasks } from '../../lib/sharing'
import type { Form, Project, ProjectRole } from '../../lib/types'
import { Button, ConfirmDialog, Dialog, Icon, Menu, MenuItem, Notice, Switch } from '../../ui'
import { act } from '../actionError'

// The builder and the share dialog load when first opened.
const FormBuilder = lazy(() => import('./FormBuilder'))
const FormShareDialog = lazy(() => import('./FormShareDialog'))

export function DeskDialog({ project, role, onClose }: { project: Project; role: ProjectRole; onClose: () => void }) {
  const forms = useDeskForms(project.id)
  const admin = canEditProject(role)
  const editor = canEditTasks(role)
  // Why desk mode can't be on here (desk-forms D7): asked once when the dialog opens.
  const [refusal, setRefusal] = useState<DeskRefusal | null>(null)
  useEffect(() => { void deskRefusal().then(setRefusal) }, [])
  const [open, setOpen] = useState<{ kind: 'edit' | 'share'; id: string } | null>(null)
  const [deleting, setDeleting] = useState<Form | null>(null)
  const desk = !!project.desk
  const mail = useOutgoingEmail()

  // A new form confirms its requesters' email when the server can send mail (D8).
  const add = () => act(createForm(project.id, t('Request'), forms, mail).then((id) => setOpen({ kind: 'edit', id })))
  const shown = open ? forms.find((f) => f.id === open.id) : undefined

  return (
    <Dialog title={t('Desk')} onClose={onClose} size="md" testId="desk-dialog">
      <div className="space-y-4">
        {refusal && (!desk || refusal === 'off') && <Notice tone={desk ? 'warning' : 'info'}>{deskRefusalText(refusal)}</Notice>}
        {admin && (
          <Switch checked={desk} disabled={!desk && !!refusal} onChange={(on) => act(setProjectDesk(project.id, on))} label={t('Take requests')} />
        )}
        {desk && (
          <section aria-label={t('Forms')} className="space-y-2" data-desk-forms>
            <h3 className="text-meta font-semibold text-muted">{t('Forms')}</h3>
            {forms.length > 0 && (
              <ul className="divide-y divide-default rounded-card border border-default">
                {forms.map((f) => (
                  <li key={f.id} className="flex min-h-11 items-center gap-2 ps-3 pe-1" data-desk-form={f.id}>
                    <Icon name="file" size="sm" className="shrink-0 text-faint" />
                    <button type="button" className="user-text min-w-0 flex-1 truncate py-2 text-start text-body text-default hover:underline focus-visible:outline-2 focus-visible:outline-focus"
                      onClick={() => setOpen({ kind: 'edit', id: f.id })}>{f.name || t('Untitled form')}</button>
                    {admin && <Button variant="ghost" size="sm" icon="link" onClick={() => setOpen({ kind: 'share', id: f.id })} data-form-share={f.id}>{t('Share')}</Button>}
                    {editor && (
                      <Menu kind="menu" label={t('Form menu')} trigger={<Icon name="ellipsis" size="md" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm touch-target px-2">
                        <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setOpen({ kind: 'edit', id: f.id })} />
                        <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={() => setDeleting(f)} />
                      </Menu>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {editor && (
              <Button icon="plus" onClick={add} disabled={forms.length >= MAX_FORMS} data-form-new>{t('New form')}</Button>
            )}
          </section>
        )}
      </div>
      <Suspense fallback={null}>
        {open?.kind === 'edit' && shown && <FormBuilder form={shown} project={project} role={role} onClose={() => setOpen(null)} />}
        {open?.kind === 'share' && shown && <FormShareDialog form={shown} onClose={() => setOpen(null)} />}
      </Suspense>
      {deleting && (
        <ConfirmDialog title={t('Delete “{name}”?', { name: deleting.name || t('Untitled form') })} confirmLabel={t('Delete form')}
          consequence={t('Its link stops working. Requests it created stay.')}
          onConfirm={() => deleteForm(deleting.id)} onCancel={() => setDeleting(null)} />
      )}
    </Dialog>
  )
}
