// One person in a list (OpenSpec change people-orbit): their face and name, and what is said under it.
import type { Person } from '../../lib/types'
import { navigate } from '../router'
import { PersonFace } from './PersonFace'

export function PersonRow({ person, under, due = false }: { person: Person; under?: string; /** It is time to hear from them. */ due?: boolean }) {
  return (
    <button type="button" onClick={() => navigate({ view: 'people', id: person.id })} data-person-row={person.id}
      className="flex min-h-12 w-full min-w-0 items-center gap-3 rounded-control px-2 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
      <PersonFace person={person} size="md" />
      <span className="user-text min-w-0 flex-1 text-body text-strong"><span className="block truncate">{person.name}</span>{under && <span className={`block truncate text-meta ${due ? 'text-warning' : 'text-muted'}`}>{under}</span>}</span>
    </button>
  )
}
