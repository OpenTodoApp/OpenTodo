import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { maybeSame, mergedPerson } from './peopleMerge'
import vectors from './persons.vectors.json'
import type { Person } from './types'

const person = (over: object) => ({ ...OP_DEFAULTS.person, _clock: {}, ...over }) as unknown as Person

// The vectors internal/persons/merge_test.go reads too (people-merge D1, D2).
describe('two people who are one', () => {
  it('finds the pairs that may be the same', () => {
    expect(maybeSame(vectors.same.people.map(person)).map((p) => p.map((x) => x.id))).toEqual(vectors.same.pairs)
  })

  it('leaves out who this device cannot read whole', () => {
    expect(maybeSame([person({ id: 'a', name: 'Marta' }), person({ id: 'b', name: 'Marta', ways: 'eyJ', _e2ee: { raw: { ways: 'eyJ' } } })])).toEqual([])
  })

  it.each(vectors.merge)('$name', ({ keep, other, out }) => {
    expect(mergedPerson(person(keep), person(other))).toEqual(out)
  })
})
