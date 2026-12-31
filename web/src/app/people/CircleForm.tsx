// New circle and Edit circle (OpenSpec change people-in-touch): its name, how often to hear
// from the people in it, its colour and who is in it, saved as one step. Who is in it is
// chosen, or found by conditions (people-smart).
import { useState, type FormEvent } from 'react'
import { MAX_CIRCLE_NAME, saveCircle } from '../../lib/circleActions'
import { t } from '../../lib/i18n'
import { peoplePlaces, placeKey } from '../../lib/peoplePlaces'
import { findPeople, PERSON_ROLES, type PersonRole } from '../../lib/persons'
import { isSmart, matching, ruleOf, type Around, type CircleRule } from '../../lib/smartCircles'
import { inCircle } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, Checkbox, Dialog, DialogFooter, Field, HUES, Input, SegmentedControl, Select } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { ColourSwatches } from '../menus/projectAppearance'
import { PersonFace } from './PersonFace'
import { everyWords, longWords, rhythmsWith, ROLE_LABEL } from './words'

/** From this many people on, they can be searched. */
const SEARCH_FROM = 9
/** The colours a new circle takes in turn. */
const FIRST = ['red', 'orange', 'teal', 'blue', 'violet', 'green'] as const

/** How long without being in touch, and how far off a birthday, can be asked for. */
const QUIET = [30, 90, 180, 365]
const AHEAD = [7, 30, 90]
const withOne = (days: readonly number[], one: number | undefined) => (one === undefined || days.includes(one) ? days : [...days, one].sort((a, b) => a - b))
/** How many of those found are shown. */
const FACES = 8

/** The conditions, each "Any" until it is chosen, and who meets them now. */
function Conditions({ rule, circle, people, around, onChange }: { rule: CircleRule; circle: Circle | null; people: readonly Person[]; around: Around; onChange: (rule: CircleRule) => void }) {
  const set = (patch: CircleRule) => onChange(Object.fromEntries(Object.entries({ ...rule, ...patch }).filter(([, v]) => v !== undefined && v !== '')))
  const days = (v: string) => (v ? Number(v) : undefined)
  const chosen = around.circles.filter((c) => !isSmart(c) && c.id !== circle?.id)
  const places = peoplePlaces(people).map((p) => p.name)
  const place = rule.place && (places.find((p) => placeKey(p) === placeKey(rule.place!)) ?? rule.place)
  const found = matching(rule, people, around)
  const any = <option value="">{t('Any')}</option>
  return (
    <div className="space-y-4" data-circle-conditions>
      {Object.keys(rule).length > 0 && (
        <div role="status" className="flex min-h-9 items-center gap-2 text-meta text-muted" data-circle-found={found.length}>
          {found.length > 0 && <span aria-hidden="true" className="flex -space-x-1 rtl:space-x-reverse">{found.slice(0, FACES).map((p) => <PersonFace key={p.id} person={p} size="md" className="ring-2 ring-surface" />)}</span>}
          {found.length > 0 ? t('{n, plural, one {# person} other {# people}}', { n: found.length }) : t('Nobody matches.')}
        </div>
      )}
      {chosen.length > 0 && (
        <Field label={t('Also in')}><Select value={rule.circle ?? ''} onChange={(e) => set({ circle: e.target.value })}>
          {any}{chosen.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select></Field>
      )}
      <Field label={t('Lives in')}><Select value={place ?? ''} onChange={(e) => set({ place: e.target.value })} data-circle-place>
        {any}{(place && !places.includes(place) ? [place, ...places] : places).map((p) => <option key={p} value={p}>{p}</option>)}
      </Select></Field>
      <Field label={t('Not in touch for')}><Select value={rule.quiet ?? ''} onChange={(e) => set({ quiet: days(e.target.value) })} data-circle-quiet>
        {any}{withOne(QUIET, rule.quiet).map((n) => <option key={n} value={n}>{longWords(n)}</option>)}
      </Select></Field>
      <Field label={t('Tasks with them')}><Select value={rule.open ?? ''} onChange={(e) => set({ open: (e.target.value || undefined) as PersonRole | 'any' | undefined })}>
        {any}<option value="any">{t('Something open')}</option>{PERSON_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]()}</option>)}
      </Select></Field>
      <Field label={t('Birthday')}><Select value={rule.birthday ?? ''} onChange={(e) => set({ birthday: days(e.target.value) })}>
        {any}{withOne(AHEAD, rule.birthday).map((n) => <option key={n} value={n}>{t('Next {n} days', { n })}</option>)}
      </Select></Field>
    </div>
  )
}

