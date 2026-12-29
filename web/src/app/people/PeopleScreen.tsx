// The People screen (OpenSpec change people): everybody by name with what is open with
// each; /people/<id> opens a person's page.
import { useDeferredValue, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { inDaysWords } from '../../lib/ago'
import { findPeople, openCount, personOf } from '../../lib/persons'
import { comingDates } from '../../lib/touch'
import { saveContacts } from '../../lib/vcardWrite'
import type { Circle, Person } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Icon, Input, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { useToday } from '../useViews'
import { CircleForm } from './CircleForm'
import { Circles } from './Circles'
import { ImportPeople } from './ImportPeople'
import { Orbit, OrbitCircle } from './Orbit'
import { MaybeSame } from './MergePeople'
import { PersonFace, personHue } from './PersonFace'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { PhoneContacts } from './PhoneContacts'
import { Places } from './Places'
import { setPersonForm, usePersonForm } from './personFormStore'
import { setPeopleView, usePeopleView } from './peopleViewStore'
import { usePeopleModel, useTouch } from './usePeopleModel'
import { dateLabel, diedWords, openTasksWords } from './words'

/** From this many people on, the list can be searched. */
const SEARCH_FROM = 9
/** A day this close is named on a person's row. */
const NAMED_DAYS = 14

function PeopleOff() {
  return (
    <PageBody width="form" data-people-off>
      <PageHeader title={t('People')} />
      <EmptyState title={t('People is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'features', page: 'all', anchor: 'people' })}>{t('Manage features')}</Button>} />
    </PageBody>
  )
}

/** How much is open with a person, the number the sidebar shows; nothing for nothing. */
function Open({ n }: { n: number }) {
  return n > 0 && <span className="shrink-0 text-meta tabular-nums text-muted">{openTasksWords(n)}</span>
}

/** The next day that matters to them, when it is close: "Birthday, in 8 days". A search says who is archived. */
function Soon({ person, today, searching }: { person: Person; today: string; searching: boolean }) {
  const next = comingDates(person, today)[0]
  if (person.archived || person.died_on) return <span className="min-w-0 truncate text-meta text-muted">{[diedWords(person.died_on), searching && person.archived && t('Archived')].filter(Boolean).join(' · ')}</span>
  if (!next || next.in > NAMED_DAYS) return null
  return <span className="min-w-0 truncate text-meta text-muted" data-person-soon>{dateLabel(next)}, {inDaysWords(next.in)}</span>
}

export default function PeopleScreen({ id }: { id?: string }) {
  const on = usePeopleEnabled()
  const model = usePeopleModel()
  const today = useToday()
  const touch = useTouch(model.persons, today)
  const view = usePeopleView()
  const adding = usePersonForm()
  const [circleForm, setCircleForm] = useState<{ circle: Circle | null } | null>(null)
  const [circle, setCircle] = useState('')
  const [importing, setImporting] = useState(false)
  const [onPhone, setOnPhone] = useState(false)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [query, setQuery] = useState('')
  const wanted = useDeferredValue(query)
  const [showAway, setShowAway] = useState(false)
  const due = useMemo(() => new Set(touch?.due.map((d) => d.person.id)), [touch])
  const shown = useMemo(() => findPeople(wanted.trim() ? model.everybody : model.people, wanted), [model, wanted])

  // While the faces of the pinned stand above, the list holds the others; a search looks among everybody.
  const pinned = wanted.trim() ? [] : model.people.filter((p) => p.pinned)
  const rest = pinned.length ? shown.filter((p) => !p.pinned) : shown

  const archived = model.everybody.filter((p) => p.archived)

  if (!on) return <PeopleOff />
  if (!model.loaded || !touch) return null
  if (id) {
    const person = personOf(model.everybody, id)
    if (person) return <PersonPage key={person.id} person={person} open={model.open.get(person.id)} everyone={model.open} tasks={model.tasks} people={model.everybody} circles={touch.circles} />
    return (
      <PageBody width="form" data-person-missing>
        <PageHeader title={t('People')} />
        <EmptyState title={t('This person is not in People.')} action={{ label: t('All people'), onClick: () => navigate({ view: 'people' }) }} />
      </PageBody>
    )
  }
  const row = (p: Person) => (
    <li key={p.id} className="row-offscreen">
      <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-person-row={p.id}
        className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
        <PersonFace person={p} size="md" />
        <span className="flex min-w-0 flex-1 items-baseline gap-3"><span className="min-w-0 truncate text-body text-strong">{p.name}</span><Soon person={p} today={today} searching={!!wanted.trim()} /></span>
        <Open n={openCount(model.open.get(p.id))} />
      </button>
    </li>
  )
  const everyone = (
    <>
      <MaybeSame people={model.people} open={model.open} />
      {model.everybody.length >= SEARCH_FROM && (
        <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} className="mb-4 max-w-sm" />
      )}
      {pinned.length > 0 && (
        <ul aria-label={t('Pinned')} className="-mx-2 mb-6 flex flex-wrap" data-people-pinned>
          {pinned.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-hue={personHue(p.id)}
                className="flex w-28 flex-col items-start gap-2 rounded-card px-2 py-3 text-start hover:bg-hue-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <PersonFace person={p} size="xl" />
                <span className="w-full truncate text-body text-strong">{p.name}</span>
                <Open n={openCount(model.open.get(p.id))} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul data-people-list className="-mx-2">
        {rest.map(row)}
      </ul>
      {archived.length > 0 && !wanted.trim() && (
        <button type="button" aria-expanded={showAway} onClick={() => setShowAway(!showAway)} data-people-archived
          className="-mx-2 mt-2 flex min-h-12 items-center gap-3 rounded-control px-2 text-start text-meta font-semibold text-muted hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
          <span className="flex w-8 justify-center"><Icon name={showAway ? 'chevron-down' : 'chevron-right'} /></span>{t('Archived')} <span className="font-normal tabular-nums">{archived.length}</span>
        </button>
      )}
      {showAway && !wanted.trim() && <ul className="-mx-2">{archived.map(row)}</ul>}
      {model.everybody.length > 0 && shown.length === 0 && wanted.trim() && <EmptyState title={t('Nobody matches.')} />}
    </>
  )
  return (
    <PageBody data-people-page>
      <PageHeader title={t('People')} help="people" barActions
        actions={desktop && <Button variant="primary" size="sm" icon="plus" onClick={() => setPersonForm(true)} data-new-person>{t('New person')}</Button>}
        overflow={<>
          {model.people.length > 0 && <MenuItem icon="users" label={t('New circle')} onSelect={() => { setPeopleView('circles'); setCircleForm({ circle: null }) }} />}
          <MenuItem icon="upload" label={t('Import contacts')} onSelect={() => setImporting(true)} />
          {model.people.length > 0 && <MenuItem icon="download" label={t('Export contacts')} onSelect={() => void saveContacts(model.people)} />}
          <MenuItem icon="smartphone" label={t('Sync with phone')} onSelect={() => setOnPhone(true)} />
        </>} />
      {model.people.length === 0 && (
        <EmptyState title={t('Nobody here yet.')} action={{ label: t('New person'), onClick: () => setPersonForm(true) }} secondary={{ label: t('Import contacts'), onClick: () => setImporting(true) }} />
      )}
      {model.people.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl fill label={t('Show')} value={view} onChange={setPeopleView} className="w-full sm:w-fit" data-people-view
            options={[{ id: 'all', label: t('Everyone') }, { id: 'circles', label: t('Circles') }, { id: 'orbit', label: t('Orbit') }, { id: 'places', label: t('Places') }]} />
          {view === 'orbit' && <OrbitCircle people={model.people} circles={touch.circles} value={circle} onChange={setCircle} />}
        </div>
      )}
      {model.people.length > 0 && view === 'circles' ? (
        <Circles people={model.people} circles={touch.circles} today={today} due={due} onEdit={(circle) => setCircleForm({ circle })} />
      ) : model.people.length > 0 && view === 'orbit' ? (
        <Orbit people={model.people} circles={touch.circles} circle={circle} today={today} onNewCircle={() => setCircleForm({ circle: null })} />
      ) : model.people.length > 0 && view === 'places' ? <Places people={model.people} /> : everyone}
      {adding && <PersonForm people={model.people} onClose={() => setPersonForm(false)} />}
      {circleForm && <CircleForm circle={circleForm.circle} count={touch.circles.length} people={model.people} onClose={() => setCircleForm(null)} />}
      {importing && <ImportPeople people={model.everybody} onClose={() => setImporting(false)} />}
      {onPhone && <PhoneContacts onClose={() => setOnPhone(false)} />}
    </PageBody>
  )
}
