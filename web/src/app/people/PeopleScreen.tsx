// The People screen (OpenSpec change people): everybody by name with what is open with
// each; /people/<id> opens a person's page.
import { useDeferredValue, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { inDaysWords } from '../../lib/ago'
import { findPeople, openCount, personOf } from '../../lib/persons'
import { nextDates } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Input, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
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
import { Places } from './Places'
import { setPersonForm, usePersonForm } from './personFormStore'
import { setPeopleView, usePeopleView } from './peopleViewStore'
import { usePeopleModel, useTouch } from './usePeopleModel'
import { dateLabel, openTasksWords } from './words'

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

/** The next day that matters to them, when it is close: "Birthday, in 8 days". */
function Soon({ person, today }: { person: Person; today: string }) {
  const next = nextDates(person, today)[0]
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
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [query, setQuery] = useState('')
  const wanted = useDeferredValue(query)
  const due = useMemo(() => new Set(touch?.due.map((d) => d.person.id)), [touch])
  const shown = useMemo(() => findPeople(model.people, wanted), [model.people, wanted])

  // While the faces of the pinned stand above, the list holds the others; a search looks among everybody.
  const pinned = wanted.trim() ? [] : model.people.filter((p) => p.pinned)
  const rest = pinned.length ? shown.filter((p) => !p.pinned) : shown

  if (!on) return <PeopleOff />
  if (!model.loaded || !touch) return null
  if (id) {
    const person = personOf(model.people, id)
    if (person) return <PersonPage key={person.id} person={person} open={model.open.get(person.id)} everyone={model.open} tasks={model.tasks} people={model.people} circles={touch.circles} due={due.has(person.id)} />
    return (
      <PageBody width="form" data-person-missing>
        <PageHeader title={t('People')} />
        <EmptyState title={t('This person is not in People.')} action={{ label: t('All people'), onClick: () => navigate({ view: 'people' }) }} />
      </PageBody>
    )
  }
  const everyone = (
    <>
      <MaybeSame people={model.people} open={model.open} />
      {model.people.length >= SEARCH_FROM && (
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
        {rest.map((p) => (
          <li key={p.id} className="row-offscreen">
            <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-person-row={p.id}
              className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
              <PersonFace person={p} size="md" />
              <span className="flex min-w-0 flex-1 items-baseline gap-3"><span className="min-w-0 truncate text-body text-strong">{p.name}</span><Soon person={p} today={today} /></span>
              <Open n={openCount(model.open.get(p.id))} />
            </button>
          </li>
        ))}
      </ul>
      {model.people.length > 0 && shown.length === 0 && <EmptyState title={t('Nobody matches.')} />}
    </>
  )
  return (
    <PageBody data-people-page>
      <PageHeader title={t('People')} help="people" barActions
        actions={desktop && <Button variant="primary" size="sm" icon="plus" onClick={() => setPersonForm(true)} data-new-person>{t('New person')}</Button>}
        overflow={<>
          {model.people.length > 0 && <MenuItem icon="users" label={t('New circle')} onSelect={() => { setPeopleView('circles'); setCircleForm({ circle: null }) }} />}
          <MenuItem icon="upload" label={t('Import contacts')} onSelect={() => setImporting(true)} />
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
      {importing && <ImportPeople people={model.people} onClose={() => setImporting(false)} />}
    </PageBody>
  )
}
