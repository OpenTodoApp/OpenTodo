// A person's page (OpenSpec change people, design D3 and D6, layout B): what is open
// with them in the centre, who they are in a Details panel beside it. Where there is
// no room for both, Open and Details switch.
import { useMemo, useState } from 'react'
import { formatTime } from '../../lib/calendar'
import { composing } from '../../lib/composeKey'
import { formatDateHeading, localDueOf } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { useVisibleCalendarEvents } from '../../lib/liveData'
import { safeHref } from '../../lib/markdown'
import { addTaskWith, canWait, deletePerson, hidePersonFromAi, pinPerson, setPersonRole } from '../../lib/personActions'
import { useMemberships } from '../../lib/localData'
import { openCount, PERSON_ROLES, waysOf, type OpenWith, type PersonRole } from '../../lib/persons'
import { momentsWith } from '../../lib/moments'
import { nextMeetings } from '../../lib/personMeetings'
import type { CalendarEvent, CalendarSubscription, Person, PersonWay, Task } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, IconButton, Input, LinkButton, MenuItem, PageBody, PageHeader, SegmentedControl, type ActionItem, useMediaQuery } from '../../ui'
import { act } from '../actionError'
import { ListReorderContext, type ListReorder } from '../bulk/BulkActions'
import { showUndoToast } from '../bulk/toastStore'
import { TaskGroups, type TaskGroup } from '../method/TaskGroups'
import { eventTimeText, useEventDetails } from '../CalendarEvents'
import { useNowMinutes } from '../calendar/useNowMinutes'
import { navigate } from '../router'
import { useToday, useViewerZone } from '../useViews'
import { Thread, useMoments } from './Diary'
import { MomentForm } from './MomentForm'
import { PersonFace, personHue } from './PersonFace'
import { PersonForm } from './PersonForm'
import { WaitingOnThem } from '../../lib/waitingOnThem'
import { usePersons } from './usePeopleModel'
import { openTasksWords, ROLE_LABEL } from './words'

const NOTHING: OpenWith = { waiting: [], talk: [], about: [] }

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

const KIND_LABEL: Record<PersonWay['kind'], () => string> = { phone: () => t('Phone'), email: () => t('Email'), address: () => t('Address'), link: () => t('Link') }

/** On a phone the details are cards of rows, as a task's facts are; beside the tasks they are plain. */
const CARD = '@max-3xl:overflow-hidden @max-3xl:rounded-phone-card @max-3xl:bg-surface @max-3xl:shadow-1 @max-3xl:dark:bg-raised'
const NOTE = `user-text whitespace-pre-line text-body text-default ${CARD} @max-3xl:px-4 @max-3xl:py-3`

