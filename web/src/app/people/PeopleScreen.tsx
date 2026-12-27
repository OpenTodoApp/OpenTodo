// The People screen (OpenSpec change people): everybody by name with what is open with
// each; /people/<id> opens a person's page.
import { useDeferredValue, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { findPeople } from '../../lib/persons'
import { Avatar, avatarHue, Button, EmptyState, Input, MenuItem, PageBody, PageHeader } from '../../ui'
import { navigate } from '../router'
import { ImportPeople } from './ImportPeople'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { usePeopleModel } from './usePeopleModel'
import { openWords } from './words'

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

export default function PeopleScreen({ id }: { id?: string }) {
  const on = usePeopleEnabled()
  const model = usePeopleModel()
  const [dialog, setDialog] = useState<'new' | 'import' | null>(null)
  const [query, setQuery] = useState('')
  const wanted = useDeferredValue(query)
  const shown = useMemo(() => findPeople(model.people, wanted), [model.people, wanted])

  const pinned = model.people.filter((p) => p.pinned)

  if (!on) return <PeopleOff />
  if (!model.loaded) return null
  if (id) {
    const person = model.people.find((p) => p.id === id)
    if (person) return <PersonPage key={id} person={person} open={model.open.get(id)} tasks={model.tasks} />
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
        actions={<Button variant="primary" size="sm" icon="plus" onClick={() => setDialog('new')} data-new-person>{t('New person')}</Button>}
        overflow={<MenuItem icon="upload" label={t('Import contacts')} onSelect={() => setDialog('import')} />} />
      {model.people.length === 0 && (
        <EmptyState title={t('Nobody here yet.')} action={{ label: t('New person'), onClick: () => setDialog('new') }} secondary={{ label: t('Import contacts'), onClick: () => setDialog('import') }} />
      )}
      {pinned.length > 0 && !wanted && (
        <ul aria-label={t('Pinned')} className="mb-6 flex flex-wrap gap-2" data-people-pinned>
          {pinned.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-hue={avatarHue(p.id)}
                className="flex w-28 flex-col items-center gap-2 rounded-card px-2 py-3 text-center hover:bg-hue-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <Avatar id={p.id} name={p.name} size="xl" />
                <span className="w-full truncate text-body text-strong">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {model.people.length >= SEARCH_FROM && (
        <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} className="mb-3 max-w-sm" />
      )}
      <ul data-people-list>
        {shown.map((p) => (
          <li key={p.id} className="row-offscreen">
            <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-person-row={p.id}
              className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
              <Avatar id={p.id} name={p.name} size="md" />
              <span className="min-w-0 flex-1 truncate text-body text-strong">{p.name}</span>
              <span className="shrink-0 text-meta text-muted">{openWords(model.open.get(p.id))}</span>
            </button>
          </li>
        ))}
      </ul>
      {model.people.length > 0 && shown.length === 0 && <EmptyState title={t('Nobody matches.')} />}
      {dialog === 'new' && <PersonForm onClose={() => setDialog(null)} />}
      {dialog === 'import' && <ImportPeople people={model.people} onClose={() => setDialog(null)} />}
    </PageBody>
  )
}
