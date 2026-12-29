import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import vectors from './persons.vectors.json'
import { hearFrom, liveCircles, nextDates } from './touch'
import type { Circle, Person, PersonDate } from './types'

type Row = Record<string, unknown>
const { today, circles, cases, dates } = vectors.touch
const live = liveCircles((circles as Row[]).map((c) => ({ ...OP_DEFAULTS.circle, _clock: {}, ...c }) as unknown as Circle))

describe('who it is time to hear from (people-in-touch D2)', () => {
  it.each(cases)('$name', ({ people, due }) => {
    const rows = (people as Row[]).map((p) => ({ ...OP_DEFAULTS.person, _clock: {}, ...p }) as unknown as Person)
    expect(hearFrom(rows, live, today).map((d) => [d.person.id, d.days, d.every])).toEqual(due)
  })
})

describe('the days that come round every year (people-in-touch D2)', () => {
  it.each(dates)('$name', ({ today, dates, next }) => {
    expect(nextDates({ dates: dates as PersonDate[] }, today).map((d) => [d.kind, d.on, d.in, d.years])).toEqual(next)
  })
})
