// Something lent to a person or borrowed from them (OpenSpec change people-loans D2): what it is,
// who has it now and when it should be back. It becomes a task, done once it is back.
import { useState, type FormEvent } from 'react'
import { t } from '../../lib/i18n'
import { addLoan } from '../../lib/personActions'
import type { Person } from '../../lib/types'
import { Button, Dialog, DialogFooter, Field, Input, SegmentedControl } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DateField } from '../datetime/DateField'
import { ROLE_LABEL } from './words'

export type LoanRole = 'lent' | 'borrowed'

/** Room for the person's name in the task's title. */
const MAX_WHAT = 200

export function LoanForm({ person, way, onClose }: { person: Person; /** Which way it went, when that is known. */ way: LoanRole | 'either'; onClose: () => void }) {
  const [role, setRole] = useState<LoanRole>(way === 'either' ? 'lent' : way)
  const [what, setWhat] = useState('')
  const [back, setBack] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!what.trim()) return
    onClose()
    act(addLoan(person, role, what.trim(), back).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))
  }
  return (
    <Dialog title={role === 'lent' ? t('Lent to {name}', { name: person.name }) : t('Borrowed from {name}', { name: person.name })} placement="sheet" onClose={onClose} testId="loan-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        {way === 'either' && <SegmentedControl label={t('Lent or borrowed')} value={role} onChange={setRole} className="w-full" data-loan-role
          options={[{ id: 'lent', label: ROLE_LABEL.lent() }, { id: 'borrowed', label: ROLE_LABEL.borrowed() }]} />}
        <Field label={t('What')}><Input autoFocus value={what} maxLength={MAX_WHAT} onChange={(e) => setWhat(e.target.value)} data-loan-what /></Field>
        <DateField label={t('Back by')} value={back} onChange={setBack} placeholder={t('No date')} />
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!what.trim()} data-loan-save>{t('Add')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
