// People in Today (OpenSpec change people-in-touch, design D4, drawing A): whose day it is, and
// up to three people it is time to hear from, as pills above the tasks, on a phone as rows of one
// card like its Habits row. A name opens the person, its check says you were in touch today.
import { agoWords } from '../../lib/ago'
import { t } from '../../lib/i18n'
import { heardFrom } from '../../lib/personActions'
import { comingDates, MAX_DUE, type NextDate } from '../../lib/touch'
import type { Person } from '../../lib/types'
import { Icon, IconButton } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { PersonFace } from './PersonFace'
import { usePersons, useTouch } from './usePeopleModel'
import { dateLabel, yearsWords } from './words'

function Pill({ person, icon, say, onHeard }: { person: Person; icon?: boolean; say: string; onHeard?: () => void }) {
  return (
    <li data-today-person={person.id} className={`relative flex h-9 min-w-0 max-w-full items-center gap-2 rounded-full bg-sunken ps-1.5 hover:bg-hover max-md:h-auto max-md:min-h-12 max-md:gap-3 max-md:rounded-none max-md:bg-transparent max-md:ps-4 ${onHeard ? 'pe-1 max-md:pe-2' : 'pe-3 max-md:pe-4'}`}>
      <PersonFace person={person} size="sm" />
      <button type="button" onClick={() => navigate({ view: 'people', id: person.id })}
        className="flex min-w-0 items-center rounded-full text-start text-body text-default max-md:flex-1 after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="min-w-0 truncate max-md:flex-1">{person.name}</span>
          {(icon || say) && <span className="shrink-0 text-meta text-muted">{icon && <Icon name="gift" className="me-1 inline-block align-[-0.15em]" />}{say}</span>}
        </span>
      </button>
      {onHeard && <IconButton icon="check" size="sm" label={t('In touch with {name} today', { name: person.name })} onClick={onHeard} className="relative z-1 rounded-full" data-today-heard />}
    </li>
  )
}

const dayWords = (d: NextDate) => (d.kind === 'birthday' ? yearsWords(d) || dateLabel(d) : [dateLabel(d), yearsWords(d)].filter(Boolean).join(', '))

export default function TodayPeople({ today }: { today: string }) {
  const persons = usePersons()
  const touch = useTouch(persons, today)
  if (!persons || !touch) return null
  const days = persons.people.flatMap((person) => comingDates(person, today).filter((d) => d.in === 0).map((d) => ({ person, d })))
  const due = touch.due.slice(0, MAX_DUE)
  if (!days.length && !due.length) return null
  return (
    <section aria-label={t('In touch')} className="mb-4 px-2 max-md:mb-3 max-md:px-0" data-today-people>
      <h2 className="mb-1.5 text-meta font-medium text-muted max-md:mx-2">{t('In touch')}</h2>
      <ul className="flex flex-wrap gap-1.5 max-md:block max-md:divide-y max-md:divide-soft max-md:overflow-hidden max-md:rounded-phone-card max-md:bg-surface max-md:dark:bg-raised">
      {days.map(({ person, d }) => <Pill key={`${person.id}:${d.label}`} person={person} icon say={dayWords(d)} />)}
      {due.map(({ person, days, heard }) => (
        <Pill key={person.id} person={person} say={heard ? agoWords(days) : ''} onHeard={() => act(heardFrom(person).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))} />
      ))}
      </ul>
    </section>
  )
}
