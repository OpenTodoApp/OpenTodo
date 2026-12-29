// New person and Edit person (OpenSpec change people): a name is enough; the ways to
// reach them are lines that are added one at a time. New person is a dialog; Edit person
// opens in the side panel beside the person's page from 900 px (person-edit-panel).
import { useState, type FormEvent } from 'react'
import { t } from '../../lib/i18n'
import { createPerson, MAX_DATES, MAX_DETAILS, MAX_PLACE, MAX_TEXT, MAX_WAY_LABEL, MAX_WAY_VALUE, MAX_WAYS, updatePerson } from '../../lib/personActions'
import { zoneOfPlace } from '../../lib/peoplePlaces'
import { detailsOf, waysOf } from '../../lib/persons'
import { logicalToday } from '../../lib/dates'
import { datesOf, readDied } from '../../lib/touch'
import type { Person, PersonDate, PersonDetail, PersonWay } from '../../lib/types'
import { allZones } from '../../lib/zones'
import { Button, Dialog, DialogFooter, Field, IconButton, Input, Select, Textarea } from '../../ui'
import { closePanel, openPanel } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useViewerZone } from '../useViews'
import { DateLine, dateReady, DiedLine } from './DateLine'

const KINDS: { id: PersonWay['kind']; name: () => string; type: string }[] = [
  { id: 'phone', name: () => t('Phone'), type: 'tel' },
  { id: 'email', name: () => t('Email'), type: 'email' },
  { id: 'address', name: () => t('Address'), type: 'text' },
  { id: 'link', name: () => t('Link'), type: 'url' },
]

/** The labels used on other people, to choose from while a detail is typed. */
const LABELS = 'person-detail-labels'

/** The side panel's key while a person is edited in it. */
export const PERSON_EDIT_PANEL = 'person-edit'

/** Edit person in the side panel (person-edit-panel D1): Save and Cancel close it, as Close and Escape do. */
export function openPersonEdit(person: Person, people: readonly Person[]): void {
  openPanel(`${PERSON_EDIT_PANEL}:${person.id}`, () => (
    <PanelFrame title={t('Edit person')} testId="person-form">
      <PersonForm key={person.id} person={person} people={people} onClose={closePanel} inPanel />
    </PanelFrame>
  ))
}

