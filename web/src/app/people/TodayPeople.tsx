// People in Today (OpenSpec change people-in-touch, design D4, drawing A): whose day it is, and
// up to three people it is time to hear from, as pills above the tasks, on a phone as rows of one
// card like its Habits row. A name opens the person, its check says you were in touch today.
// Above them, today's meetings with them (people-briefing D2, drawing A): one opens what is good
// to know before it. A person it is time to hear from shows the first thing under "To talk about"
// instead of how long it has been (today-talk-topic, drawing A).
import { useMemo, useRef, useState } from 'react'
import { agoWords } from '../../lib/ago'
import { formatTime } from '../../lib/calendar'
import { formatTime as formatWallTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { isHidden, useHiddenEvents } from '../../lib/hiddenEvents'
import { useVisibleCalendarEvents } from '../../lib/liveData'
import { NO_TASKS, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { usePersonTouchRows, useUserPrefsRow } from '../../lib/localData'
import { heardFrom, metIn, notMetIn } from '../../lib/personActions'
import { meetingsOver, meetingsToday } from '../../lib/personMeetings'
import type { Persons } from '../../lib/persons'
import { todayEventsShown } from '../../lib/userPrefs'
import { comingDates, MAX_DUE, type NextDate } from '../../lib/touch'
import type { CalendarEvent, Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, Icon, IconButton, Popover, Tooltip, type IconName } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { eventTimeText } from '../CalendarEvents'
import EventPeople from '../calendar/EventPeople'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { navigate } from '../router'
import { useViewerZone } from '../useViews'
import { Faces } from './EventFaces'
import { PersonFace } from './PersonFace'
import { LineForm } from './LineForm'
import { usePersons, useTouch } from './usePeopleModel'
import { dateLabel, yearsWords } from './words'

const PILL = 'relative flex h-9 min-w-0 max-w-full items-center gap-2 rounded-full bg-sunken ps-1.5 hover:bg-hover max-md:h-auto max-md:min-h-12 max-md:gap-3 max-md:rounded-none max-md:bg-transparent max-md:ps-4'
const HIT = "flex min-w-0 items-center rounded-full text-start text-body text-default max-md:flex-1 after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus"
const HEADING = 'mb-1.5 text-meta font-medium text-muted max-md:mx-2'
const LIST = 'flex flex-wrap gap-1.5 max-md:block max-md:divide-y max-md:divide-soft max-md:overflow-hidden max-md:rounded-phone-card max-md:bg-surface max-md:dark:bg-raised'

function Meeting({ ev, time, people, zone }: { ev: CalendarEvent; time: string; people: readonly Person[]; zone?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const title = ev.summary || t('Busy')
  return (
    <li data-today-meeting={ev.id} className={`${PILL} pe-3 max-md:pe-4`}>
      <button ref={ref} type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${HIT} gap-2 max-md:gap-3`}>
        <Faces people={people} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="user-text min-w-0 truncate max-md:flex-1">{title}</span>
          <span className="shrink-0 text-meta text-muted">{formatWallTime(time)}</span>
        </span>
      </button>
      <Popover open={open} onClose={close} anchor={ref} label={title} width="sm:w-96" className="p-4" align="start">
        <p className="user-text font-medium text-strong max-sm:hidden">{title}</p>
        <p className="user-text text-meta text-muted">{[eventTimeText(ev, zone), ev.location].filter(Boolean).join(', ')}</p>
        <EventPeople ev={ev} onDone={close} />
      </Popover>
    </li>
  )
}

/** Today's meetings with somebody you keep; with Today's agenda on, its rows show them instead. */
function Meetings({ persons, today }: { persons: Persons; today: string }) {
  const { events } = useVisibleCalendarEvents()
  const hidden = useHiddenEvents()
  const agenda = todayEventsShown(useUserPrefsRow())
  const zone = useViewerZone()
  const now = `${today}T${formatTime(useNowMinutes())}`
  const meetings = useMemo(() => (agenda ? [] : meetingsToday(persons, events.filter((ev) => !isHidden(hidden, ev)), now, zone)), [agenda, persons, events, hidden, now, zone])
  return meetings.length > 0 && (
    <section aria-label={t('Meeting today')} className="mb-4 px-2 max-md:mb-3 max-md:px-0" data-today-meetings>
      <h2 className={HEADING}>{t('Meeting today')}</h2>
      <ul className={LIST}>{meetings.map(({ ev, time, people }) => <Meeting key={ev.id} ev={ev} time={time} people={people} zone={zone} />)}</ul>
    </section>
  )
}

const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))

/** A meeting that is over: Yes notes it, its name opens the line to write in, No asks no more. */
function Over({ ev, day, time, people, today }: ReturnType<typeof meetingsOver>[number] & { today: string }) {
  const [writing, setWriting] = useState(false)
  const title = ev.summary || t('Busy')
  const line = { on: day, how: 'met', what: ev.summary }
  return (
    <li data-today-over={ev.id} className={`${PILL} pe-1 max-md:py-1.5 max-md:pe-2`}>
      <button type="button" aria-haspopup="dialog" onClick={() => setWriting(true)} className={`${HIT} gap-2 max-md:gap-3`}>
        <Faces people={people} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="user-text min-w-0 truncate max-md:line-clamp-2 max-md:flex-1 max-md:whitespace-normal">{title}</span>
          <span className="shrink-0 text-meta text-muted max-md:hidden">{day === today ? formatWallTime(time) : t('Yesterday')}</span>
        </span>
      </button>
      <span className="relative z-1 flex">
        <Button size="sm" variant="ghost" aria-label={`${t('Yes')}, ${title}`} onClick={() => run(metIn(ev, people, line))} className="rounded-full" data-today-met>{t('Yes')}</Button>
        <Button size="sm" variant="ghost" aria-label={`${t('No')}, ${title}`} onClick={() => run(notMetIn(ev, people))} className="rounded-full" data-today-not-met>{t('No')}</Button>
      </span>
      {writing && <LineForm people={people} line={line} onSave={(next, chosen) => run(metIn(ev, chosen, next))} onClose={() => setWriting(false)} />}
    </li>
  )
}

/** The meetings with somebody you keep that are over, until you say whether you met (people-history D3). */
function useMeetingsOver(persons: Persons, today: string) {
  const { events } = useVisibleCalendarEvents()
  const hidden = useHiddenEvents()
  const touches = usePersonTouchRows()
  const zone = useViewerZone()
  const now = `${today}T${formatTime(useNowMinutes())}`
  return useMemo(() => (touches ? meetingsOver(persons, events.filter((ev) => !isHidden(hidden, ev)), touches, now, zone) : []), [persons, events, hidden, touches, now, zone])
}

/** Asks about them; who is asked about here is not in In touch below as well. */
function OverAndTouch({ persons, today }: { persons: Persons; today: string }) {
  const over = useMeetingsOver(persons, today)
  const asked = useMemo(() => new Set(over.flatMap((o) => o.people.map((p) => p.id))), [over])
  return <>
    {over.length > 0 && <section aria-label={t('Did you meet?')} className="mb-4 px-2 max-md:mb-3 max-md:px-0" data-today-meetings-over>
      <h2 className={HEADING}>{t('Did you meet?')}</h2>
      <ul className={LIST}>{over.map((o) => <Over key={o.ev.id} {...o} today={today} />)}</ul>
    </section>}
    <Touch persons={persons} today={today} asked={asked} />
  </>
}

/** The first thing to talk about with someone, and how many more there are. */
type Topic = { title: string; more: number; ago: string }

function Pill({ person, icon, say, topic, onHeard }: { person: Person; icon?: IconName; say: string; topic?: Topic; onHeard?: () => void }) {
  return (
    <li data-today-person={person.id} className={`${PILL} ${onHeard ? 'pe-1 max-md:pe-2' : 'pe-3 max-md:pe-4'}`}>
      <PersonFace person={person} size="sm" />
      <Tooltip label={topic?.ago} disabled={!topic?.ago}>
      <button type="button" onClick={() => navigate({ view: 'people', id: person.id })}
        className={HIT}>
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className={`min-w-0 truncate max-md:flex-1 ${topic ? 'max-w-[50%] max-md:max-w-none max-md:flex-none' : ''}`}>{person.name}</span>
          {topic ? (
            <span className="flex min-w-0 items-baseline gap-1.5 text-meta text-muted max-md:flex-1 max-md:justify-end" data-today-topic>
              <Icon name="message-circle" size="sm" className="shrink-0 self-center" />
              <span className="user-text min-w-0 truncate">{topic.title}</span>
              {topic.more > 0 && <span className="shrink-0 text-faint">{t('+{n}', { n: topic.more })}</span>}
            </span>
          ) : (icon || say) && <span className="shrink-0 text-meta text-muted">{icon && <Icon name={icon} className="me-1 inline-block align-[-0.15em]" />}{say}</span>}
        </span>
      </button>
      </Tooltip>
      {onHeard && <IconButton icon="check" size="sm" label={t('In touch with {name} today', { name: person.name })} onClick={onHeard} className="relative z-1 rounded-full" data-today-heard />}
    </li>
  )
}

const dayWords = (d: NextDate) => (d.kind === 'birthday' ? yearsWords(d) || dateLabel(d) : [dateLabel(d), yearsWords(d)].filter(Boolean).join(', '))

export default function TodayPeople({ today }: { today: string }) {
  const persons = usePersons()
  return persons ? <><Meetings persons={persons} today={today} /><OverAndTouch persons={persons} today={today} /></> : null
}

function Touch({ persons, today, asked }: { persons: Persons; today: string; asked: ReadonlySet<string> }) {
  const touch = useTouch(persons, today)
  const tasks = useTasksOfEveryWorkspace() ?? NO_TASKS
  const due = useMemo(() => touch?.due.filter((d) => !asked.has(d.person.id)).slice(0, MAX_DUE) ?? [], [touch, asked])
  const open = useMemo(() => persons.open(due.length ? tasks : NO_TASKS), [persons, due, tasks])
  if (!touch) return null
  const days = persons.people.flatMap((person) => comingDates(person, today).filter((d) => d.in === 0).map((d) => ({ person, d })))
  if (!days.length && !due.length) return null
  const topic = (id: string, ago: string): Topic | undefined => {
    const talk = open.get(id)?.talk ?? []
    return talk.length ? { title: talk[0].title, more: talk.length - 1, ago } : undefined
  }
  return (
    <section aria-label={t('In touch')} className="mb-4 px-2 max-md:mb-3 max-md:px-0" data-today-people>
      <h2 className={HEADING}>{t('In touch')}</h2>
      <ul className={LIST}>
      {days.map(({ person, d }) => <Pill key={`${person.id}:${d.label}`} person={person} icon="gift" say={dayWords(d)} />)}
      {due.map(({ person, days, heard }) => (
        <Pill key={person.id} person={person} say={heard ? agoWords(days) : ''} topic={topic(person.id, heard ? agoWords(days) : '')} onHeard={() => run(heardFrom(person))} />
      ))}
      </ul>
    </section>
  )
}
