// New circle and Edit circle (OpenSpec change people-in-touch): its name, how often to hear
// from the people in it, its colour and who is in it, saved as one step.
import { useState, type FormEvent } from 'react'
import { MAX_CIRCLE_NAME, saveCircle } from '../../lib/circleActions'
import { t } from '../../lib/i18n'
import { findPeople } from '../../lib/persons'
import { inCircle } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, Checkbox, Dialog, DialogFooter, Field, HUES, Input, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { ColourSwatches } from '../menus/projectAppearance'
import { everyWords, RHYTHMS } from './words'

/** From this many people on, they can be searched. */
const SEARCH_FROM = 9
/** The colours a new circle takes in turn. */
const FIRST = ['red', 'orange', 'teal', 'blue', 'violet', 'green'] as const

export function CircleForm({ circle, count, people, first, onClose }: {
  circle: Circle | null
  /** How many circles there are: a new one takes the next colour. */
  count: number
  people: readonly Person[]
  /** Somebody already chosen for a new circle. */
  first?: string
  onClose: () => void
}) {
  const [name, setName] = useState(circle?.name ?? '')
  const [every, setEvery] = useState(circle?.every ?? 30)
  const [color, setColor] = useState(circle?.color || HUES.find((h) => h.name === FIRST[count % FIRST.length])!.hex)
  const [members, setMembers] = useState<ReadonlySet<string>>(() => new Set(circle ? people.filter((p) => inCircle(p, circle)).map((p) => p.id) : first ? [first] : []))
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const mark = (id: string, on: boolean) => {
    const next = new Set(members)
    if (on) next.add(id)
    else next.delete(id)
    setMembers(next)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || busy) return
    setBusy(true)
    act((async () => {
      try {
        const r = await saveCircle(circle, { name, color, every, members }, people)
        onClose()
        if (r.entry) showUndoToast(r.label, r.entry.id)
      } finally { setBusy(false) }
    })())
  }
  const rhythms = RHYTHMS.includes(every) ? RHYTHMS : [...RHYTHMS, every].sort((a, b) => a - b)
  return (
    <Dialog title={circle ? t('Edit circle') : t('New circle')} onClose={onClose} size="md" dismissable={false} testId="circle-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={t('Name')}><Input autoFocus value={name} maxLength={MAX_CIRCLE_NAME} onChange={(e) => setName(e.target.value)} data-circle-name /></Field>
        <Field label={t('Hear from them')}>
          <Select value={String(every)} onChange={(e) => setEvery(Number(e.target.value))} data-circle-every>
            {rhythms.map((n) => <option key={n} value={n}>{everyWords(n)}</option>)}
          </Select>
        </Field>
        <div>
          <p aria-hidden="true" className="text-body font-medium text-default">{t('Colour')}</p>
          <div className="-mx-1.5 in-data-[overlay=sheet]:-mx-3"><ColourSwatches color={color} onPick={setColor} /></div>
        </div>
        {people.length > 0 && (
          <fieldset>
            <legend className="mb-1.5 text-body font-medium text-default">{t('People')}</legend>
            {people.length >= SEARCH_FROM && <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} className="mb-2" />}
            <ul data-circle-people>
              {findPeople(people, query).map((p) => (
                <li key={p.id} className="row-offscreen py-1.5"><Checkbox checked={members.has(p.id)} onChange={(e) => mark(p.id, e.target.checked)} label={p.name} /></li>
              ))}
            </ul>
          </fieldset>
        )}
        <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!name.trim() || busy} data-circle-save>{circle ? t('Save') : t('Add circle')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
