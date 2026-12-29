// What a native row shows beyond the phone row's facts (OpenSpec change native-row-details):
// only for a shell that lists `row-details`, so an older app keeps the rows it can read.
import { useMemo } from 'react'
import { useAccountRowLayout, type RowLayout } from '../../lib/rowLayout'
import { peopleNames } from '../../lib/sharing'
import { has } from '../../lib/shell'
import type { Membership, Task } from '../../lib/types'
import type { RowDetails } from './listParts'
import { peopleWords } from '../../lib/persons'
import { usePersons } from '../people/usePeopleModel'

/** The list's layout and the assignee's name as the web row says them (ListGroups); undefined for an older shell. */
export function useRowDetails(layout: RowLayout | undefined, memberMap: Map<string, Membership>, userId: string | undefined): RowDetails | undefined {
  const account = useAccountRowLayout()
  const shown = layout ?? account
  // Whom of People a task is with (task-shows-its-people D3): a plain fact the native row shows like any other.
  const persons = usePersons()
  return useMemo(() => (!has('row-details') ? undefined : {
    layout: shown,
    // The first person, and "+n" for the others (multiple-assignees, A · Checks).
    assignee: (task: Task) => {
      const p = peopleNames(task, memberMap, userId)
      return p ? (p.names.length > 1 ? `${p.names[0]} +${p.names.length - 1}` : p.names[0]) : null
    },
    ...(persons ? { people: (task: Task) => peopleWords(persons.with(task)) } : {}),
  }), [shown, memberMap, userId, persons])
}
