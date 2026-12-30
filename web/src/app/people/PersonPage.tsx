// A person's page (OpenSpec change people, design D3 and D6, layout B): what is open
// with them in the centre, who they are in a Details panel beside it. Where there is
// no room for both, Open, History and Details switch.
import { useMemo, useState, type ReactNode } from 'react'
import { agoWords, inDaysWords } from '../../lib/ago'
import { formatTime } from '../../lib/calendar'
import { setInCircle } from '../../lib/circleActions'
import { DAYS_BEFORE, daysBefore, setDayReminder, useDayReminders } from '../../lib/dayReminders'
import { composing } from '../../lib/composeKey'
import { formatDateHeading, localDueOf, zoneCity } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useVisibleCalendarEvents } from '../../lib/liveData'
import { safeHref } from '../../lib/markdown'
import { addTaskWith, archivePerson, canWait, deletePerson, hidePersonFromAi, pinPerson, setPersonRole } from '../../lib/personActions'
import { useMemberships } from '../../lib/localData'
import { timeIn } from '../../lib/peoplePlaces'
import { detailsOf, nothingOpen, openCount, PERSON_ROLES, shortLoanTitle, waysOf, type OpenWith, type PersonRole } from '../../lib/persons'
import { readable as isReadable } from '../../lib/peopleMerge'
import { nextMeetings } from '../../lib/personMeetings'
import { isSmart, type Around } from '../../lib/smartCircles'
import { comingDates, heardDays, inCircle, isAway, nextDates, SOON_DAYS } from '../../lib/touch'
import { saveContacts } from '../../lib/vcardWrite'
import type { CalendarEvent, CalendarSubscription, Person, PersonDate, PersonWay, Task } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Badge, Button, DESKTOP_HEADER_QUERY, Icon, IconButton, Input, LinkButton, Menu, MenuItem, MenuSeparator, PageBody, PageHeader, SegmentedControl, type ActionItem, useMediaQuery } from '../../ui'
import { act } from '../actionError'
import { LinkedRefs } from '../Markdown'
import { ListReorderContext, type ListReorder } from '../bulk/BulkActions'
import { showUndoToast } from '../bulk/toastStore'
import { TaskGroups, type TaskGroup } from '../method/TaskGroups'
import { eventTimeText, useEventDetails } from '../CalendarEvents'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { SPLIT_QUERY } from '../panel'
import { navigate } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { CircleForm } from './CircleForm'
import { Away, InTouch } from './InTouch'
import { LoanForm, type LoanRole } from './LoanForm'
import { MergeWith } from './MergePeople'
import { isPictureURL } from '../../lib/personPictureUrl'
import { PersonFace, personHue } from './PersonFace'
import { openPersonEdit, PersonForm } from './PersonForm'
import { PersonHistory } from './PersonHistory'
import { PersonTies } from './PersonTies'
import { WaitingOnThem } from '../../lib/waitingOnThem'
import { usePersons } from './usePeopleModel'
import { ExceptThem } from './TaskPeople'
import { beforeWords, dateLabel, dayWords, openTasksWords, ROLE_LABEL, WAY_LABEL, yearsWords } from './words'

const NOTHING = nothingOpen()

const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))

