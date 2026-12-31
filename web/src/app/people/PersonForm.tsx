// New person and Edit person (OpenSpec change people): a name is enough; the ways to
// reach them are lines that are added one at a time. New person is a dialog; Edit person
// opens in the side panel beside the person's page from 900 px (person-edit-panel). A part of
// it corrects one section of the page in its place (person-page D3).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { composing } from '../../lib/composeKey'
import { t } from '../../lib/i18n'
import { createPerson, MAX_DATES, MAX_DETAILS, MAX_PLACE, MAX_TEXT, MAX_WAY_LABEL, MAX_WAY_VALUE, MAX_WAYS, updatePerson } from '../../lib/personActions'
import { zoneOfPlace } from '../../lib/peoplePlaces'
import { isPictureURL } from '../../lib/personPictureUrl'
import type { PersonPictureKind } from '../../lib/personPictures'
import { detailsOf, waysOf } from '../../lib/persons'
import { logicalToday } from '../../lib/dates'
import { datesOf, readDied } from '../../lib/touch'
import type { Person, PersonDate, PersonDetail, PersonWay } from '../../lib/types'
import { allZones } from '../../lib/zones'
import { Button, Dialog, DialogFooter, ErrorText, Field, IconButton, Input, Select, Textarea } from '../../ui'
import { closePanel, openPanel } from '../panel'
import { PanelFrame } from '../PanelFrame'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useViewerZone } from '../useViews'
import { DateLine, dateReady, DiedLine } from './DateLine'
import { PersonFace, personHue } from './PersonFace'

const KINDS: { id: PersonWay['kind']; name: () => string; type: string }[] = [
  { id: 'phone', name: () => t('Phone'), type: 'tel' },
  { id: 'email', name: () => t('Email'), type: 'email' },
  { id: 'address', name: () => t('Address'), type: 'text' },
  { id: 'link', name: () => t('Link'), type: 'url' },
]

// In a narrow form the value of a line goes under it, and what is beside its kind takes the room.
const UNDER = 'max-sm:order-last max-sm:basis-full @max-xs:order-last @max-xs:basis-full'
const GROWS = 'max-sm:min-w-0 max-sm:flex-1 @max-xs:min-w-0 @max-xs:flex-1'

/** The labels used on other people, to choose from while a detail is typed. */
const LABELS = 'person-detail-labels'

/**
 * A photo or the picture on top of the page (person-pictures D3): what it is now, Add or Change,
 * Remove. The file is redrawn small on the device before it is kept; nothing leaves it until Save.
 */
