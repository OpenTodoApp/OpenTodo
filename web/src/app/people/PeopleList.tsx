// The rows of People (OpenSpec change people-list): when the user was last in touch and the
// circle under each name, and from the row itself "in touch today", another day, or a pause.
import { useCallback, useRef, useState, type KeyboardEvent } from 'react'
import { agoWords, inDaysWords } from '../../lib/ago'
import { formatDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { mainCircle } from '../../lib/peopleList'
import { heardFrom, pausePerson } from '../../lib/personActions'
import { openCount, type OpenWith } from '../../lib/persons'
import { comingDates, everyOf, heardDays, isAway, pausedUntil, type NextDate } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Icon, IconButton, Menu, MenuItem, MenuSeparator, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { contextForRowMenu, holdForRowMenu } from '../rowMenuHold'
import { SwipeEdge, SwipeWord, useCue, useSwipe } from '../swipeRow'
import { PersonFace } from './PersonFace'
import type { PeopleTicks, RowTick } from './PeopleSelection'
import { DayDialog, EarlierItems, PauseDialog, run } from './touchDialogs'
import { dateLabel, diedWords, openTasksWords } from './words'

/** A day this close is named on a person's row. */
const NAMED_DAYS = 14

/** How much is open with a person, the number the sidebar shows; nothing for nothing. */
export function Open({ n, second }: { n: number; /** Another fact stands before it: a phone's row has room for one. */ second?: boolean }) {
  return n > 0 && <span className={`${second ? 'max-md:hidden ' : ''}shrink-0 text-meta tabular-nums text-muted`}>{openTasksWords(n)}</span>
}

/** The next day that matters to them: "Birthday in 8 days". */
const Soon = ({ next }: { next: NextDate }) => (
  <span className={`min-w-0 truncate text-meta ${next.in > NAMED_DAYS ? 'text-muted' : 'text-accent'}`} data-person-soon>{dateLabel(next)} {inDaysWords(next.in)}</span>
)

/** The box of a person while people are selected; its row or face is the button. */
export const TickBox = ({ on, className = '' }: { on: boolean; className?: string }) => (
  <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-chip border-2 ${on ? 'border-accent bg-accent! text-on-accent' : 'border-input'} ${className}`}>{on && <Icon name="check" size="xs" />}</span>
)

type Asked = 'menu' | 'pause' | 'day'

export interface Listed {
  circles: readonly Circle[]
  /** Who it is time to hear from. */
  due: ReadonlySet<string>
  open: ReadonlyMap<string, OpenWith>
  today: string
  searching?: boolean
  /** Name the next date however far it is. */
  dates?: boolean
  /** The list is a circle's own: its name on every row says nothing. */
  within?: boolean
}

/** What can be said about a person from their row. */
function offers(person: Person, circles: readonly Circle[], today: string) {
  const every = everyOf(person, circles) > 0
  const paused = every ? pausedUntil(person, today) : null
  return { hear: !isAway(person) && heardDays(person, today) !== 0, pause: every && !paused, paused }
}

function Row({ person, circles, due, open, today, searching = false, dates = false, within = false, swipe, menu, tick, onAsk }: Listed & {
  person: Person; swipe: boolean
  /** Its menu is open. */
  menu: boolean
  tick?: RowTick
  onAsk: (what: Asked, person: Person, at?: HTMLElement) => void
}) {
  const away = isAway(person)
  const { hear, pause, paused } = offers(person, circles, today)
  const selecting = !!tick?.shown
  const swipes = swipe && !away && !selecting
  const { onPointerDown, dir } = useSwipe({ enabled: swipes, onRight: hear ? () => run(heardFrom(person)) : undefined, onLeft: pause ? () => onAsk('pause', person) : undefined })
  const coming = comingDates(person, today)[0]
  const next = coming && (dates || coming.in <= NAMED_DAYS) ? coming : null
  const days = away ? null : heardDays(person, today)
  // A pause takes the circle's place: on a phone there is room for two facts.
  const more = paused ? t('Paused until {day}', { day: formatDate(paused, 'compact') }) : away || within ? undefined : mainCircle(person, circles)?.name
  const under = days !== null || !!more
  return (
    <li className={`ui-tool-row row-offscreen relative rounded-control ${swipes ? 'touch-pan-y' : ''} ${tick?.ticked ? 'bg-selected-row' : ''}`} data-menu-row data-ticked={tick?.ticked || undefined} data-swipeable={(swipes && hear) || undefined} data-drag-id="person-row" onPointerDown={onPointerDown}>
      {dir === 'right' && hear && <SwipeEdge dir={dir} tone="bg-success-soft text-on-success-soft"><Icon name="check" size="sm" /><SwipeWord>{t('In touch')}</SwipeWord></SwipeEdge>}
      {dir === 'left' && pause && <SwipeEdge dir={dir} tone="bg-accent-soft text-on-accent-soft"><Icon name="pause" size="sm" /><SwipeWord>{t('Pause')}</SwipeWord></SwipeEdge>}
      <button type="button" data-person-row={person.id} aria-pressed={selecting ? tick.ticked : undefined}
        onClick={(e) => { if (tick && (tick.shown || e.ctrlKey || e.metaKey || e.shiftKey)) tick.onTick(e.shiftKey); else navigate({ view: 'people', id: person.id }) }}
        className={`flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-1 text-start ${under ? 'pointer-coarse:py-3' : ''} ${tick?.ticked ? '' : 'hover:bg-hover'} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`}>
        {selecting && <TickBox on={tick.ticked} />}
        <PersonFace person={person} size="md" />
        <span className="user-text min-w-0 flex-1 text-body text-strong">
          <span className="block truncate">{person.name}</span>
          {under && <span className="block truncate text-meta text-muted" data-person-under>
            {days !== null && <span className={due.has(person.id) ? 'text-warning' : undefined} data-person-due={due.has(person.id) || undefined}>{agoWords(days)}</span>}
            {days !== null && more && ' · '}{more}
          </span>}
        </span>
        <span className="ui-tool-trail flex min-w-0 items-center gap-3">{next && <Soon next={next} />}{away && <span className="min-w-0 truncate text-meta text-muted">{[diedWords(person.died_on), searching && person.archived && t('Archived')].filter(Boolean).join(' · ')}</span>}<Open n={openCount(open.get(person.id))} second={!!next} /></span>
      </button>
      {!away && !selecting && <span className="ui-tool-row-tools">
        {hear && <IconButton icon="check" size="sm" label={t('In touch with {name} today', { name: person.name })} onClick={() => run(heardFrom(person))} data-row-heard />}
        <IconButton icon="ellipsis" size="sm" label={t('Actions for {name}', { name: person.name })} aria-haspopup="menu" aria-expanded={menu} onClick={(e) => onAsk('menu', person, e.currentTarget)} data-person-menu />
      </span>}
    </li>
  )
}

/** One menu and one sheet serve every row: a list of thousands does not carry one each. */
export function PeopleList({ people, label, ticks, ...shared }: Listed & { people: readonly Person[]; label?: string; ticks?: PeopleTicks }) {
  const { circles, today } = shared
  const [asked, setAsked] = useState<{ what: Asked; person: Person } | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const swipe = useMediaQuery('(pointer: coarse)')
  useCue(list, swipe && !ticks?.showing, people.length, 'opentodo.swipe-cue.people', t('Swipe right after being in touch. Hold for more.'))
  const ask = useCallback((what: Asked, person: Person, at?: HTMLElement) => { if (at) anchor.current = at; setAsked({ what, person }) }, [])
  const close = () => setAsked(null)
  const { what, person } = asked ?? {}
  const can = person && offers(person, circles, today)
  const onKeyDown = (e: KeyboardEvent) => {
    const id = (e.target as Element).closest('[data-person-row]')?.getAttribute('data-person-row')
    const at = id && people.find((p) => p.id === id)
    if (!at) return
    if (!ticks?.onKey(e, id)) {
      if (e.key !== 'c' || e.ctrlKey || e.metaKey || e.altKey) return
      if (offers(at, circles, today).hear) run(heardFrom(at))
    }
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <>
      <ul ref={list} aria-label={label} data-people-list className="-mx-2" onKeyDown={onKeyDown} onPointerDown={holdForRowMenu} onContextMenu={contextForRowMenu}>
        {people.map((p) => <Row key={p.id} person={p} {...shared} swipe={swipe} menu={what === 'menu' && person?.id === p.id} tick={ticks?.tickOf(p)} onAsk={ask} />)}
      </ul>
      {person && can && what === 'menu' && (
        <Menu kind="menu" headless open anchor={anchor} label={person.name} trigger={null} onOpenChange={(v) => { if (!v) setAsked((a) => (a?.what === 'menu' ? null : a)) }}>
          {can.hear && <MenuItem icon="check" label={t('In touch today')} onSelect={() => run(heardFrom(person))} data-menu-heard />}
          <EarlierItems person={person} onPick={() => ask('day', person)} />
          {can.pause && <><MenuSeparator /><MenuItem icon="pause" label={t('Pause…')} onSelect={() => ask('pause', person)} data-menu-pause /></>}
          {can.paused && <><MenuSeparator /><MenuItem icon="play" label={t('Resume')} onSelect={() => run(pausePerson(person, null))} data-menu-resume /></>}
        </Menu>
      )}
      {person && what === 'pause' && <PauseDialog person={person} today={today} choices onClose={close} />}
      {person && what === 'day' && <DayDialog person={person} onClose={close} />}
    </>
  )
}
