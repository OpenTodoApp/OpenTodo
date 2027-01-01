import { describe, expect, it } from 'vitest'
import { parseRule } from './recurrence'
import { defaultPick, pickOf, ruleOfPick, type RepeatPick } from './repeatPick'

// OpenSpec change repeat-rule-pickers: each choice writes the rule typing writes, and a
// stored rule opens as the choices it is made of.
const DUE = '2027-01-07' // a Thursday
const typed = (s: string) => {
  const r = parseRule(s)
  if (!r.ok) throw new Error(r.error)
  return r.canonical
}
const pick = (q: Partial<RepeatPick>): RepeatPick => ({ ...defaultPick(DUE), ...q })

describe('ruleOfPick writes the rule typing writes', () => {
  it.each<[Partial<RepeatPick>, string]>([
    [{ unit: 'day', every: 3 }, 'every 3 days'],
    [{ unit: 'day', every: 3, after: true }, 'every 3 days after completion'],
    [{ unit: 'week' }, 'every thursday'],
    [{ unit: 'week', weekdays: [1, 2, 3, 4, 5] }, 'every weekday'],
    [{ unit: 'week', every: 2, weekdays: [4, 1] }, 'every 2 weeks on mon, thu'],
    [{ unit: 'month', monthDays: [10, 1] }, 'every 1st, 10th'],
    [{ unit: 'month', monthDays: [0] }, 'every last day'],
    [{ unit: 'month', every: 6, mode: 'nth', ordinal: -1, ordDay: 0 }, 'every 6 months on the last weekday'],
    [{ unit: 'month', mode: 'nth', ordinal: 2, ordDay: 2 }, 'every 2nd tuesday'],
    [{ unit: 'month', every: 3, mode: 'nth', ordinal: 3, ordDay: 4 }, 'every 3 months on the 3rd thursday'],
    [{ unit: 'year', mode: 'date' }, 'every year'],
    [{ unit: 'year', mode: 'nth', ordinal: -1, ordDay: 7, month: 3 }, 'every last sunday of march'],
    [{ unit: 'week', weekdays: [1], end: 'count', count: 10 }, 'every monday for 10 times'],
    [{ unit: 'week', weekdays: [1], end: 'until', until: '2027-06-30' }, 'every monday until 2027-06-30'],
  ])('%j → %s', (q, rule) => {
    expect(ruleOfPick(pick(q))).toBe(typed(rule))
  })

  it('every N months on the due day alone is the plain interval', () => {
    expect(ruleOfPick(pick({ unit: 'month', every: 2, monthDays: [7] }))).toBe(typed('every 2 months'))
  })

  it('a combination the grammar cannot store gives no rule', () => {
    expect(ruleOfPick(pick({ unit: 'month', every: 2, monthDays: [1, 10] }))).toBeNull()
  })
})

describe('pickOf opens a stored rule as its choices', () => {
  it.each([
    'every 3 days', 'every 3 days after completion', 'every weekday', 'every 2 weeks on mon, thu', 'every 1st, 10th',
    'every last day', 'every 6 months on the last day', 'every 6 months on the last weekday', 'every 2nd tuesday',
    'every 3 months on the 3rd thursday', 'every year', 'every last sunday of march', 'every monday for 10 times',
    'every monday until 2027-06-30', 'every 2 months',
  ])('%s round-trips', (rule) => {
    const p = pickOf(typed(rule), DUE)
    expect(p).not.toBeNull()
    expect(ruleOfPick(p!)).toBe(typed(rule))
  })

  it('a typed rule opens as the second Tuesday of every month', () => {
    expect(pickOf('every 2nd tuesday', DUE)).toMatchObject({ unit: 'month', mode: 'nth', ordinal: 2, ordDay: 2, every: 1 })
  })

  it('no rule starts weekly on the due weekday', () => {
    expect(pickOf(null, DUE)).toMatchObject({ unit: 'week', weekdays: [4], every: 1, end: 'never' })
  })

  it('text that is not a rule opens as text', () => {
    expect(pickOf('every blue moon', DUE)).toBeNull()
  })
})
