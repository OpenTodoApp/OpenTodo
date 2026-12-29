// What one kept person is to another (OpenSpec change people-orbit, design D1): the twin of
// internal/persons/ties.go, both read persons.vectors.json.
import type { Person, PersonTie } from './types'

/** The words the app translates; any other is the user's own. */
export const TIE_KINDS = [
  'partner', 'spouse', 'ex', 'parent', 'child', 'sibling', 'grandparent', 'grandchild', 'stepparent', 'stepchild', 'godparent', 'godchild', 'auntuncle', 'niecenephew', 'cousin', 'relative',
  'friend', 'neighbour', 'housemate', 'colleague', 'manager', 'report', 'mentor', 'mentee', 'introducer', 'introduced',
] as const
export const MAX_TIE_KIND = 40

const TURNED = new Map([['parent', 'child'], ['grandparent', 'grandchild'], ['stepparent', 'stepchild'], ['godparent', 'godchild'], ['auntuncle', 'niecenephew'], ['manager', 'report'], ['mentor', 'mentee'], ['introducer', 'introduced']]
  .flatMap(([a, b]): [string, string][] => [[a, b], [b, a]]))

/** What a tie is from the other side. */
export const turnTie = (kind: string): string => TURNED.get(kind) ?? kind

/** A kind as it is stored: one of the known words whatever its case, so that it turns over, or the user's own. */
export function tieKind(kind: string): string {
  const said = kind.replace(/\s+/g, ' ').trim()
  const known = said.toLowerCase()
  return (TIE_KINDS as readonly string[]).includes(known) ? known : [...said].slice(0, MAX_TIE_KIND).join('').trim()
}

/** Another person seen from one person's page: `person` is their `kind`. */
export interface Tie {
  id: string
  person: Person
  kind: string
}

/** A person's ties to people who are still kept, by name. `people` are live rows. */
export function tiesOf(id: string, rows: readonly PersonTie[], people: ReadonlyMap<string, Person>): Tie[] {
  const out: Tie[] = []
  if (!people.has(id)) return out
  for (const t of rows) {
    if (t.deleted_at || !t.kind || t.person_id === t.other_id) continue
    const other = t.person_id === id ? t.other_id : t.other_id === id ? t.person_id : ''
    const person = other && people.get(other)
    if (person) out.push({ id: t.id, person, kind: t.person_id === id ? t.kind : turnTie(t.kind) })
  }
  return out.sort((a, b) => a.person.name.localeCompare(b.person.name) || (a.person.id < b.person.id ? -1 : 1))
}
