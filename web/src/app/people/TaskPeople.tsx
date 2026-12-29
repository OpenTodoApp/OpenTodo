// Who a task is with, on the task itself (OpenSpec change task-shows-its-people):
// the row names the first person it is linked to, with their face, and "+n" for the
// rest (the open task's With line is task-detail/WithLine.tsx). The links are the user's own
// (people D1), read from this device, so it works offline and on an encrypted account.
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { usePersonRows } from '../../lib/localData'
import type { PersonRef } from '../../lib/nlp/attributes'
import { peopleWords, Persons } from '../../lib/persons'
import type { Person, Task } from '../../lib/types'
import { Tooltip } from '../../ui'
import { PersonFace } from './PersonFace'
import { usePersons } from './usePeopleModel'

/** The people rows read, once for every row; `except` is the person whose own page lists them. */
export interface RowPeople { persons?: Persons; except?: string }
export const RowPersons = createContext<RowPeople>({})

/** Reads the user's people once for all the rows below it; nothing while People is off. */
export function RowPersonsProvider({ children }: { children: ReactNode }) {
  const persons = usePersons()
  const value = useMemo(() => ({ persons }), [persons])
  return <RowPersons value={value}>{children}</RowPersons>
}

/** On a person's own page their rows name the others the task is with, not them again. */
export function ExceptThem({ id, children }: { id: string; children: ReactNode }) {
  const { persons } = useContext(RowPersons)
  const value = useMemo(() => ({ persons, except: id }), [persons, id])
  return <RowPersons value={value}>{children}</RowPersons>
}

/** The people a row shows for a task: none while People is off, nor the person whose page this is. */
export function useRowPeople(task: Task): Person[] {
  const { persons, except } = useContext(RowPersons)
  return useMemo(() => (persons ? persons.with(task).filter((p) => p.id !== except) : []), [persons, except, task])
}

const NO_REFS: PersonRef[] = []

/**
 * Whom an `&name` typed in quick add may name (people-in-quick-add D1): the people the rows
 * already read, else this device's own read (a quick add outside the screens); none while People is off.
 */
export function usePersonRefs(): readonly PersonRef[] {
  const { persons: shared } = useContext(RowPersons)
  const rows = usePersonRows(usePeopleEnabled() && !shared)
  return useMemo(() => (shared ?? (rows ? new Persons(rows, []) : null))?.refs() ?? NO_REFS, [shared, rows])
}

/** The row's item: the first person's face and name, then "+n". */
export function RowPeopleChip({ people }: { people: readonly Person[] }) {
  const words = peopleWords(people)
  if (!words) return null
  const label = t('With {names}', { names: people.map((p) => p.name).join(', ') })
  return (
    <Tooltip label={label}>
      <span className="inline-flex min-w-0 items-center gap-1 text-muted" data-row-people="">
        <PersonFace person={people[0]} size="xs" />
        <span aria-hidden="true" className="user-text max-w-32 truncate">{words}</span>
        <span className="sr-only">{label}</span>
      </span>
    </Tooltip>
  )
}
