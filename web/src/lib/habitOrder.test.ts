// A person's own order of habits within a part of the day (OpenSpec change habit-own-order, D2).
import { describe, expect, it } from 'vitest'
import { compareHabits, compareHabitsIn, habitRank } from './habitOrder'
import { planHabitOrder } from './habitOrderMove'
import type { Task } from './types'

const h = (id: string, time?: string, extra: Partial<Task> = {}) =>
  ({ id, title: id, due: time ? { date: '2026-11-11', time } : { date: '2026-11-11' }, ...extra }) as Task

describe('habit order', () => {
  it('lists placed habits first in the stored order, then the rest by time and title', () => {
    const list = [h('run', '07:00'), h('read', '08:00'), h('walk'), h('stretch', '06:00')]
    expect(list.sort(compareHabitsIn(habitRank(['read', 'run']))).map((x) => x.id)).toEqual(['read', 'run', 'stretch', 'walk'])
    // With nothing stored: time, then title, as before.
    expect(list.sort(compareHabitsIn(habitRank([]))).map((x) => x.id)).toEqual(['stretch', 'run', 'read', 'walk'])
    // A malformed value places nothing.
    expect(list.sort(compareHabitsIn(habitRank('x'))).map((x) => x.id)).toEqual(['stretch', 'run', 'read', 'walk'])
  })

  it('keeps the parts of the day first for Today', () => {
    const list = [h('eve', '07:00', { evening: true }), h('read', '09:00', { day_part: 'morning' }), h('run', '07:00', { day_part: 'morning' })]
    expect(list.sort(compareHabits(habitRank(['eve', 'read']))).map((x) => x.id)).toEqual(['read', 'run', 'eve'])
  })

  it('Read before Run: a move places the moved habit and the ones above it', () => {
    const known = new Set(['run', 'read', 'walk', 'eve'])
    expect(planHabitOrder([], ['run', 'read', 'walk'], 'read', 0, known)).toEqual(['read'])
    expect(planHabitOrder([], ['run', 'read', 'walk'], 'run', 1, known)).toEqual(['read', 'run'])
  })

  it('keeps earlier placements below the moved habit and other parts\' placements', () => {
    const known = new Set(['a', 'b', 'c', 'eve'])
    // b and c were placed; moving a to the top keeps them placed after it.
    expect(planHabitOrder(['eve', 'b', 'c'], ['b', 'c', 'a'], 'a', 0, known)).toEqual(['a', 'b', 'c', 'eve'])
  })

  it('drops ids of habits that are gone, and does nothing past the ends', () => {
    expect(planHabitOrder(['gone', 'a'], ['a', 'b'], 'b', 0, new Set(['a', 'b']))).toEqual(['b', 'a'])
    expect(planHabitOrder([], ['a', 'b'], 'a', -1, new Set(['a', 'b']))).toBeNull()
    expect(planHabitOrder([], ['a', 'b'], 'b', 2, new Set(['a', 'b']))).toBeNull()
    expect(planHabitOrder([], ['a', 'b'], 'a', 0, new Set(['a', 'b']))).toBeNull()
  })
})
