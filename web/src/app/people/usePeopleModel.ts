// Live local data for People (OpenSpec change people): the saved people and what is
// open with each, over every workspace's tasks, because a person belongs to all of them.
import { useMemo } from 'react'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { useCircleRows, usePersonLinkRows, usePersonRows } from '../../lib/localData'
import { NO_TASKS, useTasksOfEveryWorkspace } from '../../lib/liveTasks'
import { currentPeople, Persons, type OpenWith } from '../../lib/persons'
import { hearFrom, liveCircles, type Due } from '../../lib/touch'
import type { Circle, Person, Task } from '../../lib/types'

/** The saved people and their links; undefined while People is off or they are read. */
export function usePersons(): Persons | undefined {
  const on = usePeopleEnabled()
  const people = usePersonRows(on)
  const links = usePersonLinkRows(on)
  return useMemo(() => (people && links ? new Persons(people, links) : undefined), [people, links])
}

/** The live circles and who it is time to hear from; undefined while People is off or they are read. */
export function useTouch(persons: Persons | undefined, today: string): { circles: readonly Circle[]; due: readonly Due[] } | undefined {
  const rows = useCircleRows(usePeopleEnabled())
  return useMemo(() => {
    if (!persons || !rows) return undefined
    const circles = liveCircles(rows)
    return { circles, due: hearFrom(persons.people, circles, today) }
  }, [persons, rows, today])
}

export interface PeopleModel {
  loaded: boolean
  persons?: Persons
  /** Everybody, by name. */
  everybody: readonly Person[]
  /** Those not archived. */
  people: readonly Person[]
  open: Map<string, OpenWith>
  tasks: readonly Task[]
}

export function usePeopleModel(): PeopleModel {
  const persons = usePersons()
  const every = useTasksOfEveryWorkspace()
  return useMemo(() => {
    const tasks = every ?? NO_TASKS
    return { loaded: !!persons && !!every, persons, everybody: persons?.people ?? [], people: currentPeople(persons?.people ?? []), open: persons?.open(tasks) ?? new Map<string, OpenWith>(), tasks }
  }, [persons, every])
}
