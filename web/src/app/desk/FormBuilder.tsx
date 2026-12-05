// The form builder (OpenSpec change desk-forms, design D3): a form's name and its
// fields in order, each filling a task field (title, description, priority, due,
// deadline or one of the desk's custom fields), with a label, help and required;
// the confirmation text; and, for the owner and admins, the redirect and the
// presets every request starts with and whether visitors may attach files. The email
// confirmation (D8) is on for a form whose requesters should be mailed. A live preview
// shows the public page. The draft is written on Save, one op per changed field.
import { useMemo, useState } from 'react'
import { fieldKey, fieldsOf, FORM_TARGETS, MAX_FORM_FIELDS, presetsOf, updateForm } from '../../lib/desk'
import { useAttachmentLimits } from '../../lib/attachments'
import { messageOf } from '../../lib/errorText'
import { t } from '../../lib/i18n'
import { ERROR_MESSAGES } from '../../lib/i18n/errors'
import { useOutgoingEmail } from '../../lib/outgoingEmail'
import { useLabels, useMembership } from '../../lib/localData'
import { useProjectSectionRows } from '../../lib/liveData'
import { priorityName } from '../../lib/priority'
import { canEditProject, canEditTasks } from '../../lib/sharing'
import type { FieldDef, Form, FormField, FormPresets, Project, ProjectRole } from '../../lib/types'
import { Button, Dialog, DialogFooter, ErrorText, Field, IconButton, Input, Menu, MenuItem, Select, Switch, Textarea } from '../../ui'
import { useApplicableFields } from '../useFields'
import { FormPreview } from './FormPreview'

export interface Draft {
  name: string
  fields: FormField[]
  confirmation: string
  redirect_url: string
  presets: FormPresets
  confirm_email: boolean
  attachments: boolean
}

/** A task field's name as a form target. */
export function targetName(target: string, defs: ReadonlyMap<string, FieldDef>): string {
  switch (target) {
    case 'title': return t('Title')
    case 'description': return t('Description')
    case 'priority': return t('Priority')
    case 'due': return t('Do date')
    case 'deadline': return t('Deadline')
  }
  return defs.get(target.slice('field:'.length))?.name ?? t('Removed field')
}

/** What is wrong with a draft, or null (the server's rules, desk-forms D3). */
export function draftError(d: Draft): string | null {
  if (!d.name.trim()) return t('A form needs a name.')
  if (d.fields.length > MAX_FORM_FIELDS) return t('A form has at most {n} fields.', { n: MAX_FORM_FIELDS })
  if (d.fields.some((f) => !f.label.trim() || /[\r\n]/.test(f.label))) return t('Every field needs a label.')
  if (d.redirect_url.trim() && !/^https?:\/\/[^\s/]+/i.test(d.redirect_url.trim())) return t('The address after sending must start with https:// or http://')
  return null
}

/** The changed parts of a form, as one patch (the four the owner and admins write only from them). */
export function draftPatch(form: Form, d: Draft, admin: boolean): Partial<Form> {
  const patch: Partial<Form> = {}
  if (d.name.trim() !== form.name) patch.name = d.name.trim()
  if (JSON.stringify(d.fields) !== JSON.stringify(fieldsOf(form))) patch.fields = d.fields.map((f) => ({ ...f, label: f.label.trim(), help: f.help?.trim() || undefined }))
  if (d.confirmation.trim() !== (form.confirmation ?? '')) patch.confirmation = d.confirmation.trim()
  if (admin && d.redirect_url.trim() !== (form.redirect_url ?? '')) patch.redirect_url = d.redirect_url.trim()
  const presets = Object.keys(d.presets).length ? d.presets : null
  if (admin && JSON.stringify(presets) !== JSON.stringify(form.presets ?? null)) patch.presets = presets
  if (d.confirm_email !== !!form.confirm_email) patch.confirm_email = d.confirm_email
  if (admin && d.attachments !== !!form.attachments) patch.attachments = d.attachments
  return patch
}

