// One task for a circle (OpenSpec change people-circle-task, design D2): a title, a day and the
// people in the circle, all ticked; whoever is unticked gets no subtask. A drawer: the side panel
// from 900 px, as Edit person, and a sheet from the bottom below it.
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
import { closePanel, openPanel } from '../panel'
import { PanelFrame } from '../PanelFrame'

/** From this many people the list can be searched, as in a circle's form. */
const SEARCH_FROM = 9

/** The side panel's key while a circle's task is made in it. */
export const CIRCLE_TASK_PANEL = 'circle-task'

/** Task for everyone in the side panel: Add and Cancel close it, as Close and Escape do. */
export function openCircleTask(circle: Circle, people: readonly Person[]): void {
  openPanel(`${CIRCLE_TASK_PANEL}:${circle.id}`, () => (
    <PanelFrame title={t('Task for {name}', { name: circle.name })} testId="circle-task-form">
      <CircleTaskForm key={circle.id} circle={circle} people={people} onClose={closePanel} inPanel />
    </PanelFrame>
  ))
}

export function CircleTaskForm({ circle, people, onClose, inPanel = false }: { circle: Circle; people: readonly Person[]; onClose: () => void; inPanel?: boolean }) {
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
  const buttons = <>
    <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
    <Button type="submit" variant="primary" size="sm" disabled={!ready} data-circle-task-save>{t('Add')}</Button>
  </>
  const form = (
    <form className="space-y-4" onSubmit={submit} noValidate data-circle-task-form={inPanel ? 'panel' : 'sheet'}>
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
      {inPanel ? (
        // The panel's body scrolls with py-3: the buttons stay on its bottom edge, as in Edit person.
        <div className="sticky -bottom-3 z-raised -mx-4 -mb-3 flex justify-end gap-2 border-t border-default bg-surface px-4 py-2">{buttons}</div>
      ) : (
        <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">{buttons}</DialogFooter>
      )}
    </form>
  )
  if (inPanel) return form
  return <Dialog title={t('Task for {name}', { name: circle.name })} placement="sheet" onClose={onClose} size="md" dismissable={false} testId="circle-task-form">{form}</Dialog>
}
