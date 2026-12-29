import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { alreadySaved, findPeople, livePeople, mayMeet, nothingOpen, openCount, Persons, waysOf } from './persons'
import vectors from './persons.vectors.json'
import type { Person, PersonLink, Task } from './types'

const person = (id: string, name: string, patch: Partial<Person> = {}): Person => ({ ...OP_DEFAULTS.person, id, name, _clock: {}, ...patch })
const link = (person_id: string, task_id: string, role: string, patch: Partial<PersonLink> = {}): PersonLink =>
  ({ ...OP_DEFAULTS.person_link, id: `${person_id}:${task_id}`, person_id, task_id, role, _clock: {}, ...patch })
const task = (id: string, patch: Partial<Task> = {}): Task => ({ ...OP_DEFAULTS.task, id, title: id, _clock: {}, ...patch }) as Task

type Row = Record<string, unknown>
const names = (tasks: Task[]) => tasks.map((x) => x.id)

describe('what is open with a person', () => {
  it.each(vectors.cases)('$name', ({ people, links, tasks, open }) => {
    const got = new Persons(
      (people as Row[]).map((p) => person(p.id as string, p.name as string, p)),
      (links as Row[]).map((l) => link(l.person_id as string, l.task_id as string, l.role as string, l)),
    ).open((tasks as Row[]).map((x) => task(x.id as string, x)))
    expect(Object.fromEntries([...got].map(([id, o]) => [id, Object.fromEntries(Object.entries(o).map(([role, list]) => [role, names(list)]))]))).toEqual(open)
  })

  it('counts every group', () => {
    expect(openCount({ ...nothingOpen(), waiting: [task('a')], about: [task('b')], lent: [task('c')] })).toBe(3)
    expect(openCount(undefined)).toBe(0)
  })
})

describe('who is in a calendar event (people-in-meetings D3)', () => {
  const people = (vectors.meetings.people as Row[]).map((p) => person(p.id as string, p.name as string, p))
  const persons = new Persons(people, [])
  it.each(vectors.meetings.cases)('$name', ({ title, guests, in: ids }) => {
    const got = persons.in(title, guests)
    expect(got.map((p) => p.id)).toEqual(ids)
    for (const p of got) expect(mayMeet(p)(title, guests)).toBe(true)
  })
})

describe('the list of people', () => {
  it('is by name, without deleted people and people whose name has not arrived', () => {
    expect(livePeople([person('b', 'yusuf'), person('a', 'Marta'), person('c', 'Zoe', { deleted_at: 1 }), person('d', '')]).map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('finds by name, nickname and a way to reach them', () => {
    const list = [person('a', 'Marta', { ways: [{ kind: 'email', label: '', value: 'marta@example.org' }] }), person('b', 'Yusuf', { nickname: 'Yu' })]
    expect(findPeople(list, 'YU').map((p) => p.id)).toEqual(['b'])
    expect(findPeople(list, 'example').map((p) => p.id)).toEqual(['a'])
    expect(findPeople(list, ' ')).toHaveLength(2)
  })

  it('knows a saved person of a file by name and an email or phone', () => {
    const saved = alreadySaved([person('a', 'Marta', { ways: [{ kind: 'phone', label: '', value: '+39 333 1234567' }] })])
    const phone = (value: string) => [{ kind: 'phone' as const, label: '', value }]
    expect(saved({ name: 'marta', ways: phone('+393331234567') })).toBe(true)
    expect(saved({ name: 'Marta', ways: phone('123') })).toBe(false)
    expect(saved({ name: 'Marta', ways: [] })).toBe(false)
    expect(saved({ name: 'Ines', ways: phone('+393331234567') })).toBe(false)
  })

  it('reads no ways from a value this device cannot decrypt', () => {
    expect(waysOf(person('a', 'Marta', { ways: 'enc:v1:x' }))).toEqual([])
  })
})
