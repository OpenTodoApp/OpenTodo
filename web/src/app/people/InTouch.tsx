// In touch on a person's page (OpenSpec changes people-in-touch and people-rhythm): how long it
// has been, how often it should be, and a pause. One tap says it was today.
import { useState } from 'react'
import { agoWords } from '../../lib/ago'
import { addDaysISO, formatDate } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { addMonths } from '../../lib/nlp/dates'
import { archivePerson, heardFrom, pausePerson, setRhythm } from '../../lib/personActions'
import { circlesEvery, daysSince, everyOf, heardDays, isAway, pausedUntil } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Button, Dialog, Icon, Menu, MenuItem } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DateField } from '../datetime/DateField'
import { useToday } from '../useViews'
import { diedWords, everyWords, rhythmsWith } from './words'

const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))

const TRIGGER = 'ui-btn ui-btn--ghost ui-btn--sm'

/** How often to hear from them: as their circles, or a rhythm of their own. */
function Rhythm({ person, circles }: { person: Person; circles: readonly Circle[] }) {
  const theirs = circlesEvery(person, circles)
  const every = everyOf(person, circles)
  const own = person.every ?? null
  const words = everyWords(every)
  // Without a circle that has a rhythm, none of their own and never are the same.
  const none = theirs ? 0 : null
  return (
    <Menu kind="menu" align="end" label={t('Hear from them: {how}', { how: words })} title={t('Hear from them')} triggerClassName={`${TRIGGER} font-normal text-muted`} triggerProps={{ 'data-person-rhythm': String(every) }}
      trigger={<>{words}<Icon name="chevron-down" size="xs" /></>}>
      {theirs > 0 && <MenuItem radio checked={own === null} label={t('Same as circles')} description={everyWords(theirs)} onSelect={() => run(setRhythm(person, null))} />}
      {rhythmsWith(own ?? 0).filter(Boolean).map((n) => <MenuItem key={n} radio checked={own === n} label={everyWords(n)} onSelect={() => run(setRhythm(person, n))} />)}
      <MenuItem radio checked={every === 0} label={everyWords(0)} onSelect={() => run(setRhythm(person, none))} />
    </Menu>
  )
}

/** For how long nothing says it is time to hear from them. */
function Pause({ person, today }: { person: Person; today: string }) {
  const [picking, setPicking] = useState(false)
  const until = (day: string) => run(pausePerson(person, day))
  return (
    <>
      <Menu kind="menu" align="start" label={t('Pause')} namedByContent triggerClassName={TRIGGER} triggerProps={{ 'data-person-pause': true }} trigger={<>{t('Pause')}<Icon name="chevron-down" size="xs" /></>}>
        <MenuItem label={t('Until tomorrow')} onSelect={() => until(addDaysISO(today, 1))} />
        <MenuItem label={t('For a week')} onSelect={() => until(addDaysISO(today, 7))} />
        <MenuItem label={t('For a month')} onSelect={() => until(addMonths(today, 1))} />
        <MenuItem label={t('Until a date…')} onSelect={() => setPicking(true)} />
      </Menu>
      {picking && (
        <Dialog title={t('Pause {name} until', { name: person.name })} placement="sheet" onClose={() => setPicking(false)}>
          <DateField label={t('Date')} hideLabel autoFocus inlineCalendar value={null} min={addDaysISO(today, 1)} validate={(iso) => (iso > today ? null : t('Pick a day after today.'))}
            onChange={(iso) => { if (iso && iso > today) { setPicking(false); until(iso) } }} />
        </Dialog>
      )}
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

export function InTouch({ person, circles, heading }: { person: Person; circles: readonly Circle[]; heading: string }) {
  const today = useToday()
  const days = heardDays(person, today)
  const every = everyOf(person, circles)
  const paused = every > 0 ? pausedUntil(person, today) : null
  const due = every > 0 && !paused && daysSince(person, today).days >= every
  return (
    <section data-person-touch>
      <div className="flex items-center justify-between gap-2">
        <h2 className={heading}>{t('In touch')}</h2>
        <Rhythm person={person} circles={circles} />
      </div>
      {(days !== null || paused) && (
        <p className="pb-2 text-body text-default">
          {days !== null && <span className={due ? 'text-warning' : ''}>{agoWords(days)}</span>}
          {paused && <span className="block text-muted" data-person-paused>{t('Paused until {day}', { day: formatDate(paused, 'compact') })}</span>}
        </p>
      )}
      {(days !== 0 || every > 0) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {days !== 0 && <Button size="sm" icon="check" onClick={() => run(heardFrom(person))} data-person-heard>{t('In touch today')}</Button>}
          {paused ? <Button size="sm" variant="ghost" onClick={() => run(pausePerson(person, null))} data-person-resume>{t('Resume')}</Button> : every > 0 && <Pause person={person} today={today} />}
        </div>
      )}
    </section>
  )
}
