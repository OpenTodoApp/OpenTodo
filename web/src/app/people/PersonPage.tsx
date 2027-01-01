// A person's page (OpenSpec changes people, design D3 and D6, layout B, and person-page): what is
// done most often under their name, what is open with them in the centre, who they are in a Details
// panel beside it. Where there is no room for both, Open, History and Details switch.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { inDaysWords } from '../../lib/ago'
import { formatTime } from '../../lib/calendar'
import { setInCircle } from '../../lib/circleActions'
import { DAYS_BEFORE, daysBefore, setDayReminder, useDayReminders } from '../../lib/dayReminders'
import { composing } from '../../lib/composeKey'
import { formatDateHeading, localDueOf, zoneCity } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useVisibleCalendarEvents } from '../../lib/liveData'
import { safeHref } from '../../lib/markdown'
import { addTaskWith, archivePerson, canWait, deletePerson, hidePersonFromAi, pinPerson, setPersonRole } from '../../lib/personActions'
import { useMemberships, useProjects } from '../../lib/localData'
import { useOpenTasks } from '../../lib/liveTasks'
import { planSearchTasks } from '../calendar/planSource'
import { timeIn } from '../../lib/peoplePlaces'
import { detailsOf, nothingOpen, openCount, PERSON_ROLES, shortLoanTitle, waysOf, type OpenWith, type PersonRole } from '../../lib/persons'
import { readable as isReadable } from '../../lib/peopleMerge'
import { nextMeetings } from '../../lib/personMeetings'
import { isSmart, type Around } from '../../lib/smartCircles'
import { comingDates, datesOf, inCircle, isAway, nextDates, SOON_DAYS } from '../../lib/touch'
import { saveContacts } from '../../lib/vcardWrite'
import type { CalendarEvent, CalendarSubscription, Circle, Person, PersonDate, PersonWay, Task } from '../../lib/types'
import { Badge, Button, DESKTOP_HEADER_QUERY, Icon, IconButton, Input, LinkButton, Menu, MenuItem, MenuSeparator, PageBody, PageHeader, SegmentedControl, type ActionItem, useMediaQuery } from '../../ui'
import { act } from '../actionError'
import { LinkedRefs } from '../Markdown'
import { ListReorderContext, type ListReorder } from '../bulk/BulkActions'
import { TaskGroups, type TaskGroup } from '../method/TaskGroups'
import { eventTimeText, useEventDetails } from '../CalendarEvents'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { SPLIT_QUERY } from '../panel'
import { navigate } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { CircleForm } from './CircleForm'
import { Away, Heard, Under } from './InTouch'
import { LoanForm } from './LoanForm'
import { MergeWith } from './MergePeople'
import { isPictureURL } from '../../lib/personPictureUrl'
import { PersonFace, personHue } from './PersonFace'
import { setPersonAdd, usePersonAdd } from './personFormStore'
import { openPersonEdit, PersonForm, type PersonLine, type PersonPart } from './PersonForm'
import { PersonHistory } from './PersonHistory'
import { PersonTies } from './PersonTies'
import { WaitingOnThem } from '../../lib/waitingOnThem'
import { DayDialog, run } from './touchDialogs'
import { usePersons } from './usePeopleModel'
import { ExceptThem } from './TaskPeople'
import { beforeWords, dateLabel, dayWords, openTasksWords, ROLE_LABEL, WAY_LABEL, yearsWords } from './words'

const NOTHING = nothingOpen()

/**
 * The line a task is added on: Enter adds it and keeps the line for the next one. Typing
 * also offers open tasks that match, to link one that already exists (GitHub issue #4236).
 */
