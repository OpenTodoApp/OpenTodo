// Saying when the user was in touch, and pausing somebody, from the list and from a
// person's page (OpenSpec changes people-rhythm and people-list, design D3 and D4).
import { useState } from 'react'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { addMonths } from '../../lib/nlp/dates'
import { heardFrom, pausePerson, saveLine } from '../../lib/personActions'
import type { Person } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { Dialog, MenuItem } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { DateField } from '../datetime/DateField'
import { LineForm } from './LineForm'

export const run = (p: Promise<UndoableResult>) => act(p.then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))

const pauses = (today: string) => [
  { id: 'tomorrow', label: t('Until tomorrow'), day: addDaysISO(today, 1) },
  { id: 'week', label: t('For a week'), day: addDaysISO(today, 7) },
  { id: 'month', label: t('For a month'), day: addMonths(today, 1) },
]

/** The lengths of a pause as menu items. */
export const PauseItems = ({ person, today, onPick }: { person: Person; today: string; /** Until a date. */ onPick: () => void }) => <>
  {pauses(today).map((p) => <MenuItem key={p.id} label={p.label} onSelect={() => run(pausePerson(person, p.day))} />)}
  <MenuItem label={t('Until a date…')} onSelect={onPick} />
</>

/** Until which day to pause somebody; `choices`: first the lengths of the menu, for a swipe. */
export function PauseDialog({ person, today, choices, onClose }: { person: Person; today: string; choices?: boolean; onClose: () => void }) {
  const [picking, setPicking] = useState(!choices)
  const until = (day: string) => { onClose(); run(pausePerson(person, day)) }
  return (
    <Dialog title={picking ? t('Pause {name} until', { name: person.name }) : t('Pause {name}', { name: person.name })} size="sm" placement="sheet" onClose={onClose} testId="person-pause">
      {picking ? (
        <DateField label={t('Date')} hideLabel autoFocus inlineCalendar value={null} min={addDaysISO(today, 1)} validate={(iso) => (iso > today ? null : t('Pick a day after today.'))}
          onChange={(iso) => { if (iso && iso > today) until(iso) }} />
      ) : (
        <div className="-mx-3 grid">
          {[...pauses(today).map((p) => ({ ...p, pick: () => until(p.day) })), { id: 'date', label: t('Until a date…'), pick: () => setPicking(true) }].map((c) => (
            <button key={c.id} type="button" onClick={c.pick} data-pause-choice={c.id} className="flex min-h-12 items-center rounded-control px-3 text-start text-body hover:bg-sunken dark:hover:bg-raised">{c.label}</button>
          ))}
        </div>
      )}
    </Dialog>
  )
}

/** The days before today as menu items: yesterday at once, any other in the form of the history. */
export function EarlierItems({ person, onPick }: { person: Person; /** Another day. */ onPick: () => void }) {
  const yesterday = addDaysISO(logicalToday(), -1)
  return <>
    {person.heard_on !== yesterday && <MenuItem label={t('Yesterday')} onSelect={() => run(heardFrom(person, yesterday))} data-heard-yesterday />}
    <MenuItem label={t('Another day…')} onSelect={onPick} data-heard-day />
  </>
}

export const DayDialog = ({ person, onClose }: { person: Person; onClose: () => void }) => (
  <LineForm people={[person]} line={{ on: logicalToday(), how: '', what: '' }} onClose={onClose} onSave={(line) => run(saveLine(person, null, line))} />
)
