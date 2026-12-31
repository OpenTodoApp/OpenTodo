// The form builder's live preview (OpenSpec change desk-forms, design D3): the form
// as a visitor sees it, drawn from the draft: its name, the fields with their help,
// then the requester's name and email, which every form asks for. Nothing in it is
// sent; the fields are inert.
import { hasOptions, parseOptions } from '../../lib/fields'
import { t } from '../../lib/i18n'
import { priorityName } from '../../lib/priority'
import type { FieldDef, FormField } from '../../lib/types'
import { Button, Field, Input, Select, Textarea } from '../../ui'
import { accentAttrs, FormHeading, type FormLookView } from '../../page/FormLook'

/** How a field is drawn, as the server serves it (forms.go publicKind). */
function kindOf(f: FormField, defs: ReadonlyMap<string, FieldDef>): { kind: string; options?: string[] } {
  switch (f.target) {
    case 'title': return { kind: 'text' }
    case 'description': return { kind: 'textarea' }
    case 'priority': return { kind: 'priority' }
    case 'due': case 'deadline': return { kind: 'date' }
  }
  const def = defs.get(f.target.slice('field:'.length))
  // A multiple choice is served as a choice: the visitor picks one option (multiple-choice-fields).
  if (def && hasOptions(def.type)) return { kind: 'choice', options: parseOptions(def.options) }
  return { kind: def?.type ?? 'text' }
}

function Control({ f, defs }: { f: FormField; defs: ReadonlyMap<string, FieldDef> }) {
  const { kind, options } = kindOf(f, defs)
  const common = { tabIndex: -1, readOnly: true, 'aria-readonly': true } as const
  if (kind === 'textarea') return <Textarea rows={3} {...common} />
  if (kind === 'priority' || kind === 'choice') {
    const opts = kind === 'priority' ? [1, 2, 3, 4].map(priorityName) : options ?? []
    return <Select tabIndex={-1} aria-readonly defaultValue="">{[<option key="" value="" />, ...opts.map((o) => <option key={o}>{o}</option>)]}</Select>
  }
  if (kind === 'checkbox') return <input type="checkbox" tabIndex={-1} aria-readonly className="h-4 w-4" />
  return <Input type={kind === 'date' ? 'date' : kind === 'number' ? 'number' : kind === 'link' ? 'url' : 'text'} {...common} />
}

export function FormPreview({ name, fields, defs, look = {} }: { name: string; fields: readonly FormField[]; defs: ReadonlyMap<string, FieldDef>; look?: FormLookView }) {
  const label = (f: FormField) => (f.required ? `${f.label || t('Untitled field')} *` : f.label || t('Untitled field'))
  return (
    <section aria-label={t('Preview')} {...accentAttrs(look.accent)} className="space-y-3 rounded-card border border-default bg-surface p-4" data-form-preview inert>
      <FormHeading name={name} look={look} level={3} />
      {fields.map((f) => (
        <Field key={f.key} label={label(f)} description={f.help || undefined}><Control f={f} defs={defs} /></Field>
      ))}
      <Field label={`${t('Your name')} *`}><Input tabIndex={-1} readOnly /></Field>
      <Field label={`${t('Your email')} *`}><Input type="email" tabIndex={-1} readOnly /></Field>
      <Button variant="primary" tabIndex={-1}>{t('Send')}</Button>
    </section>
  )
}
