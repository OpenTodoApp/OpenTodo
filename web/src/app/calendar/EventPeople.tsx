// The saved people in an event (OpenSpec change people-in-meetings, design D4): each with
// what is open with them, so it is at hand when they meet. Loaded with the popover.
import { useMemo } from 'react'
import { t } from '../../lib/i18n'
import { NO_TASKS, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { openCount, PERSON_ROLES, type OpenWith, type Persons } from '../../lib/persons'
import type { CalendarEvent, Person } from '../../lib/types'
import { PersonFace } from '../people/PersonFace'
import { usePersons } from '../people/usePeopleModel'
import { ROLE_LABEL } from '../people/words'
import { navigate, routePath } from '../router'
import { EventTaskRow } from './EventTaskRow'

/** Bounds of a popover: the page has the rest. */
const MAX_PEOPLE = 10
const MAX_TASKS = 3

function PersonHere({ person, open, onDone }: { person: Person; open?: OpenWith; onDone?: () => void }) {
  const to = { view: 'people', id: person.id } as const
  const page = (e: { preventDefault(): void }) => { e.preventDefault(); onDone?.(); navigate(to) }
  const link = 'rounded-control focus-visible:outline-2 focus-visible:outline-focus hover:underline'
  let left = MAX_TASKS
  const more = openCount(open) - MAX_TASKS
  return (
    <section className="space-y-1" aria-label={person.name} data-event-person={person.id}>
      <a href={routePath(to)} onClick={page} className={`flex min-w-0 items-center gap-2 font-medium text-strong ${link}`}>
        <PersonFace person={person} size="sm" /><span className="user-text min-w-0 truncate">{person.name}</span>
      </a>
      {open && PERSON_ROLES.map((role) => {
        const tasks = open[role].slice(0, left)
        left -= tasks.length
        return tasks.length > 0 && (
          <div key={role}>
            <p className="ps-8 pt-1 text-meta text-muted">{ROLE_LABEL[role]()}</p>
            <ul>{tasks.map((x) => <li key={x.id}><EventTaskRow task={x} onDone={onDone} /></li>)}</ul>
          </div>
        )
      })}
      {more > 0 && <a href={routePath(to)} onClick={page} className={`ms-8 inline-flex items-center text-meta text-accent pointer-coarse:min-h-11 ${link}`}>{t('{n} more', { n: more })}</a>}
    </section>
  )
}

function Here({ persons, ev, onDone }: { persons: Persons; ev: CalendarEvent; onDone?: () => void }) {
  const tasks = useTasksOfEveryWorkspace() ?? NO_TASKS
  const here = useMemo(() => persons.in(ev.summary, ev.guests ?? []).slice(0, MAX_PEOPLE), [persons, ev])
  const open = useMemo(() => persons.open(here.length ? tasks : NO_TASKS), [persons, here, tasks])
  return here.length > 0 && (
    <div className="mt-2 space-y-3 border-t border-soft pt-2">
      {here.map((p) => <PersonHere key={p.id} person={p} open={open.get(p.id)} onDone={onDone} />)}
    </div>
  )
}

export default function EventPeople({ ev, onDone }: { ev: CalendarEvent; onDone?: () => void }) {
  const persons = usePersons()
  return persons ? <Here persons={persons} ev={ev} onDone={onDone} /> : null
}