/** The line a task is added on: Enter adds it and keeps the line for the next one. */
function AddLine({ label, onAdd, onClose }: { label: string; onAdd: (title: string) => void; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const add = () => { if (title.trim()) { onAdd(title.trim()); setTitle('') } }
  return (
    <Input autoFocus value={title} aria-label={label} placeholder={t('Task name')} onChange={(e) => setTitle(e.target.value)} className="my-1" data-person-add-line
      onBlur={() => { add(); onClose() }}
      onKeyDown={(e) => {
        if (composing(e)) return
        if (e.key === 'Enter') { e.preventDefault(); add() }
        if (e.key === 'Escape') { e.stopPropagation(); setTitle(''); onClose() }
      }} />
  )
}

function wayHref(w: PersonWay): string | null {
  if (w.kind === 'phone') return `tel:${w.value.replace(/[^\d+*#,;]/g, '')}`
  if (w.kind === 'email') return safeHref(`mailto:${w.value}`)
  return w.kind === 'link' ? safeHref(/^[a-z][a-z\d+.-]*:/i.test(w.value) ? w.value : `https://${w.value}`) : null
}

/** On a phone the details are cards of rows, as a task's facts are; beside the tasks they are plain. */
const CARD = '@max-3xl:overflow-hidden @max-3xl:rounded-phone-card @max-3xl:bg-surface @max-3xl:shadow-1 @max-3xl:dark:bg-raised'
const NOTE = `user-text whitespace-pre-line text-body text-default ${CARD} @max-3xl:px-4 @max-3xl:py-3`

/** One way to reach them: the whole row calls, writes or opens. */
function Way({ way }: { way: PersonWay }) {
  const href = wayHref(way)
  const inner = <>
    <span className="block text-meta text-muted first-letter:uppercase">{way.label || (WAY_LABEL[way.kind] ?? WAY_LABEL.link)()}</span>
    <span className={`user-text block whitespace-pre-line text-body ${href ? 'text-accent group-hover:underline' : 'text-default'}`}>{way.value}</span>
  </>
  const row = 'group block min-w-0 py-1.5 @max-3xl:min-h-12 @max-3xl:px-4 @max-3xl:py-2'
  return href
    ? <a href={href} className={`${row} rounded-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`} {...(way.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inner}</a>
    : <div className={row}>{inner}</div>
}

/** On a phone, where the details are a tap away: how long it has been and the day that comes up, else who they are. */
function InShort({ person }: { person: Person }) {
  const today = useToday()
  const heard = heardDays(person, today)
  const day = comingDates(person, today).find((d) => d.in <= SOON_DAYS)
  const words = [heard !== null && agoWords(heard), day && `${dateLabel(day)} ${inDaysWords(day.in)}`].filter(Boolean).join(' · ') || person.about?.split('\n')[0]
  return words && !isAway(person) ? <p className="user-text truncate px-1 pt-1 text-body text-muted @3xl:hidden" data-person-short>{words}</p> : null
}

/** Who this is: their top picture or a band in their own colour, their face over it, their name, and one tap to call or write. */
function Face({ person }: { person: Person }) {
  const ways = waysOf(person)
  const reach = (['phone', 'email'] as const).flatMap((kind) => ways.find((w) => w.kind === kind && wayHref(w)) ?? [])
  return (
    <section className="mb-6" data-hue={personHue(person.id)} aria-label={person.name}>
      {isPictureURL(person.cover)
        ? <img src={person.cover} alt="" draggable={false} className="aspect-[3/1] max-h-48 w-full rounded-card object-cover max-md:mt-2" data-person-cover />
        : <div className="h-14 rounded-card bg-hue-solid/30 max-md:mt-2 @lg:h-20" />}
      <div className="-mt-7 flex flex-wrap items-end gap-x-2 gap-y-3 px-1 @lg:-mt-9 @lg:flex-nowrap @lg:gap-x-4 @lg:ps-4 @lg:pe-0">
        <PersonFace person={person} size="hero" className="ring-4 ring-canvas md:ring-(--ot-surface)" />
        <p aria-hidden="true" className="user-text order-last w-full min-w-0 text-display text-strong @lg:order-none @lg:w-auto @lg:flex-1">{person.name}{person.nickname && <span className="ps-2 text-h2 font-normal text-muted">{person.nickname}</span>}</p>
        {reach.map((w, i) => (
          <LinkButton key={w.kind} href={wayHref(w)!} variant="secondary" size="sm" icon={w.kind === 'phone' ? 'phone' : 'mail'} className={i === 0 ? 'ms-auto' : ''}>
            <span className="sr-only @lg:not-sr-only">{w.kind === 'phone' ? t('Call') : t('Email')}</span>
          </LinkButton>
        ))}
      </div>
      <InShort person={person} />
    </section>
  )
}

/** A meeting with them: the row opens the event's details, as in a calendar. */
function Meeting({ ev, sub, zone }: { ev: CalendarEvent; sub?: CalendarSubscription; zone?: string }) {
  const details = useEventDetails(ev, sub, zone)
  const day = localDueOf({ date: ev.start.date, time: ev.start.time, tz: ev.start.tz }, zone).date
  return (
    <>
      <button {...details.trigger} data-person-meeting={ev.id}
        className="block w-full min-w-0 rounded-control py-1.5 text-start hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus @max-3xl:min-h-12 @max-3xl:px-4 @max-3xl:py-2">
        <span className="user-text block truncate text-body text-default">{ev.summary || t('Busy')}</span>
        <span className="block text-meta text-muted">{formatDateHeading(day)}, {eventTimeText(ev, zone)}</span>
      </button>
      {details.popover}
    </>
  )
}

function useNextMeetings(person: Person) {
  const persons = usePersons()
  const { events, subMap } = useVisibleCalendarEvents()
  const zone = useViewerZone()
  const now = `${useToday()}T${formatTime(useNowMinutes())}`
  const meetings = useMemo(() => (persons ? nextMeetings(persons, person, events, now, zone) : []), [persons, person, events, now, zone])
  return { meetings, subMap, zone }
}

const HEADING = 'text-meta font-semibold text-muted'

/** The circles they are in; the + takes them in and out, and makes a new one with them in it. */
function InCircles({ person, people, around }: { person: Person; people: readonly Person[]; around: Around }) {
  const [adding, setAdding] = useState(false)
  const circles = around.circles.filter((c) => !isSmart(c))
  const mine = circles.filter((c) => inCircle(person, c))
  return (
    <section data-person-circles>
      <div className="flex items-center justify-between">
        <h2 className={HEADING}>{t('Circles')}</h2>
        <Menu kind="menu" align="end" label={t('Choose circles')} trigger={<Icon name="plus" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon">
          {circles.map((c) => <MenuItem key={c.id} label={c.name} checked={inCircle(person, c)} onSelect={() => run(setInCircle(person, c, !inCircle(person, c)))} />)}
          {circles.length > 0 && <MenuSeparator />}
          <MenuItem icon="plus" label={t('New circle')} onSelect={() => setAdding(true)} />
        </Menu>
      </div>
      {mine.length > 0 && <ul className="flex flex-wrap gap-1.5 pt-1">{mine.map((c) => <li key={c.id} className="min-w-0"><Badge color={c.color}>{c.name}</Badge></li>)}</ul>}
      {adding && <CircleForm circle={null} around={around} people={people} first={person.id} onClose={() => setAdding(false)} />}
    </section>
  )
}

/** How long before the day a reminder comes; the task it makes is like any other (people-day-reminders D2). */
function RemindOf({ person, date, days }: { person: Person; date: PersonDate; days?: number }) {
  const on = days !== undefined
  const what = t('Reminder: {title}', { title: dateLabel(date) })
  return (
    <Menu kind="menu" align="end" label={on ? `${what}, ${beforeWords(days)}` : what} title={what} triggerProps={{ 'data-day-reminder': on ? String(days) : 'off' }}
      triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm shrink-0 font-normal ${on ? 'text-default' : 'ui-btn--icon text-faint'}`} trigger={<>{on && beforeWords(days)}<Icon name="alarm-clock" /></>}>
      {[...new Set([...DAYS_BEFORE, ...(on ? [days] : [])])].sort((a, b) => a - b).map((n) => <MenuItem key={n} radio checked={days === n} label={beforeWords(n)} onSelect={() => run(setDayReminder(person, date, n))} />)}
      <MenuItem radio checked={!on} label={t('No reminder')} onSelect={() => { if (on) run(setDayReminder(person, date, null)) }} />
    </Menu>
  )
}

/** The days that matter to them, the next one first. */
function Dates({ person, reminders }: { person: Person; reminders: ReturnType<typeof useDayReminders> }) {
  const dates = nextDates(person, useToday())
  if (!dates.length) return null
  return (
    <section data-person-dates>
      <h2 className={`pb-2 ${HEADING}`}>{t('Dates')}</h2>
      <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`}>
        {dates.map((d) => (
          <li key={`${d.label}:${d.date}`} className="py-1.5 @max-3xl:min-h-12 @max-3xl:px-4 @max-3xl:py-2">
            <div className="flex items-center gap-2">
              <span className="user-text min-w-0 flex-1 text-body text-default">{dateLabel(d)}</span>
              {!isAway(person) && isReadable(person) && reminders && <RemindOf person={person} date={{ kind: d.kind, label: d.label, date: d.date }} days={daysBefore(reminders, d)} />}
            </div>
            <span className="block text-meta text-muted">
              {dayWords(d.date)}
              {d.in <= SOON_DAYS && !isAway(person) && <span className="text-accent"> · {[inDaysWords(d.in), yearsWords(d)].filter(Boolean).join(', ')}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** What is known in one line: its label over it, as a way to reach them has. */
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <li className="min-w-0 py-1.5 @max-3xl:min-h-12 @max-3xl:px-4 @max-3xl:py-2">
    <span className="user-text block text-meta text-muted">{label}</span>
    <span className="user-text block whitespace-pre-line text-body text-default">{children}</span>
  </li>
)

/** Where they live, and what time it is there. */
function LivesIn({ person }: { person: Person }) {
  useNowMinutes()
  const time = timeIn(person.timezone)
  if (!person.lives_in && !time) return null
  return <Fact label={person.lives_in ? t('Lives in') : t('Time zone')}>{person.lives_in || zoneCity(person.timezone!)}{time && <span className="text-muted"> · {time}</span>}</Fact>
}

interface CircleProps { people: readonly Person[]; around: Around }

function Details({ person, people, around, reminders, onEdit }: CircleProps & { person: Person; reminders: ReturnType<typeof useDayReminders>; onEdit?: () => void }) {
  const ways = waysOf(person)
  const { meetings, subMap, zone } = useNextMeetings(person)
  const own = detailsOf(person)
  const lines = !!(ways.length || own.length || person.lives_in || person.timezone)
  const facts = lines || !!person.about
  const bare = !facts && !person.remember && !person.gifts && !person.dates?.length
  return (
    <div className="space-y-6">
      {!isAway(person) && <InTouch person={person} circles={around.circles} heading={HEADING} />}
      {person.remember && (
        <section>
          <h2 className={`pb-2 ${HEADING}`}>{t('To remember')}</h2>
          <p className={NOTE}>{person.remember}</p>
        </section>
      )}
      {meetings.length > 0 && (
        <section>
          <h2 className={`pb-2 ${HEADING}`}>{t('Next meetings')}</h2>
          <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`}>{meetings.map((ev) => <li key={ev.id}><Meeting ev={ev} sub={subMap.get(ev.subscriptionId)} zone={zone} /></li>)}</ul>
        </section>
      )}
      <Dates person={person} reminders={reminders} />
      {person.gifts && (
        <section>
          <h2 className={`pb-2 ${HEADING}`}>{t('Gift ideas')}</h2>
          <p className={NOTE}>{person.gifts}</p>
        </section>
      )}
      {facts && (
        <section>
          <h2 className={`pb-2 ${HEADING}`}>{t('About')}</h2>
          {person.about && <p className={`${NOTE} mb-2 @max-3xl:mb-3`}>{person.about}</p>}
          {lines && (
            <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`} data-person-facts>
              {ways.map((w, i) => <li key={i}><Way way={w} /></li>)}
              <LivesIn person={person} />
              {own.map((d, i) => <Fact key={i} label={d.label}>{d.value}</Fact>)}
            </ul>
          )}
        </section>
      )}
      <InCircles person={person} people={people} around={around} />
      <PersonTies person={person} people={people} />
      {bare && onEdit && <Button variant="ghost" size="sm" icon="plus" onClick={onEdit}>{t('Add details')}</Button>}
    </div>
  )
}

export function PersonPage({ person, open = NOTHING, tasks, ...touch }: CircleProps & { person: Person; open?: OpenWith; tasks: readonly Task[] }) {
  const [side, setSide] = useState<'open' | 'history' | 'details'>(openCount(open) ? 'open' : 'details')
  const [adding, setAdding] = useState<PersonRole | null>(null)
  const [loan, setLoan] = useState<LoanRole | 'either' | null>(null)
  const [editing, setEditing] = useState(false)
  const [merging, setMerging] = useState(false)
  const split = useMediaQuery(SPLIT_QUERY)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)

  const short = useMemo(() => shortLoanTitle(person.name), [person.name])
  // Lent and Borrowed stand there while something is (people-loans D2).
  const isLoan = (role: PersonRole): role is LoanRole => role === 'lent' || role === 'borrowed'
  const groups = PERSON_ROLES.filter((role) => !isLoan(role) || open[role].length).map((role): TaskGroup => ({
    key: role, heading: ROLE_LABEL[role](), tasks: open[role],
    actions: <IconButton icon="plus" size="sm" label={t('Add to {group}', { group: ROLE_LABEL[role]() })} onClick={() => (isLoan(role) ? setLoan(role) : setAdding(role))} />,
    after: adding === role && <AddLine label={t('Add to {group}', { group: ROLE_LABEL[role]() })} onAdd={(title) => act(addTaskWith(person, role, title))} onClose={() => setAdding(null)} />,
  }))

  const shared = useMemberships()
  const memberships = useMemo(() => new Map(shared.map((m) => [m.projectId, m])), [shared])
  // What this device cannot read cannot be changed here either.
  const readable = isReadable(person)

  // A task's own menu moves it to another group, or takes it off the person (D3).
  const menu = useMemo<ListReorder>(() => ({
    move: () => {},
    edges: async () => null,
    contextActions: (task) => {
      const now = PERSON_ROLES.find((role) => open[role].some((x) => x.id === task.id))
      // Taking a task out of Waiting on writes on the task itself, as putting it there does.
      if (!now || (now === 'waiting' && !canWait(task, memberships))) return []
      return [
        ...PERSON_ROLES.filter((role) => role !== now && (role !== 'waiting' || canWait(task, memberships))).map((role): ActionItem => ({
          kind: 'action', id: `person-${role}`, icon: 'arrow-right', label: t('Move to {name}', { name: ROLE_LABEL[role]() }), onSelect: () => run(setPersonRole(task.id, person, role)),
        })),
        { kind: 'action', id: 'person-off', icon: 'x', label: t('Remove from {name}', { name: person.name }), onSelect: () => run(setPersonRole(task.id, person, null)) },
      ]
    },
  }), [open, person, memberships])

  // With who has died, nothing open is left to ask for: what is kept about them is the page (people-archive D3).
  const kept = !!person.died_on && !openCount(open)
  const reminders = useDayReminders(person.id)
  // The tasks of their days are beside the dates already.
  const dayTasks = useMemo(() => new Set([...(reminders?.values() ?? [])].map((r) => r.taskId)), [reminders])
  // Beside the page where the side panel docks (person-edit-panel D3); below that the full-screen sheet it was.
  const edit = () => (split ? openPersonEdit(person, touch.people) : setEditing(true))
  const details = <Details person={person} {...touch} reminders={reminders} onEdit={readable ? edit : undefined} />

  return (
    <PageBody width="wide" className="@container" data-person-page={person.id}>
      {/* The name is in the page, under the face; the bar takes it on a phone once it has scrolled away. */}
      <PageHeader title={desktop ? <span className="sr-only">{person.name}</span> : person.name} titleInBody barActions help="people"
        back={{ label: t('People'), onClick: () => navigate({ view: 'people' }) }}
        actions={readable && <Button size="sm" variant="secondary" onClick={edit} data-person-edit>{t('Edit')}</Button>}
        overflow={<>
          <MenuItem icon="arrow-left-right" label={t('Lent or borrowed…')} onSelect={() => setLoan('either')} />
          <MenuSeparator />
          <MenuItem icon={person.pinned ? 'pin-off' : 'pin'} label={person.pinned ? t('Unpin') : t('Pin')} onSelect={() => run(pinPerson(person, !person.pinned))} />
          <MenuItem icon={person.private ? 'eye' : 'eye-off'} label={person.private ? t('Show to AI apps') : t('Hide from AI apps')} onSelect={() => run(hidePersonFromAi(person, !person.private))} />
          {readable && touch.people.length > 1 && <MenuItem icon="merge" label={t('Merge with…')} onSelect={() => setMerging(true)} />}
          {readable && <MenuItem icon="download" label={t('Export contact')} onSelect={() => void saveContacts([person])} />}
          <MenuItem icon={person.archived ? 'rotate-ccw' : 'archive'} label={person.archived ? t('Unarchive') : t('Archive')} onSelect={() => run(archivePerson(person, !person.archived))} />
          <MenuItem icon="trash-2" danger label={t('Delete')} onSelect={() => { navigate({ view: 'people' }); run(deletePerson(person)) }} />
        </>} />
      <Face person={person} />
      <Away person={person} />
      {kept ? <div className="max-w-xl space-y-6 @lg:px-4">{details}<PersonHistory person={person} /><LinkedRefs kind="person" id={person.id} hide={dayTasks} /></div> : <>
      <SegmentedControl label={t('Show')} value={side} onChange={setSide} className="mb-3 w-full @3xl:hidden" options={[{ id: 'open', label: t('Open'), count: openCount(open) || undefined, name: openTasksWords(openCount(open)) }, { id: 'history', label: t('History') }, { id: 'details', label: t('Details') }]} />
      <div className="flex gap-6">
        <div className={`min-w-0 flex-1 @3xl:block ${side === 'details' ? 'hidden' : ''}`}>
          <div className={`@3xl:block ${side === 'open' ? '' : 'hidden'}`}><ListReorderContext.Provider value={menu}><WaitingOnThem value={short}><ExceptThem id={person.id}>
            <TaskGroups label={t('Open with {name}', { name: person.name })} groups={groups} tasks={tasks} countLabel={openTasksWords} />
          </ExceptThem></WaitingOnThem></ListReorderContext.Provider></div>
          <div className={`@3xl:block ${side === 'history' ? '' : 'hidden'}`}><PersonHistory person={person} part /></div>
          <div className={`@3xl:block ${side === 'open' ? '' : 'hidden'}`}><LinkedRefs kind="person" id={person.id} hide={dayTasks} /></div>
        </div>
        <aside aria-label={t('Details')} className={`w-full @3xl:block @3xl:w-72 @3xl:shrink-0 @3xl:border-s @3xl:border-soft @3xl:ps-6 ${side === 'details' ? '' : 'hidden'}`}>
          {details}
        </aside>
      </div>
      </>}
      {merging && <MergeWith person={person} people={touch.people} open={touch.around.open} onClose={() => setMerging(false)} onDone={(keep) => { setMerging(false); navigate({ view: 'people', id: keep.id }, { replace: true }) }} />}
      {loan && <LoanForm person={person} way={loan} onClose={() => setLoan(null)} />}
      {editing && <PersonForm person={person} people={touch.people} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}