export function PersonForm({ person: now, people = [], onClose, inPanel = false }: { person?: Person; people?: readonly Person[]; onClose: () => void; inPanel?: boolean }) {
  // What another device changes while the form is open is not in it: Save compares with what was shown.
  const [person] = useState(now)
  const [name, setName] = useState(person?.name ?? '')
  const [nickname, setNickname] = useState(person?.nickname ?? '')
  const [ways, setWays] = useState<PersonWay[]>(() => (person ? waysOf(person) : []))
  const [about, setAbout] = useState(person?.about ?? '')
  const [remember, setRemember] = useState(person?.remember ?? '')
  const [dates, setDates] = useState<PersonDate[]>(() => (person ? datesOf(person) : []))
  const [gifts, setGifts] = useState(person?.gifts ?? '')
  const [died, setDied] = useState(person?.died_on ?? '')
  const [heard, setHeard] = useState(person?.heard_on ?? '')
  const [place, setPlace] = useState(person?.lives_in ?? '')
  const [zone, setZone] = useState(person?.timezone ?? '')
  const [details, setDetails] = useState<PersonDetail[]>(() => (person ? detailsOf(person) : []))
  const viewer = useViewerZone()
  const [zones] = useState(() => allZones(viewer, zone ? [zone] : []).sort())
  const labels = [...new Set(people.flatMap(detailsOf).map((d) => d.label))].filter((l) => !details.some((d) => d.label === l)).sort()
  const changeDetail = (i: number, patch: Partial<PersonDetail>) => setDetails(details.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const addDate = (kind: PersonDate['kind']) => setDates([...dates, { kind, label: '', date: '' }])
  const change = (i: number, patch: Partial<PersonWay>) => setWays(ways.map((w, j) => (j === i ? { ...w, ...patch } : w)))

  const ready = !!name.trim() && dates.every(dateReady) && details.every((d) => !d.value.trim() || !!d.label.trim()) && heard <= logicalToday() && (!died || (readDied(died) && (died === 'yes' || died <= logicalToday())))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    const input = { name, nickname, ways, about, remember, dates, gifts, lives_in: place, timezone: zone, details, died_on: died, ...(person && { heard_on: heard }) }
    act((async () => {
      const made = person ? null : await createPerson(input)
      const r = made ? made.result : await updatePerson(person!, input)
      onClose()
      if (r.entry) showUndoToast(r.label, r.entry.id)
      if (made) navigate({ view: 'people', id: made.id })
    })())
  }

  const buttons = <>
    <Button type="button" variant="ghost" size="sm" onClick={onClose}>{t('Cancel')}</Button>
    <Button type="submit" variant="primary" size="sm" disabled={!ready} data-person-save>{person ? t('Save') : t('Add person')}</Button>
  </>
  const form = (
      // The server checks what is stored; a link or an address half typed is kept as written.
      <form className="space-y-4" onSubmit={submit} noValidate data-person-form={inPanel ? 'panel' : 'dialog'}>
        <Field label={t('Name')}><Input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-person-name /></Field>
        <Field label={t('Nickname')}><Input value={nickname} maxLength={80} onChange={(e) => setNickname(e.target.value)} /></Field>
        <fieldset className="space-y-2 max-sm:space-y-4">
          <legend className="mb-1.5 text-body font-medium text-default">{t('Ways to reach them')}</legend>
          {ways.map((w, i) => {
            const kind = KINDS.find((k) => k.id === w.kind) ?? KINDS[0]
            return (
              <div key={i} className="flex flex-wrap items-center gap-2" data-person-way>
                <Select aria-label={t('Kind')} value={w.kind} onChange={(e) => change(i, { kind: e.target.value as PersonWay['kind'] })} className="w-28 shrink-0">
                  {KINDS.map((k) => <option key={k.id} value={k.id}>{k.name()}</option>)}
                </Select>
                <Input aria-label={kind.name()} type={kind.type} value={w.value} maxLength={MAX_WAY_VALUE} autoFocus={!w.value && i === ways.length - 1 && i > 0} onChange={(e) => change(i, { value: e.target.value })} className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full" />
                <Input aria-label={t('Label')} placeholder={t('Label')} value={w.label} maxLength={MAX_WAY_LABEL} onChange={(e) => change(i, { label: e.target.value })} className="w-20 shrink-0 max-sm:min-w-0 max-sm:flex-1" />
                <IconButton icon="x" size="sm" label={t('Remove {name}', { name: w.value || kind.name() })} onClick={() => setWays(ways.filter((_, j) => j !== i))} />
              </div>
            )
          })}
          {ways.length < MAX_WAYS && (
            <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setWays([...ways, { kind: ways.length === 1 && ways[0].kind === 'phone' ? 'email' : 'phone', label: '', value: '' }])} data-person-add-way>{t('Add a phone, email or address')}</Button>
          )}
        </fieldset>
        <div className="flex gap-2">
          <Field label={t('Lives in')} className="min-w-0 flex-1"><Input value={place} maxLength={MAX_PLACE} onChange={(e) => setPlace(e.target.value)} onBlur={() => { if (!zone) setZone(zoneOfPlace(place)) }} data-person-place /></Field>
          <Field label={t('Time zone')} className="min-w-0 flex-1">
            <Select value={zone} onChange={(e) => setZone(e.target.value)} data-person-zone>
              <option value="">{t('None')}</option>
              {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={t('About')}><Textarea value={about} rows={2} maxLength={MAX_TEXT} onChange={(e) => setAbout(e.target.value)} /></Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-body font-medium text-default">{t('More about them')}</legend>
          {labels.length > 0 && <datalist id={LABELS}>{labels.map((l) => <option key={l} value={l} />)}</datalist>}
          {details.map((d, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2" data-person-detail>
              <Input autoFocus={!d.label} list={LABELS} aria-label={t('Label')} placeholder={t('Label')} value={d.label} maxLength={MAX_WAY_LABEL} onChange={(e) => changeDetail(i, { label: e.target.value })} className="w-32 shrink-0 max-sm:min-w-0 max-sm:flex-1" />
              <Input aria-label={d.label || t('Detail')} value={d.value} maxLength={MAX_WAY_VALUE} onChange={(e) => changeDetail(i, { value: e.target.value })} className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full" />
              <IconButton icon="x" size="sm" label={t('Remove {name}', { name: d.label || t('Detail') })} onClick={() => setDetails(details.filter((_, j) => j !== i))} />
            </div>
          ))}
          {details.length < MAX_DETAILS && <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setDetails([...details, { label: '', value: '' }])} data-person-add-detail>{t('Add a detail')}</Button>}
        </fieldset>
        <Field label={t('To remember')}><Textarea value={remember} rows={3} maxLength={MAX_TEXT} onChange={(e) => setRemember(e.target.value)} /></Field>
        <fieldset className="space-y-3">
          <legend className="mb-1.5 text-body font-medium text-default">{t('Dates')}</legend>
          {dates.map((d, i) => <DateLine key={i} date={d} onChange={(next) => setDates(dates.map((x, j) => (j === i ? next : x)))} onRemove={() => setDates(dates.filter((_, j) => j !== i))} />)}
          {died && <DiedLine died={died} onChange={setDied} />}
          {(dates.length < MAX_DATES || !died) && (
            <div className="flex flex-wrap gap-x-2">
              {!dates.some((d) => d.kind === 'birthday') && <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => addDate('birthday')} data-person-add-birthday>{t('Birthday')}</Button>}
              <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => addDate('other')} data-person-add-date>{t('Another date')}</Button>
              {person && !died && <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setDied('yes')} data-person-add-died>{t('Died')}</Button>}
            </div>
          )}
        </fieldset>
        {(!died || !!person?.gifts) && <Field label={t('Gift ideas')}><Textarea value={gifts} rows={2} maxLength={MAX_TEXT} onChange={(e) => setGifts(e.target.value)} /></Field>}
        {person && (!died || !!person.heard_on) && <Field label={t('Last in touch')}><Input type="date" value={heard} max={logicalToday()} onChange={(e) => setHeard(e.target.value)} className="w-40" data-person-heard-on /></Field>}
        {inPanel ? (
          // The panel's body scrolls with py-3: the buttons stay on its bottom edge, over what scrolls under them.
          <div className="sticky -bottom-3 z-raised -mx-4 -mb-3 flex justify-end gap-2 border-t border-default bg-surface px-4 py-2">{buttons}</div>
        ) : (
          <DialogFooter className="sticky bottom-0 z-raised -mx-4 -mb-[max(1rem,var(--safe-bottom))] border-t border-default bg-surface px-4 pt-2 pb-[max(0.5rem,var(--safe-bottom))] sm:-bottom-4 sm:rounded-b-card">{buttons}</DialogFooter>
        )}
      </form>
  )
  if (inPanel) return form
  return <Dialog title={person ? t('Edit person') : t('New person')} onClose={onClose} size="md" dismissable={false} testId="person-form">{form}</Dialog>
}
