// The saved people in an event (OpenSpec changes people-in-meetings D4 and people-briefing D1):
// each with what is good to know and what is open with them, so it is at hand when they meet,
// and a note about the meeting that shows here the next time. Loaded with the popover.
import { useMemo, type ReactNode } from 'react'
import { agoWords, inDaysWords } from '../../lib/ago'
import { formatTime } from '../../lib/calendar'
import { formatDate } from '../../lib/dates'
import { useFeature } from '../../lib/features'
import { t } from '../../lib/i18n'
import { NO_TASKS, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { useReferences } from '../../lib/noteLinks'
import { metIn } from '../../lib/personActions'
import { begunOn, peopleIn } from '../../lib/personMeetings'
import { openCount, PERSON_ROLES, type OpenWith, type Persons } from '../../lib/persons'
import { comingDates, heardDays, isAway, SOON_DAYS } from '../../lib/touch'
import type { CalendarEvent, Person } from '../../lib/types'
import { Button, Icon, type IconName } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { LINK_ICON } from '../LinkOption'
import { createNoteWithUndo } from '../notes/noteActions'
import { openNote } from '../notes/openNote'
import { PersonFace } from '../people/PersonFace'
import { usePersons } from '../people/usePeopleModel'
import { dateLabel, ROLE_LABEL, yearsWords } from '../people/words'
import { navigate, routePath } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { EventTaskRow } from './EventTaskRow'
import { useNowMinutes } from './useNowMinutes'

/** Bounds of a popover: the page has the rest. */
const MAX_PEOPLE = 10
const MAX_TASKS = 3
const MAX_NOTES = 2

const Known = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <li className="flex min-w-0 gap-2 text-body text-default">
    <span className="flex w-6 shrink-0 justify-center pt-0.5"><Icon name={icon} size="sm" className="text-faint" /></span>
    <span className="min-w-0 flex-1">{children}</span>
  </li>
)

/** What to have in mind: what you keep about them, a day that comes up with your gift ideas, the last time. */
function GoodToKnow({ person, today }: { person: Person; today: string }) {
  const day = comingDates(person, today).find((d) => d.in <= SOON_DAYS)
  const heard = heardDays(person, today)
  if (!person.remember && !day && heard === null) return null
  return (
    <ul className="space-y-1" data-person-known>
      {person.remember && <Known icon="lightbulb"><span className="user-text line-clamp-4 whitespace-pre-line">{person.remember}</span></Known>}
      {day && (
        <Known icon="gift">
          <span className="user-text">{dateLabel(day)}</span> <span className="text-muted">{[inDaysWords(day.in), yearsWords(day)].filter(Boolean).join(', ')}</span>
          {person.gifts && <span className="user-text line-clamp-2 whitespace-pre-line text-meta text-muted">{person.gifts}</span>}
        </Known>
      )}
      {heard !== null && <Known icon="history">{t('In touch')} <span className="text-muted">{agoWords(heard)}</span></Known>}
    </ul>
  )
}

/** The newest notes that link to them. */
function NotesAbout({ person, onDone }: { person: Person; onDone?: () => void }) {
  const notes = useReferences('person', person.id)?.slice(0, MAX_NOTES) ?? []
  return notes.length > 0 && (
    <div>
      <p className="ps-8 pt-1 text-meta text-muted">{t('Notes')}</p>
      <ul>
        {notes.map((r) => (
          <li key={`${r.kind}:${r.id}`}>
            <button type="button" data-event-note={r.id} onClick={() => { onDone?.(); openNote({ source: r.kind, id: r.id }) }}
              className="flex w-full min-w-0 items-center gap-2 rounded-control py-1 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus pointer-coarse:min-h-11">
              <span className="flex w-6 shrink-0 justify-center"><Icon name={LINK_ICON[r.kind]} size="sm" className="text-faint" /></span>
              <span className="user-text min-w-0 flex-1 truncate">{r.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PersonHere({ ev, person, open, met, today, onDone }: { ev: CalendarEvent; person: Person; open?: OpenWith; /** The meeting began today and nobody said so yet. */ met: boolean; today: string; onDone?: () => void }) {
  const to = { view: 'people', id: person.id } as const
  const page = (e: { preventDefault(): void }) => { e.preventDefault(); onDone?.(); navigate(to) }
  const link = 'rounded-control focus-visible:outline-2 focus-visible:outline-focus hover:underline'
  let left = MAX_TASKS
  const more = openCount(open) - MAX_TASKS
  return (
    <section className="space-y-1" aria-label={person.name} data-event-person={person.id}>
      <div className="flex items-center justify-between gap-2">
        <a href={routePath(to)} onClick={page} className={`flex min-w-0 items-center gap-2 font-medium text-strong ${link}`}>
          <PersonFace person={person} size="sm" /><span className="user-text min-w-0 truncate">{person.name}</span>
        </a>
        {met && <Button size="sm" className="shrink-0" aria-label={t('In touch with {name} today', { name: person.name })} data-event-heard
          onClick={() => act(metIn(ev, [person], { on: today, how: 'met', what: ev.summary }).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))}>{t('In touch today')}</Button>}
      </div>
      <GoodToKnow person={person} today={today} />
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
      <NotesAbout person={person} onDone={onDone} />
    </section>
  )
}

/** A note named after the meeting, with a link to each person, so that it shows here the next time. */
async function takeNotes(ev: CalendarEvent, day: string, people: readonly Person[]) {
  const names = people.map((p) => `[${p.name.replace(/[[\]\\]/g, '')}](?person=${p.id})`).join(', ')
  const id = await createNoteWithUndo({ title: `${ev.summary || t('Event')}, ${formatDate(day, 'compact')}`, description: `${names}\n\n` })
  if (id) openNote({ source: 'note', id })
}

function Here({ persons, ev, onDone }: { persons: Persons; ev: CalendarEvent; onDone?: () => void }) {
  const tasks = useTasksOfEveryWorkspace() ?? NO_TASKS
  const here = useMemo(() => peopleIn(persons, ev).slice(0, MAX_PEOPLE), [persons, ev])
  const open = useMemo(() => persons.open(here.length ? tasks : NO_TASKS), [persons, here, tasks])
  const notes = useFeature('notes')
  const today = useToday()
  const zone = useViewerZone()
  const began = begunOn(ev, `${today}T${formatTime(useNowMinutes())}`, zone)
  return here.length > 0 && (
    <div className="mt-2 space-y-4 border-t border-soft pt-2" data-event-people>
      {here.map((p) => <PersonHere key={p.id} ev={ev} person={p} open={open.get(p.id)} met={began === today && !ev.allDay && p.heard_on !== today && !isAway(p)} today={today} onDone={onDone} />)}
      {notes && <Button size="sm" icon="plus" onClick={() => { onDone?.(); void takeNotes(ev, began ?? ev.start.date, here) }} data-event-take-notes>{t('Take notes')}</Button>}
    </div>
  )
}

export default function EventPeople({ ev, onDone }: { ev: CalendarEvent; onDone?: () => void }) {
  const persons = usePersons()
  return persons ? <Here persons={persons} ev={ev} onDone={onDone} /> : null
}
