// The diary (OpenSpec change people-diary, design D4, D5): the moments with people on a
// thread, each day in the colour of who was there, and on top this day in other years.
import { useMemo, useState } from 'react'
import { formatDateParts, monthName } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useMomentRows } from '../../lib/localData'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { byMonth, inOtherYears, keptMoments, type KeptMoment } from '../../lib/moments'
import type { Person } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, PageBody, PageHeader, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { MomentForm } from './MomentForm'
import { PeopleSwitch } from './PeopleSwitch'
import { setPersonForm, usePersonForm } from './personFormStore'
import { PersonForm } from './PersonForm'
import { PersonFace, personHue } from './PersonFace'
import { KIND_LABEL } from './words'

/** How many moments are drawn at first, and how many more at a time. */
const PAGE = 100

/** The kept moments, live; undefined while they are read. */
export function useMoments(): KeptMoment[] | undefined {
  const rows = useMomentRows(usePeopleEnabled())
  return useMemo(() => rows && keptMoments(rows), [rows])
}

const thereOf = (m: KeptMoment, byId: Map<string, Person>, except?: string) => (m.person_ids ?? []).flatMap((id) => (id === except ? [] : byId.get(id) ?? []))
const kindOf = (m: KeptMoment) => KIND_LABEL[m.kind as keyof typeof KIND_LABEL]?.()

/** Who was there: each name opens their page. */
function Who({ people, onHue = false }: { people: readonly Person[]; onHue?: boolean }) {
  if (!people.length) return null
  return (
    <ul className="-ms-1 flex flex-wrap gap-x-2">
      {people.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={() => navigate({ view: 'people', id: p.id })}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-control px-1 text-meta text-default hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus coarse:min-h-11">
            <PersonFace person={p} size="sm" className={onHue ? 'ring-1 ring-hue-solid/40' : undefined} /><span className="user-text">{p.name}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Entry({ moment, byId, except, onEdit }: { moment: KeptMoment; byId: Map<string, Person>; except?: string; onEdit: () => void }) {
  const lead = except ?? moment.person_ids?.find((id) => byId.has(id))
  const facts = [formatDateParts(moment.date, { weekday: 'long' }), kindOf(moment), moment.place].filter(Boolean)
  const words = <>
    <span className="user-text block text-meta text-muted">{facts.join(' · ')}</span>
    {moment.text && <span className="user-text mt-1 block whitespace-pre-line text-prose text-default">{moment.text}</span>}
  </>
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0" data-moment={moment.id}>
      <time dateTime={moment.date} data-hue={lead ? personHue(lead) : 'slate'} className="z-1 h-10 shrink-0 rounded-full bg-(--ot-surface) max-md:bg-canvas">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-hue-soft text-body font-semibold tabular-nums text-hue">{formatDateParts(moment.date, { day: 'numeric' })}</span>
      </time>
      <div className="min-w-0 max-w-[42rem] flex-1 pt-0.5">
        {/* The words are the way into the form; what this device cannot read cannot be changed here. */}
        {Object.keys(moment._e2ee?.raw ?? {}).length ? <div className="py-2">{words}</div> : (
          <button type="button" onClick={onEdit} aria-haspopup="dialog" data-moment-edit
            className="-mx-2 block w-[calc(100%+1rem)] rounded-control px-2 py-2 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">{words}</button>
        )}
        <Who people={thereOf(moment, byId, except)} />
      </div>
    </li>
  )
}

/** The moments on their thread by month; `except` is the person whose page this is. */
export function Thread({ moments, people, except }: { moments: readonly KeptMoment[]; people: readonly Person[]; except?: string }) {
  const [shown, setShown] = useState(PAGE)
  const [editing, setEditing] = useState<KeptMoment | null>(null)
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const year = useToday().slice(0, 4)
  return (
    <>
      {byMonth(moments.slice(0, shown)).map(({ month, moments: list }) => (
        <section key={month} className="mb-8">
          <h2 className="mb-3 text-h2 text-strong first-letter:uppercase">{monthName(month, 'long', !month.startsWith(year))}</h2>
          <ol className="relative before:absolute before:inset-y-2 before:start-5 before:border-s before:border-soft">
            {list.map((m) => <Entry key={m.id} moment={m} byId={byId} except={except} onEdit={() => setEditing(m)} />)}
          </ol>
        </section>
      ))}
      {moments.length > shown && <Button variant="ghost" size="sm" onClick={() => setShown(shown + PAGE)}>{t('Show more')}</Button>}
      {editing && <MomentForm moment={editing} people={people} onClose={() => setEditing(null)} />}
    </>
  )
}

/** This day in another year, large and warm; the faces keep their own colours. */
function OtherYear({ moment, people, year }: { moment: KeptMoment; people: readonly Person[]; year: number }) {
  const there = thereOf(moment, useMemo(() => new Map(people.map((p) => [p.id, p])), [people]))
  const ago = year - Number(moment.date.slice(0, 4))
  return (
    <li data-hue="orange" data-moment-year className="max-w-[45.5rem] rounded-card bg-hue-soft p-4 sm:p-6">
      <p className="user-text text-meta text-hue">{[t('{n, plural, one {A year ago today} other {# years ago today}}', { n: ago }), moment.place].filter(Boolean).join(' · ')}</p>
      <p className="user-text my-2 line-clamp-6 max-w-[40rem] whitespace-pre-line text-h2 text-strong">{moment.text || kindOf(moment)}</p>
      <Who people={there} onHue />
    </li>
  )
}

export function Diary({ people }: { people: readonly Person[] }) {
  const moments = useMoments()
  const today = useToday()
  const adding = usePersonForm()
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  if (!moments) return null
  const years = inOtherYears(moments, today)
  const add = desktop && people.length > 0 && <Button variant="primary" size="sm" icon="plus" onClick={() => setPersonForm(true)} data-keep-moment>{t('Keep a moment')}</Button>
  return (
    <PageBody data-people-diary>
      <PageHeader title={t('Diary')} help="people" barActions actions={add} />
      <PeopleSwitch value="diary" />
      {years.length > 0 && <ul aria-label={t('In other years')} className="mb-8 space-y-3">{years.slice(0, 3).map((m) => <OtherYear key={m.id} moment={m} people={people} year={Number(today.slice(0, 4))} />)}</ul>}
      <Thread moments={moments} people={people} />
      {moments.length === 0 && (people.length
        ? <EmptyState title={t('No moments yet.')} action={{ label: t('Keep a moment'), onClick: () => setPersonForm(true) }} />
        : <EmptyState title={t('Nobody here yet.')} action={{ label: t('All people'), onClick: () => navigate({ view: 'people' }) }} />)}
      {adding && (people.length ? <MomentForm people={people} onClose={() => setPersonForm(false)} /> : <PersonForm onClose={() => setPersonForm(false)} />)}
    </PageBody>
  )
}
