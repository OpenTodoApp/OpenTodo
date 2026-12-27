import { describe, expect, test } from 'vitest'
import { dayOfQuery } from './dayLinks'

const ctx = { today: '2026-12-18', languages: ['it', 'en'] }
const it = { today: 'Oggi', tomorrow: 'Domani', yesterday: 'Ieri' }

describe('dayOfQuery', () => {
  test('relative words, from two letters, in the app language or English', () => {
    expect(dayOfQuery('tom', ctx)).toBe('2026-12-19')
    expect(dayOfQuery('yesterday', ctx)).toBe('2026-12-17')
    expect(dayOfQuery('ie', ctx, it)).toBe('2026-12-17')
    expect(dayOfQuery('Oggi', ctx, it)).toBe('2026-12-18')
  })
  test('a date quick add reads', () => {
    expect(dayOfQuery('friday', ctx)).toBe('2026-12-25')
    expect(dayOfQuery('venerdì', ctx)).toBe('2026-12-25')
    expect(dayOfQuery('2027-01-04', ctx)).toBe('2027-01-04')
  })
  test('anything else names no day', () => {
    expect(dayOfQuery('t', ctx)).toBeNull()
    expect(dayOfQuery('meeting notes', ctx)).toBeNull()
    expect(dayOfQuery('friday review', ctx)).toBeNull()
    expect(dayOfQuery('every friday', ctx)).toBeNull()
  })
})
