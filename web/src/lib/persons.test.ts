import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { alreadySaved, findPeople, livePeople, openCount, Persons, waysOf } from './persons'
import type { Person, PersonLink, Task } from './types'

const person = (id: string, name: string, patch: Partial<Person> = {}): Person => ({ ...OP_DEFAULTS.person, id, name, _clock: {}, ...patch })
const link = (person_id: string, task_id: string, role: string, patch: Partial<PersonLink> = {}): PersonLink =>
  ({ ...OP_DEFAULTS.person_link, id: `${person_id}:${task_id}`, person_id, task_id, role, _clock: {}, ...patch })
const task = (id: string, patch: Partial<Task> = {}): Task => ({ ...OP_DEFAULTS.task, id, title: id, _clock: {}, ...patch }) as Task
const ids = (tasks: Task[] | undefined) => (tasks ?? []).map((t) => t.id)

describe('what is open with a person', () => {
  const marco = person('marco', 'Marco Bianchi', { nickname: 'Marco' })
  const ines = person('ines', 'Inês')

  it('puts tasks in the three groups, the longest wait first', () => {
    const open = new Persons([marco, ines], [link('marco', 'tiles', 'talk'), link('marco', 'plan', 'about'), link('ines', 'plan', 'talk')]).open([
      task('drill', { waiting_on: 'Marco', waiting_since: '2026-10-05' }),
      task('quote', { waiting_on: 'marco bianchi', waiting_since: '2026-10-01' }),
      task('tiles'), task('plan'), task('else'),
    ])
    expect(ids(open.get('marco')?.waiting)).toEqual(['quote', 'drill'])
    expect(ids(open.get('marco')?.talk)).toEqual(['tiles'])
    expect(ids(open.get('marco')?.about)).toEqual(['plan'])
    expect(ids(open.get('ines')?.talk)).toEqual(['plan'])
    expect(openCount(open.get('marco'))).toBe(4)
    expect(openCount(undefined)).toBe(0)
  })

  it('leaves out completed and deleted tasks, unlinked ones and links with an unknown role', () => {
    const open = new Persons([marco], [link('marco', 'done', 'talk'), link('marco', 'gone', 'talk'), link('marco', 'off', 'talk', { deleted_at: 1 }), link('marco', 'odd', 'someday')])
      .open([task('done', { completed_at: 1 }), task('gone', { deleted_at: 1 }), task('off'), task('odd')])
    expect(open.size).toBe(0)
  })

  it('gives a name two people share to nobody, until one is picked', () => {
    const other = person('marco2', 'marco')
    const quote = task('quote', { waiting_on: 'Marco' })
    expect(new Persons([marco, other], []).open([quote]).size).toBe(0)
    const picked = new Persons([marco, other], [link('marco2', 'quote', 'waiting', { name: 'Marco' })])
    expect(picked.waitingFor(quote)?.id).toBe('marco2')
  })

  it('keeps a picked person through a rename, and ends with the wait', () => {
    const persons = new Persons([person('marco', 'M. Bianchi')], [link('marco', 'quote', 'waiting', { name: 'Marco' })])
    expect(persons.waitingFor(task('quote', { waiting_on: 'Marco' }))?.id).toBe('marco')
    // Another client cleared or changed the name, or assigned a member.
    expect(persons.waitingFor(task('quote'))).toBeNull()
    expect(persons.waitingFor(task('quote', { waiting_on: 'Bank' }))).toBeNull()
    expect(persons.waitingFor(task('quote', { waiting_on: 'Marco', assignee_id: 'u2' }))).toBeNull()
  })

  it('takes the namesake picked last when two devices each picked one', () => {
    const persons = new Persons([marco, person('b', 'Marco')], [link('marco', 'q', 'waiting', { name: 'Marco', created_at: 1 }), link('b', 'q', 'waiting', { name: 'Marco', created_at: 2 })])
    expect(persons.waitingFor(task('q', { waiting_on: 'Marco' }))?.id).toBe('b')
  })

  it('shows a task once when it both waits on and is linked to a person', () => {
    const open = new Persons([marco], [link('marco', 'q', 'talk')]).open([task('q', { waiting_on: 'Marco' })])
    expect([ids(open.get('marco')?.waiting), ids(open.get('marco')?.talk)]).toEqual([['q'], []])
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
