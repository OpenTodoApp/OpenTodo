import { expect, it } from 'vitest'
import type { Person } from './types'
import { readVcards } from './vcard'
import { writeVcard } from './vcardWrite'
import vectors from './vcardWrite.vectors.json'

// internal/persons writes the same cards.
it.each(vectors)('writes $name', ({ person, vcard }) => expect(writeVcard(person as unknown as Person)).toBe(vcard))

it('reads back what it wrote', () => {
  const [person] = vectors.map((v) => v.person as unknown as Person)
  expect(readVcards(writeVcard(person))).toEqual([{
    name: person.name, nickname: person.nickname, ways: person.ways, about: '', remember: '', dates: [{ kind: 'birthday', label: '', date: '1986-01-05' }],
  }])
})
