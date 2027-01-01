// People by where they live (OpenSpec change people-orbit, design D3), with the time it is there.
import { t } from '../../lib/i18n'
import { peoplePlaces, timeIn } from '../../lib/peoplePlaces'
import type { Person } from '../../lib/types'
import { EmptyState } from '../../ui'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { PeopleList, type Listed } from './PeopleList'

export function Places({ people, listed }: { people: readonly Person[]; listed: Listed }) {
  useNowMinutes()
  const places = peoplePlaces(people)
  if (!places.length) return <EmptyState title={t('Nobody has a place yet. Edit a person to say where they live.')} />
  const placed = new Set(places.flatMap((x) => x.people))
  const rest = people.filter((p) => !placed.has(p))
  return (
    <div className="space-y-7" data-people-places>
      {places.map((place) => (
        <section key={place.key} aria-label={place.name} data-place={place.key}>
          <header className="flex items-baseline gap-3 border-b border-soft pb-2">
            <h2 className="user-text min-w-0 text-h3 text-strong">{place.name}</h2>
            {place.timezone && <span className="shrink-0 text-meta tabular-nums text-muted">{timeIn(place.timezone)}</span>}
          </header>
          <div className="pt-1"><PeopleList label={place.name} people={place.people} {...listed} /></div>
        </section>
      ))}
      {rest.length > 0 && (
        <section aria-label={t('No place yet')}>
          <h2 className="border-b border-soft pb-2 text-meta font-semibold text-muted">{t('No place yet')}</h2>
          <div className="pt-1"><PeopleList label={t('No place yet')} people={rest} {...listed} /></div>
        </section>
      )}
    </div>
  )
}