export function CircleForm({ circle, around, people, first, brief = false, onClose, onSaved }: {
  circle: Circle | null
  /** The circles there are, a new one taking the next colour, and what conditions are held against. */
  around: Around
  people: readonly Person[]
  /** Who is already chosen for a new circle. */
  first?: readonly string[]
  /** Who is in it is settled: only its name, colour and rhythm are asked. */
  brief?: boolean
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const [name, setName] = useState(circle?.name ?? '')
  const [every, setEvery] = useState(circle?.every ?? 30)
  const [color, setColor] = useState(circle?.color || HUES.find((h) => h.name === FIRST[around.circles.length % FIRST.length])!.hex)
  const [members, setMembers] = useState<ReadonlySet<string>>(() => new Set(circle ? people.filter((p) => inCircle(p, circle)).map((p) => p.id) : first ?? []))
  const [smart, setSmart] = useState(!!circle && isSmart(circle))
  const [rule, setRule] = useState<CircleRule>(() => (circle && ruleOf(circle)) ?? {})
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const mark = (id: string, on: boolean) => {
    const next = new Set(members)
    if (on) next.add(id)
    else next.delete(id)
    setMembers(next)
  }
  const choose = (byRule: boolean) => {
    // Nobody was ever put in it: start from who is in it now.
    if (!byRule && !members.size) setMembers(new Set(matching(rule, people, around).map((p) => p.id)))
    setSmart(byRule)
  }
  const ready = !!name.trim() && (!smart || Object.keys(rule).length > 0)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    act((async () => {
      try {
        const r = await saveCircle(circle, { name, color, every, members, rule: smart ? JSON.stringify(rule) : '' }, people)
        onClose()
        onSaved?.(r.id)
        if (r.entry) showUndoToast(r.label, r.entry.id)
      } finally { setBusy(false) }
    })())
  }
  return (
    <Dialog title={circle ? t('Edit circle') : t('New circle')} onClose={onClose} size="md" dismissable={false} testId="circle-form">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={t('Name')}><Input autoFocus value={name} maxLength={MAX_CIRCLE_NAME} onChange={(e) => setName(e.target.value)} data-circle-name /></Field>
        <div>
          <p aria-hidden="true" className="text-body font-medium text-default">{t('Colour')}</p>
          <div className="-mx-1.5 in-data-[overlay=sheet]:-mx-3"><ColourSwatches color={color} onPick={setColor} /></div>
        </div>
        {people.length > 0 && !brief && (
          <SegmentedControl fill label={t('People')} value={smart ? 'rule' : 'hand'} onChange={(v) => choose(v === 'rule')} className="w-full" data-circle-who
            options={[{ id: 'hand', label: t('By hand') }, { id: 'rule', label: t('By conditions') }]} />
        )}
        {smart ? <Conditions rule={rule} circle={circle} people={people} around={around} onChange={setRule} /> : (
          <Field label={t('Hear from them')}>
            <Select value={String(every)} onChange={(e) => setEvery(Number(e.target.value))} data-circle-every>
              {rhythmsWith(every).map((n) => <option key={n} value={n}>{everyWords(n)}</option>)}
            </Select>
          </Field>
        )}
        {!smart && people.length > 0 && !brief && (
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
          <Button type="submit" variant="primary" size="sm" disabled={!ready || busy} data-circle-save>{circle ? t('Save') : t('Add circle')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  )
}
