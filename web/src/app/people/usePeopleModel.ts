// Live local data for People (OpenSpec change people): the saved people and what is
// open with each, over every workspace's tasks, because a person belongs to all of them.
import { useMemo } from 'react'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { usePersonLinkRows, usePersonRows } from '../../lib/localData'
import { NO_TASKS, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { Persons, type OpenWith } from '../../lib/persons'
import type { Person, Task } from '../../lib/types'

/** The saved people and their links; undefined while People is off or they are read. */
export function usePersons(): Persons | undefined {
  const on = usePeopleEnabled()
  const people = usePersonRows(on)
  const links = usePersonLinkRows(on)
  return useMemo(() => (people && links ? new Persons(people, links) : undefined), [people, links])
}

export interface PeopleModel {
  loaded: boolean
  people: readonly Person[]
  open: Map<string, OpenWith>
  tasks: readonly Task[]
}

export function usePeopleModel(): PeopleModel {
  const persons = usePersons()
  const every = useTasksOfEveryWorkspace()
  return useMemo(() => {
    const tasks = every ?? NO_TASKS
    return { loaded: !!persons && !!every, people: persons?.people ?? [], open: persons?.open(tasks) ?? new Map<string, OpenWith>(), tasks }
  }, [persons, every])
}
