import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import vectors from './persons.vectors.json'
import { tieKind, tiesOf, turnTie } from './ties'
import type { Person, PersonTie } from './types'

const { people, rows, of } = vectors.ties
const live = new Map(people.filter((p) => !('deleted_at' in p)).map((p) => [p.id, { ...OP_DEFAULTS.person, _clock: {}, ...p } as unknown as Person]))
const ties = rows.map((r) => ({ ...OP_DEFAULTS.person_tie, _clock: {}, ...r }) as unknown as PersonTie)

describe('ties from each side (people-orbit D1)', () => {
  it('knows a word whatever its case, and takes any other as it is', () => {
    expect([tieKind(' Parent '), tieKind('Old  flame'), tieKind(' ')]).toEqual(['parent', 'Old flame', ''])
    expect([turnTie('parent'), turnTie('mentor'), turnTie('stepparent'), turnTie('godchild'), turnTie('cousin'), turnTie('constructor')]).toEqual(['child', 'mentee', 'stepchild', 'godparent', 'cousin', 'constructor'])
  })

  it.each(Object.entries(of))('%s', (id, want) => {
    expect(tiesOf(id, ties, live).map((t) => [t.person.id, t.kind])).toEqual(want)
  })
})
