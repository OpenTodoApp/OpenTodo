import { describe, expect, it } from 'vitest'
import { inOrder, mainCircle } from './peopleList'
import type { Circle, Person } from './types'

const person = (id: string, rest: Partial<Person> = {}) => ({ id, name: id, ...rest }) as Person
const circle = (id: string, every: number, rest: Partial<Circle> = {}) => ({ id, name: id, every, ...rest }) as Circle
const ids = (people: readonly Person[]) => people.map((p) => p.id).join(' ')

describe('the list of people', () => {
  it('names the circle whose rhythm counts, else the first, and none that fills itself', () => {
    const circles = [circle('book', 0), circle('year', 365), circle('month', 30), circle('smart', 7, { rule: '{"quiet":30}' })]
    expect(mainCircle(person('a', { circle_ids: ['book', 'year', 'month', 'smart'] }), circles)?.id).toBe('month')
    expect(mainCircle(person('b', { circle_ids: ['book'] }), circles)?.id).toBe('book')
    expect(mainCircle(person('c', { circle_ids: ['smart'] }), circles)).toBeUndefined()
  })

  it('orders by who has been quiet the longest, the others last by name', () => {
    const people = [person('a'), person('b', { heard_on: '2026-10-01' }), person('c', { heard_on: '2020-01-01', died_on: '2021' }), person('d', { heard_on: '2024-05-01' })]
    expect(ids(inOrder(people, 'quiet', '2026-12-29'))).toBe('d b a c')
    expect(inOrder(people, 'name', '2026-12-29')).toBe(people)
  })

  it('orders by whose date comes next, over the end of the year', () => {
    const day = (date: string) => ({ dates: [{ kind: 'birthday' as const, label: '', date }] })
    const people = [person('a', day('1980-12-20')), person('b'), person('c', day('--01-03')), person('d', day('1990-12-29'))]
    expect(ids(inOrder(people, 'date', '2026-12-29'))).toBe('d c a b')
  })
})
