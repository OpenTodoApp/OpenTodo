// A day in touch with somebody (OpenSpec change people-history D2): how, what about and the day,
// each only if the user wants. For a meeting with several people, who of them was there.
import { useState, type FormEvent } from 'react'
import { composing } from '../../lib/composeKey'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { HOWS, MAX_WHAT, type How, type Line } from '../../lib/personHistory'
import type { Person } from '../../lib/types'
import { Button, Checkbox, Dialog, DialogFooter, Field, SegmentedControl, Textarea } from '../../ui'
import { DateField } from '../datetime/DateField'
import { howWords } from './words'

type Words = Omit<Line, 'id' | 'bare'>

export function LineForm({ people, line, onSave, onRemove, onClose }: {
  people: readonly Person[]
  line: Words
  onSave: (line: Words, people: readonly Person[]) => void
  /** Takes a saved line away. */
  onRemove?: () => void
  onClose: () => void
}) {
  const [how, setHow] = useState(line.how)
  const [what, setWhat] = useState(line.what)
  const [on, setOn] = useState<string | null>(line.on)
  const [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const chosen = people.filter((p) => !out.has(p.id))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!on || !chosen.length) return
    onClose()
    onSave({ on, how, what }, chosen)
  }
  return (
    <Dialog title={people.length > 1 ? t('In touch') : t('In touch with {name}', { name: people[0].name })} placement="sheet" onClose={onClose} testId="line-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        {people.length > 1 && <fieldset aria-label={t('People')} className="flex flex-col items-start gap-1">{people.map((p) => (
          <Checkbox key={p.id} label={p.name} checked={!out.has(p.id)} onChange={() => setOut((s) => { const next = new Set(s); if (!next.delete(p.id)) next.add(p.id); return next })} />
        ))}</fieldset>}
        <SegmentedControl<How | ''> label={t('How')} value={how as How} onChange={setHow} className="w-full" data-line-how options={HOWS.map((id) => ({ id, label: howWords(id) }))} />
        <Field label={t('What about')}><Textarea autoFocus rows={1} className="min-h-0! resize-none [field-sizing:content]" value={what} maxLength={MAX_WHAT} data-line-what
          onChange={(e) => setWhat(e.target.value.replace(/\s*\n\s*/g, ' '))} onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} /></Field>
        <DateField label={t('Day')} value={on} onChange={setOn} validate={(iso) => (iso <= logicalToday() ? null : t('Pick today or a day before.'))} />
        <DialogFooter>
          {onRemove && <Button type="button" variant="ghost" size="sm" className="me-auto" onClick={() => { onClose(); onRemove() }} data-line-remove>{t('Delete')}</Button>}
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!on || !chosen.length} data-line-save>{t('Save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
