// The list of people (OpenSpec change people-list, design D1 and D2): what a row says
// under the name, and the orders the list can have.
import { comingDates, inCircle } from './touch'
import type { Circle, Person } from './types'

export type PeopleOrder = 'name' | 'quiet' | 'date'

/** The circle a row names: the one whose rhythm counts for them, else their first; never one that fills itself. */
export function mainCircle(person: Person, circles: readonly Circle[]): Circle | undefined {
  let main: Circle | undefined
  for (const c of circles) {
    if (inCircle(person, c) && (!main || (c.every ?? 0) >= 1 && ((main.every ?? 0) < 1 || c.every! < main.every!))) main = c
  }
  return main
}

/** People who come by name, in another order; those it says nothing about stay last, by name. */
export function inOrder(people: readonly Person[], order: PeopleOrder, today: string): readonly Person[] {
  if (order === 'name') return people
  const key = new Map(people.map((p) => [p.id, order === 'quiet' ? (!p.archived && !p.died_on && p.heard_on) || '~' : comingDates(p, today)[0]?.on ?? '~']))
  return [...people].sort((a, b) => { const [x, y] = [key.get(a.id)!, key.get(b.id)!]; return x < y ? -1 : x > y ? 1 : 0 })
}
