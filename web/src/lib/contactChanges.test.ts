import { describe, expect, it } from 'vitest'
import { contactsHere, withChanges, type ContactChange } from './contactChanges'
import vectors from './contactChanges.vectors.json'
import type { PersonInput } from './personActions'
import type { Person } from './types'

const cases = vectors as unknown as { name: string; people: Person[]; contacts: PersonInput[]; here: ({ at: number; by_name: boolean; changes: ContactChange[] } | null)[]; after: Person[] }[]

describe('contacts imported again (people-update)', () => {
  it.each(cases)('$name', ({ people, contacts, here, after }) => {
    const got = contactsHere(people, contacts)
    expect(got.map((m) => m && { at: people.indexOf(m.person), by_name: m.byName, changes: m.changes })).toEqual(here)
    const all = people.map((p) => withChanges(p, got.flatMap((m) => (m?.person === p ? m.changes : []))))
    expect(all).toEqual(after)
    // What was taken over is not said again.
    const again = contactsHere(all as Person[], contacts)
    expect(again.map((m) => m?.changes ?? null)).toEqual(here.map((m) => (m ? [] : null)))
  })

  it('says nothing about a person this device cannot read whole', () => {
    const p = { ...cases[2].people[0], _e2ee: { raw: { ways: 'enc:v1:x' } } } as unknown as Person
    expect(contactsHere([p], cases[2].contacts)[0]?.changes).toEqual([])
  })

  it('adds no more ways than a person holds', () => {
    const ways = (n: number, at: string) => Array.from({ length: n }, (_, i) => ({ kind: 'email' as const, label: '', value: `${i}@${at}` }))
    const p = { ...cases[2].people[0], ways: ways(28, 'a.example') } as Person
    expect(contactsHere([p], [{ ...cases[2].contacts[0], ways: ways(5, 'b.example') }])[0]?.changes).toHaveLength(2)
  })

  it('reads 5,000 contacts against 5,000 people quickly', () => {
    const list = Array.from({ length: 5000 }, (_, i) => ({ ...cases[2].contacts[0], name: `Person ${i}`, ways: [{ kind: 'phone' as const, label: '', value: String(3330000000 + i) }] }))
    const start = performance.now()
    expect(contactsHere(list as unknown as Person[], list).every((m) => m && !m.changes.length)).toBe(true)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
