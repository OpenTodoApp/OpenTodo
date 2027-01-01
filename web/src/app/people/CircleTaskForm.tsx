// One task for a circle (OpenSpec change people-circle-task, design D2): a title, a day and the
// people in the circle, all ticked; whoever is unticked gets no subtask.
import { useState, type FormEvent } from 'react'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { addTaskForPeople } from '../../lib/personActions'
import { findPeople } from '../../lib/persons'
import { isAway } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, Checkbox, Dialog, DialogFooter, Field, Input } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DateField } from '../datetime/DateField'

/** From this many people the list can be searched, as in a circle's form. */
const SEARCH_FROM = 9

export function CircleTaskForm({ circle, people, onClose }: { circle: Circle; people: readonly Person[]; onClose: () => void }) {
  const here = people.filter((p) => !isAway(p))
  const [title, setTitle] = useState('')
  const [due, setDue] = useState<string | null>(logicalToday())
  const [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const [query, setQuery] = useState('')
  const chosen = here.filter((p) => !out.has(p.id))
  const ready = !!title.trim() && chosen.length > 0
  const mark = (id: string, on: boolean) => setOut((s) => { const n = new Set(s); if (on) n.delete(id); else n.add(id); return n })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    onClose()
    act(addTaskForPeople(chosen, title.trim(), due).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))
  }
  return (
    <Dialog title={t('Task for {name}', { name: circle.name })} onClose={onClose} size="md" dismissable={false} testId="circle-task-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={t('Title')}><Input autoFocus value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} data-circle-task-title /></Field>
        <DateField label={t('Date')} value={due} onChange={setDue} placeholder={t('No date')} />
        <fieldset>
          <legend className="mb-1.5 flex w-full items-baseline justify-between text-body font-medium text-default">
            <span>{t('People')}</span>
            <span className="text-meta font-normal text-muted tabular-nums" data-circle-task-count>{chosen.length}/{here.length}</span>
          </legend>
          {here.length >= SEARCH_FROM && <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} className="mb-2" />}
          <ul data-circle-task-people>
            {findPeople(here, query).map((p) => (
              <li key={p.id} className="row-offscreen py-1.5"><Checkbox checked={!out.has(p.id)} onChange={(e) => mark(p.id, e.target.checked)} label={p.name} /></li>
            ))}
          </ul>
        </fieldset>
        <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!ready} data-circle-task-save>{t('Add')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