/** One way to reach them: the whole row calls, writes or opens. */
function Way({ way }: { way: PersonWay }) {
  const href = wayHref(way)
  const inner = <>
    <span className="block text-meta text-muted first-letter:uppercase">{way.label || (KIND_LABEL[way.kind] ?? KIND_LABEL.link)()}</span>
    <span className={`user-text block whitespace-pre-line text-body ${href ? 'text-accent group-hover:underline' : 'text-default'}`}>{way.value}</span>
  </>
  const row = 'group block min-w-0 py-1.5 @max-3xl:min-h-12 @max-3xl:px-4 @max-3xl:py-2'
  return href
    ? <a href={href} className={`${row} rounded-control focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`} {...(way.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inner}</a>
    : <div className={row}>{inner}</div>
}

/** Who this is: a band in the person's own colour, their face over it, their name, and one tap to call or write. */
function Face({ person }: { person: Person }) {
  const ways = waysOf(person)
  const reach = (['phone', 'email'] as const).flatMap((kind) => ways.find((w) => w.kind === kind && wayHref(w)) ?? [])
  return (
    <section className="mb-6" data-hue={personHue(person.id)} aria-label={person.name}>
      <div className="h-20 rounded-card bg-hue-solid/30" />
      <div className="-mt-9 flex flex-wrap items-end gap-x-2 gap-y-3 px-1 @lg:flex-nowrap @lg:gap-x-4 @lg:px-4">
        <PersonFace person={person} size="hero" className="ring-4 ring-canvas md:ring-(--ot-surface)" />
        <p aria-hidden="true" className="user-text order-last w-full min-w-0 text-display text-strong @lg:order-none @lg:w-auto @lg:flex-1">{person.name}{person.nickname && <span className="ps-2 text-h2 font-normal text-muted">{person.nickname}</span>}</p>
        {reach.map((w, i) => (
          <LinkButton key={w.kind} href={wayHref(w)!} variant="secondary" size="sm" icon={w.kind === 'phone' ? 'phone' : 'mail'} className={i === 0 ? 'ms-auto' : ''}>
            <span className="sr-only @lg:not-sr-only">{w.kind === 'phone' ? t('Call') : t('Email')}</span>
          </LinkButton>
        ))}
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

function Details({ person, onEdit }: { person: Person; onEdit?: () => void }) {
  const ways = waysOf(person)
  const { meetings, subMap, zone } = useNextMeetings(person)
  const facts = !!(person.about || ways.length)
  if (!facts && !person.remember && !meetings.length) return onEdit && <Button variant="ghost" size="sm" icon="plus" onClick={onEdit}>{t('Add details')}</Button>
  return (
    <div className="space-y-6">
      {meetings.length > 0 && (
        <section>
          <h2 className="pb-2 text-meta font-semibold text-muted">{t('Next meetings')}</h2>
          <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`}>{meetings.map((ev) => <li key={ev.id}><Meeting ev={ev} sub={subMap.get(ev.subscriptionId)} zone={zone} /></li>)}</ul>
        </section>
      )}
      {facts && (
        <section>
          <h2 className="pb-2 text-meta font-semibold text-muted">{t('About')}</h2>
          {ways.length > 0 && <ul className={`${CARD} @max-3xl:divide-y @max-3xl:divide-soft`}>{ways.map((w, i) => <li key={i}><Way way={w} /></li>)}</ul>}
          {person.about && <p className={`${NOTE} mt-3`}>{person.about}</p>}
        </section>
      )}
      {person.remember && (
        <section>
          <h2 className="pb-2 text-meta font-semibold text-muted">{t('To remember')}</h2>
          <p className={NOTE}>{person.remember}</p>
        </section>
      )}
    </div>
  )
}

type Side = 'open' | 'story' | 'details'

/** The moments with them (people-diary D4): the diary with one person in it. */
function Story({ person, people, onAdd }: { person: Person; people: readonly Person[]; onAdd: () => void }) {
  const moments = useMoments()
  if (!moments) return null
  const mine = momentsWith(moments, person.id)
  return (
    <div data-person-story>
      {mine.length > 0
        ? <div className="mb-6 @3xl:hidden"><Button variant="secondary" size="sm" icon="plus" onClick={onAdd}>{t('Keep a moment')}</Button></div>
        : <EmptyState title={t('No moments yet.')} action={{ label: t('Keep a moment'), onClick: onAdd }} />}
      <Thread moments={mine} people={people} except={person.id} />
    </div>
  )
}

export function PersonPage({ person, people, open = NOTHING, tasks }: { person: Person; people: readonly Person[]; open?: OpenWith; tasks: readonly Task[] }) {
  const [side, setSide] = useState<Side>('open')
  const [adding, setAdding] = useState<PersonRole | null>(null)
  const [editing, setEditing] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)

  const sides: { id: Side; label: string; count?: number; name?: string }[] = [{ id: 'open', label: t('Open'), count: openCount(open) || undefined, name: openTasksWords(openCount(open)) }, { id: 'story', label: t('Story') }]
  const groups = PERSON_ROLES.map((role): TaskGroup => ({
    key: role, heading: ROLE_LABEL[role](), tasks: open[role],
    actions: <IconButton icon="plus" size="sm" label={t('Add to {group}', { group: ROLE_LABEL[role]() })} onClick={() => setAdding(role)} />,
    after: adding === role && <AddLine label={t('Add to {group}', { group: ROLE_LABEL[role]() })} onAdd={(title) => act(addTaskWith(person, role, title))} onClose={() => setAdding(null)} />,
  }))

  const shared = useMemberships()
  const memberships = useMemo(() => new Map(shared.map((m) => [m.projectId, m])), [shared])
  // What this device cannot read cannot be changed here either.
  const readable = !Object.keys(person._e2ee?.raw ?? {}).length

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

  return (
    <PageBody width="wide" className="@container" data-person-page={person.id}>
      {/* The name is in the page, under the face; the bar takes it on a phone once it has scrolled away. */}
      <PageHeader title={desktop ? <span className="sr-only">{person.name}</span> : person.name} titleInBody barActions help="people"
        back={{ label: t('People'), onClick: () => navigate({ view: 'people' }) }}
        actions={readable && <Button size="sm" variant="secondary" onClick={() => setEditing(true)} data-person-edit>{t('Edit')}</Button>}
        overflow={<>
          <MenuItem icon={person.pinned ? 'pin-off' : 'pin'} label={person.pinned ? t('Unpin') : t('Pin')} onSelect={() => run(pinPerson(person, !person.pinned))} />
          <MenuItem icon={person.private ? 'eye' : 'eye-off'} label={person.private ? t('Show to AI apps') : t('Hide from AI apps')} onSelect={() => run(hidePersonFromAi(person, !person.private))} />
          <MenuItem icon="trash-2" danger label={t('Delete')} onSelect={() => { navigate({ view: 'people' }); run(deletePerson(person)) }} />
        </>} />
      <Face person={person} />
      {/* Where Details stands beside the page, only what is in the centre switches. */}
      <div className="mb-3 @3xl:hidden"><SegmentedControl label={t('Show')} value={side} onChange={setSide} className="w-full" options={[...sides, { id: 'details', label: t('Details') }]} data-person-sides /></div>
      <div className="mb-3 hidden items-center justify-between @3xl:flex"><SegmentedControl label={t('Show')} value={side === 'story' ? 'story' : 'open'} onChange={setSide} options={sides} />
        {side === 'story' && <Button variant="secondary" size="sm" icon="plus" onClick={() => setKeeping(true)}>{t('Keep a moment')}</Button>}
      </div>
      <div className="flex gap-6">
        {side === 'story' && <div className="min-w-0 flex-1 pt-3"><Story person={person} people={people} onAdd={() => setKeeping(true)} /></div>}
        <div className={`min-w-0 flex-1 ${side === 'story' ? 'hidden' : '@3xl:block'} ${side === 'open' ? '' : 'hidden'}`}>
          <ListReorderContext.Provider value={menu}><WaitingOnThem value>
            <TaskGroups label={t('Open with {name}', { name: person.name })} groups={groups} tasks={tasks} countLabel={openTasksWords} />
          </WaitingOnThem></ListReorderContext.Provider>
        </div>
        <aside aria-label={t('Details')} className={`w-full @3xl:block @3xl:w-72 @3xl:shrink-0 @3xl:border-s @3xl:border-soft @3xl:ps-6 ${side === 'details' ? '' : 'hidden'}`}>
          <Details person={person} onEdit={readable ? () => setEditing(true) : undefined} />
        </aside>
      </div>
      {keeping && <MomentForm people={people} with={[person.id]} onClose={() => setKeeping(false)} />}
      {editing && <PersonForm person={person} onClose={() => setEditing(false)} />}
    </PageBody>
  )
}