export default function FormBuilder({ form, project, role, onClose }: { form: Form; project: Project; role: ProjectRole; onClose: () => void }) {
  const admin = canEditProject(role)
  const readOnly = !canEditTasks(role)
  const [d, setD] = useState<Draft>(() => ({
    name: form.name, fields: fieldsOf(form), confirmation: form.confirmation ?? '', redirect_url: form.redirect_url ?? '', presets: presetsOf(form),
    confirm_email: !!form.confirm_email, attachments: !!form.attachments,
  }))
  const mail = useOutgoingEmail()
  const files = useAttachmentLimits()?.enabled !== false
  const [error, setError] = useState('')
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }))
  const custom = useApplicableFields()(project.id)
  const defs = useMemo(() => new Map(custom.map((f) => [f.id, f])), [custom])
  const free = [...FORM_TARGETS, ...custom.map((f) => `field:${f.id}`)].filter((tg) => !d.fields.some((f) => f.target === tg))

  const setField = (i: number, patch: Partial<FormField>) => set({ fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) })
  const move = (i: number, by: -1 | 1) => {
    const next = [...d.fields]
    const [f] = next.splice(i, 1)
    next.splice(i + by, 0, f)
    set({ fields: next })
  }
  const addField = (target: string) => {
    const label = targetName(target, defs)
    set({ fields: [...d.fields, { key: fieldKey(label, d.fields.map((f) => f.key)), target, label }] })
  }
  const save = async () => {
    const problem = draftError(d)
    if (problem) { setError(problem); return }
    try {
      const patch = draftPatch(form, d, admin)
      if (Object.keys(patch).length) await updateForm(form.id, patch)
      onClose()
    } catch (err) {
      setError(messageOf(err))
    }
  }

  return (
    <Dialog title={readOnly ? form.name || t('Untitled form') : t('Edit form')} onClose={onClose} size="xl" testId="form-builder">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <fieldset disabled={readOnly} className="min-w-0 space-y-4">
          <Field label={t('Name')}><Input value={d.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} data-form-name /></Field>
          <ol className="space-y-2" aria-label={t('Fields')} data-form-fields>
            {d.fields.map((f, i) => (
              <FieldRow key={f.key} f={f} name={targetName(f.target, defs)} first={i === 0} last={i === d.fields.length - 1}
                onChange={(patch) => setField(i, patch)} onMove={(by) => move(i, by)} onRemove={() => set({ fields: d.fields.filter((_, j) => j !== i) })} />
            ))}
          </ol>
          {!readOnly && free.length > 0 && d.fields.length < MAX_FORM_FIELDS && (
            <Menu kind="menu" label={t('Add a field')} trigger={<span className="inline-flex items-center gap-1">{t('Add a field')}</span>} triggerClassName="ui-btn ui-btn--secondary ui-btn--sm" data-form-add-field>
              {free.map((tg) => <MenuItem key={tg} label={targetName(tg, defs)} onSelect={() => addField(tg)} />)}
            </Menu>
          )}
          <div data-form-confirm-email>
            <Switch checked={d.confirm_email} disabled={!mail && !d.confirm_email} onChange={(on) => set({ confirm_email: on })}
              label={t('Email confirmation')} description={mail ? undefined : t('This server can’t send email.')} />
          </div>
          {admin && (
            <div data-form-attachments>
              <Switch checked={d.attachments} disabled={!files && !d.attachments} onChange={(on) => set({ attachments: on })}
                label={t('Allow files')} description={files ? undefined : t(ERROR_MESSAGES.attachments_disabled)} />
            </div>
          )}
          <Field label={t('After sending')}>
            <Textarea rows={2} value={d.confirmation} placeholder={t('Thanks, we got your request.')} onChange={(e) => set({ confirmation: e.target.value })} data-form-confirmation />
          </Field>
          {admin && (
            <>
              <Field label={t('Then open')}>
                <Input type="url" value={d.redirect_url} placeholder="https://" onChange={(e) => set({ redirect_url: e.target.value })} spellCheck={false} data-form-redirect />
              </Field>
              <Presets project={project} value={d.presets} onChange={(presets) => set({ presets })} />
            </>
          )}
        </fieldset>
        <FormPreview name={d.name} fields={d.fields} defs={defs} files={d.attachments && files} />
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {!readOnly && (
        <DialogFooter>
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button variant="primary" onClick={save} data-form-save>{t('Save')}</Button>
        </DialogFooter>
      )}
    </Dialog>
  )
}

