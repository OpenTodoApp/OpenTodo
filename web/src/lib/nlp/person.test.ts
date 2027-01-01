// `&name` for someone in People (OpenSpec change people-in-quick-add): a name no member
// of the target project answers to names one of the user's people, and the new task is
// linked to them in the batch that creates it. Members always come first.
import { describe, expect, it } from 'vitest'
import { parse, type ParseContext } from './parse'
import { matchPerson, type MemberRef, type PersonRef } from './attributes'
import { personSuggestions, personToken } from './suggest'
import { toTaskInput } from './quickadd'
import { planCompanions } from '../ops'

const persons: PersonRef[] = [
  { id: 'pe-marta', name: 'Marta Neri' },
  { id: 'pe-marco', name: 'Marco Gialli', nickname: 'Gigi' },
  { id: 'pe-marco2', name: 'Marco Verdi' },
]
const members: MemberRef[] = [{ projectId: 'p-flat', id: 'u-marta', name: 'Marta Rossi' }]
const ctx = (over: Partial<ParseContext> = {}): ParseContext => ({
  today: '2026-10-09', now: '10:00', languages: ['en'], projects: [{ id: 'p-flat', name: 'Flat' }], members, persons, ...over,
})
const deps = { labels: [], createLabel: async () => '' }

describe('& names someone in People', () => {
  it('matches a whole name, a first name, a nickname or one unique start', () => {
    expect(matchPerson('martaneri', persons)).toMatchObject({ person: { id: 'pe-marta' } })
    expect(matchPerson('marta', persons)).toMatchObject({ person: { id: 'pe-marta' } })
    expect(matchPerson('gigi', persons)).toMatchObject({ person: { id: 'pe-marco' } })
    expect(matchPerson('mart', persons)).toMatchObject({ person: { id: 'pe-marta' } })
    expect(matchPerson('marco', persons)).toEqual({ reason: 'ambiguous', count: 2 })
    expect(matchPerson('luca', persons)).toEqual({ reason: 'none' })
    expect(matchPerson('marta', [])).toBeNull()
  })

  it('links the task in the Inbox, with a chip, and keeps the name out of the title', async () => {
    const r = parse('Call about the keys &Marta', ctx())
    expect(r.title).toBe('Call about the keys')
    expect(r.chips).toEqual([expect.objectContaining({ kind: 'person', value: persons[0] })])
    expect(await toTaskInput(r, deps)).toEqual({ title: 'Call about the keys', person_id: 'pe-marta' })
  })

  it('lets a member of the shared list come first', async () => {
    const r = parse('Fix the tap &Marta', ctx({ projectId: 'p-flat' }))
    expect(r.assigneeId).toBe('u-marta')
    expect(r.personId).toBeNull()
    // A name no member answers to still finds the person.
    expect(parse('Fix the tap &Gigi', ctx({ projectId: 'p-flat' })).personId).toBe('pe-marco')
  })

  it('keeps a name several people share as text, with a chip that says so', () => {
    const r = parse('Dinner &Marco', ctx())
    expect(r.personId).toBeNull()
    expect(r.title).toBe('Dinner &Marco')
    expect(r.unmatched).toEqual([expect.objectContaining({ reason: 'ambiguous', count: 2, of: 'person' })])
  })

  it('does nothing while People is off or the name is nobody', () => {
    expect(parse('Call &Marta', ctx({ persons: undefined })).title).toBe('Call &Marta')
    const r = parse('Call &Luca', ctx())
    expect(r.personId).toBeNull()
    expect(r.unmatched).toEqual([])
  })

  it('suggests people after the members, each with a token that names only them', () => {
    expect(personToken(persons[0], persons)).toBe('&Marta')
    expect(personToken(persons[1], persons)).toBe('&MarcoGialli')
    // A member of the list answers to "Marta" first, so the whole name is offered.
    expect(personToken(persons[0], persons, members)).toBe('&MartaNeri')
    expect(personSuggestions('mar', persons).map((s) => s.token)).toEqual(['&MarcoGialli', '&MarcoVerdi', '&Marta'])
  })

  it('writes the link in the batch that creates the task', async () => {
    const changes = await planCompanions({ title: 'Call', person_id: 'pe-marta' }, { id: 't1', change: { entity: 'task', entityId: 't1', patch: { due: null } } }, new Date(0))
    expect(changes.map((c) => c.entity)).toEqual(['task', 'person_link'])
    expect(changes[1].patch).toMatchObject({ person_id: 'pe-marta', task_id: 't1', role: 'about' })
  })
})
