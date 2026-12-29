// Who of your people is in an event of Today's agenda (OpenSpec change people-briefing, design
// D2): their faces at the end of its row. The row opens what is good to know.
import { peopleIn } from '../../lib/personMeetings'
import { isAway } from '../../lib/touch'
import type { CalendarEvent, Person } from '../../lib/types'
import { PersonFace } from './PersonFace'
import { usePersons } from './usePeopleModel'

/** How many faces a meeting shows. */
const MAX_FACES = 3

export const Faces = ({ people, className = '' }: { people: readonly Person[]; className?: string }) => (
  <span className={`flex shrink-0 gap-0.5 ${className}`}>{people.slice(0, MAX_FACES).map((p) => <PersonFace key={p.id} person={p} size="sm" />)}</span>
)

export default function EventFaces({ ev }: { ev: CalendarEvent }) {
  const persons = usePersons()
  const people = persons ? peopleIn(persons, ev).filter((p) => !isAway(p)) : []
  return people.length > 0 && <Faces people={people} className="ms-auto" />
}
