// Being in touch, at the top of a person's page (OpenSpec changes people-in-touch, people-rhythm and
// person-page): how long it has been, how often it should be, a pause, and one tap that says it was today.
import { useState } from 'react'
import { agoWords, inDaysWords } from '../../lib/ago'
import { formatDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { archivePerson, heardFrom, pausePerson, setRhythm } from '../../lib/personActions'
import { circlesEvery, comingDates, daysSince, everyOf, heardDays, isAway, pausedUntil, SOON_DAYS } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { Button, Icon, Menu, MenuItem, MenuSeparator } from '../../ui'
import { useToday } from '../useViews'
import { DayDialog, EarlierItems, PauseDialog, run } from './touchDialogs'
import { dateLabel, diedWords, everyWords, rhythmsWith } from './words'

/** How often to hear from them: as their circles, or a rhythm of their own; and a pause of it. */
export function Rhythm({ person, circles, today }: { person: Person; circles: readonly Circle[]; today: string }) {
  const [pausing, setPausing] = useState(false)
  const theirs = circlesEvery(person, circles)
  const every = everyOf(person, circles)
  const own = person.every ?? null
  const words = everyWords(every)
  // Without a circle that has a rhythm, none of their own and never are the same.
  const none = theirs ? 0 : null
  return (
    <>
      <Menu kind="menu" align="start" label={t('Hear from them: {how}', { how: words })} title={t('Hear from them')} triggerProps={{ 'data-person-rhythm': String(every) }}
        triggerClassName="inline-flex items-center gap-1 rounded-control hover:text-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" trigger={<>{words}<Icon name="chevron-down" size="xs" /></>}>
        {theirs > 0 && <MenuItem radio checked={own === null} label={t('Same as circles')} description={everyWords(theirs)} onSelect={() => run(setRhythm(person, null))} />}
        {rhythmsWith(own ?? 0).filter(Boolean).map((n) => <MenuItem key={n} radio checked={own === n} label={everyWords(n)} onSelect={() => run(setRhythm(person, n))} />)}
        <MenuItem radio checked={every === 0} label={everyWords(0)} onSelect={() => run(setRhythm(person, none))} />
        {every > 0 && <><MenuSeparator />{pausedUntil(person, today)
          ? <MenuItem icon="play" label={t('Resume')} onSelect={() => run(pausePerson(person, null))} />
          : <MenuItem icon="pause" label={t('Pause…')} onSelect={() => setPausing(true)} />}</>}
      </Menu>
      {pausing && <PauseDialog person={person} today={today} choices onClose={() => setPausing(false)} />}
    </>
  )
}

/** They were in touch before today (people-list D4). */
function Earlier({ person, primary }: { person: Person; primary: boolean }) {
  const [picking, setPicking] = useState(false)
  return (
    <>
      <Menu kind="menu" align="start" label={t('Another day')} title={t('In touch')} trigger={<Icon name="chevron-down" size="xs" />} triggerClassName={`ui-btn ${primary ? 'ui-btn--primary' : 'ui-btn--secondary'} ui-btn--sm px-2`} triggerProps={{ 'data-person-earlier': true }}>
        <EarlierItems person={person} onPick={() => setPicking(true)} />
      </Menu>
      {picking && <DayDialog person={person} onClose={() => setPicking(false)} />}
    </>
  )
}

/** Under their name, why nothing asks to hear from them: they died, or are archived, which one tap takes back. */
export function Away({ person }: { person: Person }) {
  if (!isAway(person)) return null
  return (
    <div className="mb-4 flex min-h-8 flex-wrap items-center gap-x-3 px-1 text-body text-muted @lg:px-4" data-person-away>
      <span>{[diedWords(person.died_on), person.archived && t('Archived')].filter(Boolean).join(' · ')}</span>
      {person.archived && <Button size="sm" onClick={() => run(archivePerson(person, false))} data-person-unarchive>{t('Unarchive')}</Button>}
    </div>
  )
}

/** Under their name: how long it has been, how often it should be, and the day that comes up (person-page D1). */
export function Under({ person, circles }: { person: Person; circles: readonly Circle[] }) {
  const today = useToday()
  if (isAway(person)) return null
  const days = heardDays(person, today)
  const every = everyOf(person, circles)
  const paused = every > 0 ? pausedUntil(person, today) : null
  const due = every > 0 && !paused && daysSince(person, today).days >= every
  const day = comingDates(person, today).find((d) => d.in <= SOON_DAYS)
  return (
    <div className="text-body text-muted" data-person-touch>
      {days !== null && <><span className={due ? 'text-warning' : ''}>{agoWords(days)}</span> · </>}
      <Rhythm person={person} circles={circles} today={today} />
      {paused && <> · <span data-person-paused>{t('Paused until {day}', { day: formatDate(paused, 'compact') })}</span></>}
      {day && <span className="user-text block text-accent" data-person-day>{dateLabel(day)} {inDaysWords(day.in)}</span>}
    </div>
  )
}

/** They were in touch today, or on a day before it. Said once, today stays in its place, done. */
export function Heard({ person }: { person: Person }) {
  const today = useToday()
  if (isAway(person)) return null
  const done = heardDays(person, today) === 0
  return (
    <span className="flex gap-1 @max-lg:flex-1">
      <Button size="sm" variant={done ? 'secondary' : 'primary'} icon="check" disabled={done} className="@max-lg:flex-1" onClick={() => run(heardFrom(person))} {...(done ? { 'data-person-heard-today': true } : { 'data-person-heard': true })}>{t('In touch today')}</Button>
      <Earlier person={person} primary={!done} />
    </span>
  )
}