function PictureRow({ kind, value, name, id, onChange }: { kind: PersonPictureKind; value: string; name: string; id?: string; onChange: (v: string) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState(false)
  const label = kind === 'photo' ? t('Photo') : t('Top picture')
  const has = isPictureURL(value)
  const pick = async (f: File | undefined) => {
    if (!f) return
    setError(false)
    try {
      // The redrawing is loaded only when a picture is chosen.
      const { personPicture } = await import('../../lib/personPictures')
      onChange(await personPicture(f, kind))
    } catch {
      setError(true)
    }
  }
  return (
    <div data-person-picture={kind}>
      <div className="flex items-center gap-3">
        {/* One column for both previews, so the two names line up. */}
        <span className="flex w-24 shrink-0 justify-center" data-hue={personHue(id ?? 'new')}>
          {kind === 'photo'
            ? <PersonFace person={{ id: id ?? 'new', name: name || '?', photo: value }} size="xl" />
            : has ? <img src={value} alt="" className="h-14 w-full rounded-control object-cover" /> : <span aria-hidden className="h-14 w-full rounded-control bg-hue-solid/30" />}
        </span>
        <span className="min-w-0 flex-1 text-body text-default">{label}</span>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        <Button type="button" variant="secondary" size="sm" onClick={() => file.current?.click()} aria-label={has ? t('Change {name}', { name: label }) : t('Add {name}', { name: label })}>{has ? t('Change') : t('Add')}</Button>
        {/* The bin's place is kept without a picture, so Add and Change stand in one spot. */}
        {has ? <IconButton icon="trash-2" label={t('Remove {name}', { name: label })} onClick={() => onChange('')} /> : <span aria-hidden className="size-10 shrink-0" />}
      </div>
      {error && <ErrorText className="mt-1">{t('This picture could not be used.')}</ErrorText>}
    </div>
  )
}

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

/** The sections of a person's page that are corrected in their place. */
export type PersonPart = 'remember' | 'dates' | 'gifts' | 'about'
/** What a section opens with a new line of. */
export type PersonLine = PersonWay['kind'] | PersonDate['kind'] | 'detail'

export function PersonForm({ person: now, people = [], onClose, inPanel = false, part, line }: { person?: Person; people?: readonly Person[]; onClose: () => void; inPanel?: boolean; /** Only this section, in its place on the page. */ part?: PersonPart; line?: PersonLine }) {
  // What another device changes while the form is open is not in it: Save compares with what was shown.
  const [person] = useState(now)
  const [name, setName] = useState(person?.name ?? '')
  const [nickname, setNickname] = useState(person?.nickname ?? '')
  const [ways, setWays] = useState<PersonWay[]>(() => [...(person ? waysOf(person) : []), ...(KINDS.some((k) => k.id === line) ? [{ kind: line as PersonWay['kind'], label: '', value: '' }] : [])])
  const [about, setAbout] = useState(person?.about ?? '')
  const [remember, setRemember] = useState(person?.remember ?? '')
  const [dates, setDates] = useState<PersonDate[]>(() => [...(person ? datesOf(person) : []), ...(line === 'birthday' || line === 'other' ? [{ kind: line, label: '', date: '' }] : [])])
  const [gifts, setGifts] = useState(person?.gifts ?? '')
  const [died, setDied] = useState(person?.died_on ?? '')
  const [place, setPlace] = useState(person?.lives_in ?? '')
  const [zone, setZone] = useState(person?.timezone ?? '')
  const [details, setDetails] = useState<PersonDetail[]>(() => [...(person ? detailsOf(person) : []), ...(line === 'detail' ? [{ label: '', value: '' }] : [])])
  // undefined until changed here: a picture this device cannot read is never written over.
  const [photo, setPhoto] = useState<string>()
  const [cover, setCover] = useState<string>()
  const viewer = useViewerZone()
  const [zones] = useState(() => allZones(viewer, zone ? [zone] : []).sort())
  const labels = [...new Set(people.flatMap(detailsOf).map((d) => d.label))].filter((l) => !details.some((d) => d.label === l)).sort()
  const changeDetail = (i: number, patch: Partial<PersonDetail>) => setDetails(details.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const addDate = (kind: PersonDate['kind']) => setDates([...dates, { kind, label: '', date: '' }])
  const change = (i: number, patch: Partial<PersonWay>) => setWays(ways.map((w, j) => (j === i ? { ...w, ...patch } : w)))

  // A section opened without a field to type in at once still has the keyboard: Tab goes on in it, Escape closes it.
  const own = useRef<HTMLFormElement>(null)
  useEffect(() => { if (own.current && !own.current.contains(document.activeElement)) own.current.focus() }, [])

  const ready = !!name.trim() && dates.every(dateReady) && details.every((d) => !d.value.trim() || !!d.label.trim()) && (!died || (readDied(died) && (died === 'yes' || died <= logicalToday())))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    const input = { name, nickname, ways, about, remember, dates, gifts, lives_in: place, timezone: zone, details, died_on: died, ...(photo !== undefined && { photo }), ...(cover !== undefined && { cover }) }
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
  const waysPart = (
    <fieldset className="space-y-2 max-sm:space-y-4 @max-xs:space-y-4">
      <legend className="mb-1.5 text-body font-medium text-default">{t('Ways to reach them')}</legend>
      {ways.map((w, i) => {
        const kind = KINDS.find((k) => k.id === w.kind) ?? KINDS[0]
        return (
          <div key={i} className="flex flex-wrap items-center gap-2" data-person-way>
            <Select aria-label={t('Kind')} value={w.kind} onChange={(e) => change(i, { kind: e.target.value as PersonWay['kind'] })} className="w-28 shrink-0 @max-xs:w-24">
              {KINDS.map((k) => <option key={k.id} value={k.id}>{k.name()}</option>)}
            </Select>
            <Input aria-label={kind.name()} type={kind.type} value={w.value} maxLength={MAX_WAY_VALUE} autoFocus={!w.value && i === ways.length - 1 && (i > 0 || !!line)} onChange={(e) => change(i, { value: e.target.value })} className={`min-w-0 flex-1 ${UNDER}`} />
            <Input aria-label={t('Label')} placeholder={t('Label')} value={w.label} maxLength={MAX_WAY_LABEL} onChange={(e) => change(i, { label: e.target.value })} className={`w-20 shrink-0 ${GROWS}`} />
            <IconButton icon="x" size="sm" label={t('Remove {name}', { name: w.value || kind.name() })} onClick={() => setWays(ways.filter((_, j) => j !== i))} />
          </div>
        )
      })}
      {ways.length < MAX_WAYS && (
        <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setWays([...ways, { kind: ways.length === 1 && ways[0].kind === 'phone' ? 'email' : 'phone', label: '', value: '' }])} data-person-add-way>{t('Add a phone, email or address')}</Button>
      )}
    </fieldset>
  )
  const placePart = (
    <div className="flex gap-2 @max-xs:flex-col @max-xs:gap-4">
      <Field label={t('Lives in')} className="min-w-0 flex-1"><Input value={place} maxLength={MAX_PLACE} onChange={(e) => setPlace(e.target.value)} onBlur={() => { if (!zone) setZone(zoneOfPlace(place)) }} data-person-place /></Field>
      <Field label={t('Time zone')} className="min-w-0 flex-1">
        <Select value={zone} onChange={(e) => setZone(e.target.value)} data-person-zone>
          <option value="">{t('None')}</option>
          {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
        </Select>
      </Field>
    </div>
  )
  const detailsPart = (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-body font-medium text-default">{t('More about them')}</legend>
      {labels.length > 0 && <datalist id={LABELS}>{labels.map((l) => <option key={l} value={l} />)}</datalist>}
      {details.map((d, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2" data-person-detail>
          <Input autoFocus={!d.label} list={LABELS} aria-label={t('Label')} placeholder={t('Label')} value={d.label} maxLength={MAX_WAY_LABEL} onChange={(e) => changeDetail(i, { label: e.target.value })} className={`w-32 shrink-0 ${GROWS}`} />
          <Input aria-label={d.label || t('Detail')} value={d.value} maxLength={MAX_WAY_VALUE} onChange={(e) => changeDetail(i, { value: e.target.value })} className={`min-w-0 flex-1 ${UNDER}`} />
          <IconButton icon="x" size="sm" label={t('Remove {name}', { name: d.label || t('Detail') })} onClick={() => setDetails(details.filter((_, j) => j !== i))} />
        </div>
      ))}
      {details.length < MAX_DETAILS && <Button type="button" variant="ghost" size="sm" icon="plus" onClick={() => setDetails([...details, { label: '', value: '' }])} data-person-add-detail>{t('Add a detail')}</Button>}
    </fieldset>
  )
  const datesPart = (
    <fieldset className="space-y-3">
      <legend className={part ? 'sr-only' : 'mb-1.5 text-body font-medium text-default'}>{t('Dates')}</legend>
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
  )
  const aboutPart = <Field label={t('About')}><Textarea value={about} rows={2} maxLength={MAX_TEXT} onChange={(e) => setAbout(e.target.value)} data-person-about /></Field>
  const rememberPart = <Field label={t('To remember')} hideLabel={!!part}><Textarea autoFocus={!!part} value={remember} rows={3} maxLength={MAX_TEXT} onChange={(e) => setRemember(e.target.value)} data-person-remember /></Field>
  const giftsPart = <Field label={t('Gift ideas')} hideLabel={!!part}><Textarea autoFocus={!!part} value={gifts} rows={part ? 3 : 2} maxLength={MAX_TEXT} onChange={(e) => setGifts(e.target.value)} data-person-gifts /></Field>

  if (part) {
    return (
      <form ref={own} tabIndex={-1} aria-label={t('Edit person')} className="@container space-y-4 rounded-card outline-none border border-default bg-surface p-3 dark:bg-raised" onSubmit={submit} noValidate data-person-form={part}
        onKeyDown={(e) => { if (e.key === 'Escape' && !composing(e)) { e.stopPropagation(); onClose() } }}>
        {part === 'remember' ? rememberPart : part === 'gifts' ? giftsPart : part === 'dates' ? datesPart : line === 'detail' ? detailsPart : line ? waysPart : <>{waysPart}{placePart}{aboutPart}{detailsPart}</>}
        <div className="flex justify-end gap-2">{buttons}</div>
      </form>
    )
  }
  const form = (
    // The server checks what is stored; a link or an address half typed is kept as written.
    <form className="space-y-4" onSubmit={submit} noValidate data-person-form={inPanel ? 'panel' : 'dialog'}>
      <div className="space-y-2 pb-2">
        <PictureRow kind="photo" value={photo ?? person?.photo ?? ''} name={name} id={person?.id} onChange={setPhoto} />
        <PictureRow kind="cover" value={cover ?? person?.cover ?? ''} name={name} id={person?.id} onChange={setCover} />
      </div>
      <Field label={t('Name')}><Input autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-person-name /></Field>
      <Field label={t('Nickname')}><Input value={nickname} maxLength={80} onChange={(e) => setNickname(e.target.value)} /></Field>
      {waysPart}
      {placePart}
      {aboutPart}
      {detailsPart}
      {rememberPart}
      {datesPart}
      {(!died || !!person?.gifts) && giftsPart}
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
