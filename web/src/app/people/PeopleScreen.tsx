// The People screen (OpenSpec change people): everybody by name with what is open with
// each; /people/<id> opens a person's page.
import { useDeferredValue, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { findPeople, openCount } from '../../lib/persons'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Input, MenuItem, PageBody, PageHeader, useMediaQuery } from '../../ui'
import { DIARY, navigate } from '../router'
import { Diary } from './Diary'
import { ImportPeople } from './ImportPeople'
import { PeopleSwitch } from './PeopleSwitch'
import { PersonFace, personHue } from './PersonFace'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { setPersonForm, usePersonForm } from './personFormStore'
import { usePeopleModel } from './usePeopleModel'
import { openTasksWords } from './words'

/** From this many people on, the list can be searched. */
const SEARCH_FROM = 9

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

export default function PeopleScreen({ id }: { id?: string }) {
  const on = usePeopleEnabled()
  const model = usePeopleModel()
  const adding = usePersonForm()
  const [importing, setImporting] = useState(false)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [query, setQuery] = useState('')
  const wanted = useDeferredValue(query)
  const shown = useMemo(() => findPeople(model.people, wanted), [model.people, wanted])

  // While the faces of the pinned stand above, the list holds the others; a search looks among everybody.
  const pinned = wanted.trim() ? [] : model.people.filter((p) => p.pinned)
  const rest = pinned.length ? shown.filter((p) => !p.pinned) : shown

  if (!on) return <PeopleOff />
  if (!model.loaded) return null
  if (id === DIARY) return <Diary people={model.people} />
  if (id) {
    const person = model.people.find((p) => p.id === id)
    if (person) return <PersonPage key={id} person={person} open={model.open.get(id)} people={model.people} tasks={model.tasks} />
    return (
      <PageBody width="form" data-person-missing>
        <PageHeader title={t('People')} />
        <EmptyState title={t('This person is not in People.')} action={{ label: t('All people'), onClick: () => navigate({ view: 'people' }) }} />
      </PageBody>
    )
  }
  return (
    <PageBody data-people-page>
      <PageHeader title={t('People')} help="people" barActions
        actions={desktop && <Button variant="primary" size="sm" icon="plus" onClick={() => setPersonForm(true)} data-new-person>{t('New person')}</Button>}
        overflow={<MenuItem icon="upload" label={t('Import contacts')} onSelect={() => setImporting(true)} />} />
      <PeopleSwitch value="people" />
      {model.people.length === 0 && (
        <EmptyState title={t('Nobody here yet.')} action={{ label: t('New person'), onClick: () => setPersonForm(true) }} secondary={{ label: t('Import contacts'), onClick: () => setImporting(true) }} />
      )}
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
              <span className="min-w-0 flex-1 truncate text-body text-strong">{p.name}</span>
              <Open n={openCount(model.open.get(p.id))} />
            </button>
          </li>
        ))}
      </ul>
      {model.people.length > 0 && shown.length === 0 && <EmptyState title={t('Nobody matches.')} />}
      {adding && <PersonForm onClose={() => setPersonForm(false)} />}
      {importing && <ImportPeople people={model.people} onClose={() => setImporting(false)} />}
    </PageBody>
  )
}