function AddLine({ label, onAdd, onLink, skip, onClose }: { label: string; onAdd: (title: string) => void; onLink: (task: Task) => void; skip: ReadonlySet<string>; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const add = () => { if (title.trim()) { onAdd(title.trim()); setTitle('') } }
  const open = useOpenTasks()
  const projects = useProjects()
  const matches = useMemo(() => (title.trim().length < 2 ? [] : planSearchTasks(title, { projects, tasks: open }).filter((tk) => !skip.has(tk.id)).slice(0, 5)), [title, projects, open, skip])
  return (
    <div className="my-1 @3xl:mx-2" onBlur={(e) => { if (e.currentTarget.contains(e.relatedTarget as Node | null)) return; add(); onClose() }}>
      <Input autoFocus value={title} aria-label={label} placeholder={t('Task name')} onChange={(e) => setTitle(e.target.value)} className="w-full" data-person-add-line
        onKeyDown={(e) => {
          if (composing(e)) return
          if (e.key === 'Enter') { e.preventDefault(); add() }
          if (e.key === 'Escape') { e.stopPropagation(); setTitle(''); onClose() }
        }} />
      {matches.length > 0 && (
        <ul className="mt-0.5 space-y-0.5" aria-label={t('Link a task that exists')} data-person-add-matches>
          {matches.map((tk) => (
            <li key={tk.id}>
              <button type="button" onClick={() => { setTitle(''); onLink(tk) }} data-person-link-task={tk.id}
                className="flex min-h-8 w-full items-center gap-1.5 rounded-control px-1 text-start text-body text-default hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus pointer-coarse:min-h-11">
                <Icon name="link" size="xs" className="shrink-0 text-faint" />
                <span className="min-w-0 flex-1 truncate">{t('Link “{title}”', { title: tk.title })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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

/** Who this is and what is done most often: their face, their name, how long it has been, and one tap to say it, call, write or add. */
function Top({ person, circles, children }: { person: Person; circles: readonly Circle[]; /** The Add of a wide page. */ children?: ReactNode }) {
  const ways = waysOf(person)
  const reach = (['phone', 'email'] as const).flatMap((kind) => ways.find((w) => w.kind === kind && wayHref(w)) ?? [])
  const cover = isPictureURL(person.cover)
  const away = isAway(person)
  const today = useToday()
  return (
    <section className="mb-5" data-hue={personHue(person.id)} aria-label={person.name}>
      {/* Their colour across the top only where there is room for it; a picture they were given is always there (person-page D1). */}
      {cover
        ? <img src={person.cover} alt="" draggable={false} className="aspect-[3/1] max-h-48 w-full rounded-card object-cover max-md:mt-2" data-person-cover />
        : <div className="h-20 rounded-card bg-hue-solid/30 @max-lg:hidden" data-person-band />}
      <div className="@3xl:flex @3xl:items-start @3xl:gap-4">
      <div className={`flex min-w-0 flex-1 gap-4 px-1 @lg:-mt-9 @lg:flex-row @lg:items-start @lg:ps-4 @lg:pe-0 ${cover ? '-mt-7 flex-col gap-y-2' : 'items-center @max-lg:pt-2'}`}>
        <PersonFace person={person} size="hero" className={`@lg:ring-4 @lg:ring-canvas md:@lg:ring-(--ot-surface) ${cover ? 'ring-4 ring-canvas md:ring-(--ot-surface)' : ''}`} />
        <div className="min-w-0 flex-1 @lg:pt-11">
          <p aria-hidden="true" className="user-text text-display text-strong">{person.name}{person.nickname && <span className="ps-2 text-h2 font-normal text-muted">{person.nickname}</span>}</p>
          <Under person={person} circles={circles} />
          {person.about && !away && !person.heard_on && !comingDates(person, today).some((d) => d.in <= SOON_DAYS) && <p className="user-text truncate text-body text-muted @3xl:hidden" data-person-short>{person.about.split('\n')[0]}</p>}
        </div>
      </div>
      {(!away || reach.length > 0 || children) && (
        <div className="mt-4 flex shrink-0 gap-2 @lg:ps-4 @3xl:mt-3" data-person-actions>
          <Heard person={person} />
          {reach.map((w) => (
            <LinkButton key={w.kind} href={wayHref(w)!} variant="secondary" size="sm" icon={w.kind === 'phone' ? 'phone' : 'mail'}>
              <span className={away ? '' : 'sr-only @lg:not-sr-only'}>{w.kind === 'phone' ? t('Call') : t('Email')}</span>
            </LinkButton>
          ))}
          {children}
        </div>
      )}
      </div>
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

/** The circles to take them in and out of, and a new one with them in it. */
function ChooseCircles({ person, circles, onNew, ...menu }: { person: Person; circles: readonly Circle[]; onNew: () => void } & Pick<Parameters<typeof Menu>[0], 'trigger' | 'triggerClassName' | 'headless' | 'anchor' | 'open' | 'onOpenChange'>) {
  return (
    <Menu kind="menu" align="end" label={t('Choose circles')} triggerProps={{ 'data-person-choose-circles': true }} {...menu}>
      {circles.map((c) => <MenuItem key={c.id} label={c.name} checked={inCircle(person, c)} onSelect={() => run(setInCircle(person, c, !inCircle(person, c)))} />)}
      {circles.length > 0 && <MenuSeparator />}
      <MenuItem icon="plus" label={t('New circle')} onSelect={onNew} />
    </Menu>
  )
}

/** A heading of the details with the pencil that corrects what is under it, in its place (person-page D3). */
function Section({ title, pencil, children, ...data }: { title: string; pencil?: ReactNode; children: ReactNode } & Record<`data-${string}`, boolean>) {
  return (
    <section {...data}>
      <div className="flex min-h-8 items-center justify-between gap-2 pointer-coarse:min-h-11"><h2 className={HEADING}>{title}</h2>{pencil}</div>
      {children}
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
function Dates({ person, reminders, pencil }: { pencil?: ReactNode; person: Person; reminders: ReturnType<typeof useDayReminders> }) {
  const dates = nextDates(person, useToday())
  if (!dates.length) return null
  return (
    <Section title={t('Dates')} pencil={pencil} data-person-dates>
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
    </Section>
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

/** What can still be added to what is known: a section, a line of one, a circle or a tie. */
type Extra = { id: string; label: string } & ({ part: PersonPart; line?: PersonLine } | { opens: 'circles' | 'tie' })

function Details({ person, people, around, reminders, may }: CircleProps & { person: Person; reminders: ReturnType<typeof useDayReminders>; /** What is kept can be read, so it can be changed. */ may: boolean }) {
  const ways = waysOf(person)
  const { meetings, subMap, zone } = useNextMeetings(person)
  const own = detailsOf(person)
  const lines = !!(ways.length || own.length || person.lives_in || person.timezone)
  const [editing, setEditing] = useState<{ part: PersonPart; line?: PersonLine } | null>(null)
  const [newCircle, setNewCircle] = useState(false)
  const [newTie, setNewTie] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const here = useRef<HTMLDivElement>(null)
  const extra = useRef<HTMLElement>(null)
  const circles = around.circles.filter((c) => !isSmart(c))
  const mine = circles.filter((c) => inCircle(person, c))

  const close = () => {
    const part = editing?.part
    setEditing(null)
    // The keyboard goes on from the section that was corrected, or from what can be added where there is none.
    requestAnimationFrame(() => (here.current?.querySelector<HTMLElement>(`[data-person-correct="${part}"]`) ?? here.current?.querySelector<HTMLElement>('[data-person-extra] button'))?.focus())
  }
  const form = (part: PersonPart) => editing?.part === part && <PersonForm person={person} people={people} part={part} line={editing.line} onClose={close} />
  // One section at a time: what is typed in one is not lost to another.
  const pencil = (part: PersonPart, title: string) => may && !editing && <IconButton icon="pencil" size="sm" label={t('Change {name}', { name: title })} className="text-faint" onClick={() => setEditing({ part })} data-person-correct={part} />

  const has = (kind: PersonWay['kind']) => ways.some((w) => w.kind === kind)
  const missing: Extra[] = [
    ...(has('phone') ? [] : [{ id: 'phone', label: t('Phone'), part: 'about', line: 'phone' } as const]),
    ...(person.died_on || datesOf(person).some((d) => d.kind === 'birthday') ? [] : [{ id: 'birthday', label: t('Birthday'), part: 'dates', line: 'birthday' } as const]),
    ...(person.remember ? [] : [{ id: 'remember', label: t('To remember'), part: 'remember' } as const]),
    ...(has('email') ? [] : [{ id: 'email', label: t('Email'), part: 'about', line: 'email' } as const]),
    ...(person.gifts || person.died_on ? [] : [{ id: 'gifts', label: t('Gift ideas'), part: 'gifts' } as const]),
    ...(has('address') ? [] : [{ id: 'address', label: t('Address'), part: 'about', line: 'address' } as const]),
    ...(mine.length ? [] : [{ id: 'circle', label: t('Circle'), opens: 'circles' } as const]),
  ]
  const more: Extra[] = [
    ...missing.slice(3),
    { id: 'date', label: t('Another date'), part: 'dates', line: 'other' },
    { id: 'link', label: t('Link'), part: 'about', line: 'link' },
    { id: 'detail', label: t('Detail'), part: 'about', line: 'detail' },
    ...(people.length > 1 ? [{ id: 'tie', label: t('New tie'), opens: 'tie' } as const] : []),
  ]
  const add = (x: Extra) => ('part' in x ? setTimeout(() => setEditing({ part: x.part, line: x.line })) : x.opens === 'tie' ? setNewTie(true) : setChoosing(true))

  return (
    <div ref={here} className="space-y-4">
      {(person.remember || editing?.part === 'remember') && <Section title={t('To remember')} pencil={pencil('remember', t('To remember'))}>{form('remember') || <p className={NOTE}>{person.remember}</p>}</Section>}
      {meetings.length > 0 && (
        <Section title={t('Next meetings')}>
          <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`}>{meetings.map((ev) => <li key={ev.id}><Meeting ev={ev} sub={subMap.get(ev.subscriptionId)} zone={zone} /></li>)}</ul>
        </Section>
      )}
      {editing?.part === 'dates' ? <Section title={t('Dates')}>{form('dates')}</Section> : <Dates person={person} reminders={reminders} pencil={pencil('dates', t('Dates'))} />}
      {(person.gifts || editing?.part === 'gifts') && <Section title={t('Gift ideas')} pencil={pencil('gifts', t('Gift ideas'))}>{form('gifts') || <p className={NOTE}>{person.gifts}</p>}</Section>}
      {(lines || person.about || editing?.part === 'about') && (
        <Section title={t('About')} pencil={pencil('about', t('About'))}>
          {form('about') || <>
            {person.about && <p className={`${NOTE} mb-2 @max-3xl:mb-3`}>{person.about}</p>}
            {lines && (
              <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`} data-person-facts>
                {ways.map((w, i) => <li key={i}><Way way={w} /></li>)}
                <LivesIn person={person} />
                {own.map((d, i) => <Fact key={i} label={d.label}>{d.value}</Fact>)}
              </ul>
            )}
          </>}
        </Section>
      )}
      {mine.length > 0 && (
        <Section title={t('Circles')} data-person-circles
          pencil={<ChooseCircles person={person} circles={circles} onNew={() => setNewCircle(true)} trigger={<Icon name="pencil" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon text-faint" />}>
          <ul className="flex flex-wrap gap-1.5 pt-1">{mine.map((c) => <li key={c.id} className="min-w-0"><Badge color={c.color}>{c.name}</Badge></li>)}</ul>
        </Section>
      )}
      <PersonTies person={person} people={people} adding={newTie} onAdded={() => setNewTie(false)} />
      {may && !editing && (
        <section ref={extra} data-person-extra>
          <h2 className={`flex min-h-8 items-center ${HEADING}`}>{t('Add')}</h2>
          <div className="flex flex-wrap gap-2 pt-1">
            {missing.slice(0, 3).map((x) => <Button key={x.id} size="sm" icon="plus" onClick={() => add(x)} data-person-extra-one={x.id}>{x.label}</Button>)}
            <Menu kind="menu" align="end" label={t('More')} namedByContent triggerClassName="ui-btn ui-btn--secondary ui-btn--sm" triggerProps={{ 'data-person-extra-more': true }} trigger={<>{t('More')}<Icon name="chevron-down" size="xs" /></>}>
              {more.map((x) => <MenuItem key={x.id} label={x.label} onSelect={() => add(x)} />)}
            </Menu>
          </div>
        </section>
      )}
      <ChooseCircles headless trigger={null} open={choosing} onOpenChange={setChoosing} anchor={extra} person={person} circles={circles} onNew={() => setNewCircle(true)} />
      {newCircle && <CircleForm circle={null} around={around} people={people} first={[person.id]} onClose={() => setNewCircle(false)} />}
    </div>
  )
}

export function PersonPage({ person, open = NOTHING, tasks, ...touch }: CircleProps & { person: Person; open?: OpenWith; tasks: readonly Task[] }) {
  const [side, setSide] = useState<'open' | 'history' | 'details'>(openCount(open) ? 'open' : 'details')
  const [adding, setAdding] = useState<PersonRole | null>(null)
  const [loan, setLoan] = useState(false)
  const [editing, setEditing] = useState(false)
  const [merging, setMerging] = useState(false)
  const [day, setDay] = useState(false)
  const split = useMediaQuery(SPLIT_QUERY)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)

  const short = useMemo(() => shortLoanTitle(person.name), [person.name])
  // The tasks already on the page: the add line does not offer them again.
  const linkedIds = useMemo(() => new Set(PERSON_ROLES.flatMap((role) => open[role].map((x) => x.id))), [open])
  // A group stands there while something is in it, or is being added to it (person-page D2).
  const groups = PERSON_ROLES.filter((role) => open[role].length || adding === role).map((role): TaskGroup => ({
    key: role, heading: ROLE_LABEL[role](), tasks: open[role],
    after: adding === role && <AddLine label={t('Add to {group}', { group: ROLE_LABEL[role]() })} onAdd={(title) => act(addTaskWith(person, role, title))} onLink={(task) => run(setPersonRole(task.id, person, role))} skip={linkedIds} onClose={() => setAdding(null)} />,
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
  // The one Add of the page: a menu on its button, or a sheet from a phone's round one (person-page D2).
  const corner = useRef<HTMLSpanElement>(null)
  const asked = usePersonAdd()
  useEffect(() => () => setPersonAdd(false), [])
  // Once the menu has closed and given the focus back, so the line keeps it.
  const addTo = (role: PersonRole) => setTimeout(() => { setSide('open'); setAdding(role) })
  const addItems = <>
    {!person.died_on && (['talk', 'waiting', 'about'] as const).map((role) => <MenuItem key={role} label={ROLE_LABEL[role]()} onSelect={() => addTo(role)} data-person-add={role} />)}
    <MenuItem label={t('Lent or borrowed…')} onSelect={() => setLoan(true)} data-person-add="loan" />
    {readable && <><MenuSeparator /><MenuItem label={t('A day in touch…')} onSelect={() => setDay(true)} data-person-add="day" /></>}
  </>
  const reminders = useDayReminders(person.id)
  // The tasks of their days are beside the dates already.
  const dayTasks = useMemo(() => new Set([...(reminders?.values() ?? [])].map((r) => r.taskId)), [reminders])
  // Beside the page where the side panel docks (person-edit-panel D3); below that the full-screen sheet it was.
  const edit = () => (split ? openPersonEdit(person, touch.people) : setEditing(true))
  const details = <Details person={person} {...touch} reminders={reminders} may={readable} />

  return (
    <PageBody width="wide" className="@container" data-person-page={person.id}>
      {/* The name is in the page, under the face; the bar takes it on a phone once it has scrolled away. */}
      <PageHeader title={desktop ? <span className="sr-only">{person.name}</span> : person.name} titleInBody barActions help="people"
        back={{ label: t('People'), onClick: () => navigate({ view: 'people' }) }}
        overflow={<>
          {readable && <MenuItem icon="pencil" label={t('Edit')} onSelect={edit} data-person-edit />}
          <MenuItem icon={person.pinned ? 'pin-off' : 'pin'} label={person.pinned ? t('Unpin') : t('Pin')} onSelect={() => run(pinPerson(person, !person.pinned))} />
          <MenuItem icon={person.private ? 'eye' : 'eye-off'} label={person.private ? t('Show to AI apps') : t('Hide from AI apps')} onSelect={() => run(hidePersonFromAi(person, !person.private))} />
          {readable && touch.people.length > 1 && <MenuItem icon="merge" label={t('Merge with…')} onSelect={() => setMerging(true)} />}
          {readable && <MenuItem icon="download" label={t('Export contact')} onSelect={() => void saveContacts([person])} />}
          <MenuItem icon={person.archived ? 'rotate-ccw' : 'archive'} label={person.archived ? t('Unarchive') : t('Archive')} onSelect={() => run(archivePerson(person, !person.archived))} />
          <MenuItem icon="trash-2" danger label={t('Delete')} onSelect={() => { navigate({ view: 'people' }); run(deletePerson(person)) }} />
        </>} />
      <Top person={person} circles={touch.around.circles}>
        {desktop && <Menu kind="menu" align="end" label={t('Add')} namedByContent trigger={<><Icon name="plus" />{t('Add')}</>} triggerClassName="ui-btn ui-btn--secondary ui-btn--sm" triggerProps={{ 'data-person-add-menu': true }}>{addItems}</Menu>}
      </Top>
      {!desktop && <>
        {/* Where the round button stands, which goes with the bar while the menu is open; outside the page, a container that fixed things would follow. */}
        {createPortal(<span ref={corner} aria-hidden="true" className="fixed inset-e-3 bottom-20" />, document.body)}
        <Menu kind="menu" headless trigger={null} label={t('Add')} open={asked} onOpenChange={setPersonAdd} anchor={corner}>{addItems}</Menu>
      </>}
      <Away person={person} />
      {kept ? <div className="max-w-xl space-y-6 @lg:px-4">{details}<PersonHistory person={person} /><LinkedRefs kind="person" id={person.id} hide={dayTasks} /></div> : <>
      <SegmentedControl label={t('Show')} value={side} onChange={setSide} className="mb-3 w-full @3xl:hidden" options={[{ id: 'open', label: t('Open|state'), count: openCount(open) || undefined, name: openTasksWords(openCount(open)) }, { id: 'history', label: t('History') }, { id: 'details', label: t('Details') }]} />
      <div className="flex gap-6">
        <div className={`min-w-0 flex-1 @3xl:block ${side === 'details' ? 'hidden' : ''}`}>
          <div className={`@3xl:block ${side === 'open' ? '' : 'hidden'}`}><ListReorderContext.Provider value={menu}><WaitingOnThem value={short}><ExceptThem id={person.id}>
            {groups.length === 0 && <p className="py-4 text-body text-muted @3xl:ps-9" data-person-nothing-open>{t('Nothing open')}</p>}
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
      {loan && <LoanForm person={person} onClose={() => setLoan(false)} />}
      {day && <DayDialog person={person} onClose={() => setDay(false)} />}
      {editing && <PersonForm person={person} people={touch.people} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}