/** One field: its label, required, help, order and removal; the title field is always there and required. */
function FieldRow({ f, name, first, last, onChange, onMove, onRemove }: {
  f: FormField; name: string; first: boolean; last: boolean
  onChange: (patch: Partial<FormField>) => void; onMove: (by: -1 | 1) => void; onRemove: () => void
}) {
  const title = f.target === 'title'
  return (
    <li className="space-y-2 rounded-card border border-default px-3 pb-3 pt-2" data-form-field={f.key}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-meta text-muted">{name}</span>
        <Switch checked={title || !!f.required} disabled={title} onChange={(on) => onChange({ required: on })} label={t('Required')} />
        <IconButton icon="arrow-up" size="sm" label={t('Move up')} disabled={first} onClick={() => onMove(-1)} />
        <IconButton icon="arrow-down" size="sm" label={t('Move down')} disabled={last} onClick={() => onMove(1)} />
        {!title && <IconButton icon="x" size="sm" label={t('Remove field')} onClick={onRemove} />}
      </div>
      <Field label={t('Label')} hideLabel>
        <Input value={f.label} maxLength={100} placeholder={t('Label')} onChange={(e) => onChange({ label: e.target.value })} data-form-field-label />
      </Field>
      <Field label={t('Help')} hideLabel>
        <Input value={f.help ?? ''} maxLength={300} placeholder={t('Help')} onChange={(e) => onChange({ help: e.target.value })} />
      </Field>
    </li>
  )
}

/** What every request from the form starts with: a section, an assignee, a priority and labels (owner and admins). */
function Presets({ project, value, onChange }: { project: Project; value: FormPresets; onChange: (v: FormPresets) => void }) {
  const sections = useProjectSectionRows(project.id).filter((s) => !s.deleted_at)
  const members = useMembership(project.id)?.members ?? []
  const labels = useLabels().filter((l) => !l.deleted_at)
  const chosen = new Set(value.labels ?? [])
  const put = (patch: Partial<FormPresets>) => {
    const next: FormPresets = { ...value, ...patch }
    for (const k of Object.keys(next) as (keyof FormPresets)[]) if (next[k] === undefined || next[k] === '' || (Array.isArray(next[k]) && !(next[k] as unknown[]).length)) delete next[k]
    onChange(next)
  }
  return (
    <fieldset className="space-y-3" data-form-presets>
      <legend className="mb-1 text-body font-medium text-default">{t('Every request gets')}</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {sections.length > 0 && (
          <Field label={t('Section')}>
            <Select value={value.section_id ?? ''} onChange={(e) => put({ section_id: e.target.value || undefined })}>
              <option value="">{t('No section')}</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name || t('Untitled section')}</option>)}
            </Select>
          </Field>
        )}
        {members.length > 0 && (
          <Field label={t('Assignee')}>
            <Select value={value.assignee_id ?? ''} onChange={(e) => put({ assignee_id: e.target.value || undefined })}>
              <option value="">{t('Unassigned')}</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.name || m.email}</option>)}
            </Select>
          </Field>
        )}
        <Field label={t('Priority')}>
          <Select value={String(value.priority ?? 0)} onChange={(e) => put({ priority: Number(e.target.value) || undefined })}>
            <option value="0">{t('From the form')}</option>
            {[1, 2, 3].map((p) => <option key={p} value={p}>{priorityName(p)}</option>)}
          </Select>
        </Field>
      </div>
      {labels.length > 0 && (
        <div role="group" aria-label={t('Labels')} className="flex flex-wrap gap-1.5">
          {labels.map((l) => (
            <button key={l.id} type="button" aria-pressed={chosen.has(l.id)} onClick={() => put({ labels: chosen.has(l.id) ? [...chosen].filter((x) => x !== l.id) : [...chosen, l.id] })}
              className={`user-text min-h-8 rounded-chip border px-2.5 text-meta pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-focus ${chosen.has(l.id) ? 'border-strong bg-sunken font-semibold text-strong dark:bg-raised' : 'border-dashed border-input text-muted hover:bg-sunken dark:hover:bg-raised'}`}>
              {l.name}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  )
}
