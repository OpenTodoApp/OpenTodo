import { describe, expect, it } from 'vitest'
import { OP_DEFAULTS } from '../generated/opSchema'
import { peoplePlaces, timeIn, zoneOfPlace } from './peoplePlaces'
import type { Person } from './types'

const person = (id: string, lives_in: string, timezone = '') => ({ ...OP_DEFAULTS.person, _clock: {}, id, name: id, lives_in, timezone }) as unknown as Person

describe('places (people-orbit D3)', () => {
  it('is one place whatever the case and accents, the fullest first', () => {
    const got = peoplePlaces([person('a', 'Berlin'), person('b', 'Málaga'), person('c', ' malaga ', 'Europe/Madrid'), person('d', '')])
    expect(got.map((p) => [p.name, p.timezone, p.people.map((x) => x.id)])).toEqual([['Málaga', 'Europe/Madrid', ['b', 'c']], ['Berlin', '', ['a']]])
  })

  it('knows the time zone of a town named like one, and the time there', () => {
    expect(zoneOfPlace('lisbon, Portugal')).toBe('Europe/Lisbon')
    expect(zoneOfPlace('São Paulo')).toBe('America/Sao_Paulo')
    expect([zoneOfPlace('Bologna'), zoneOfPlace('')]).toEqual(['', ''])
    expect(timeIn('Asia/Kolkata', Date.UTC(2026, 11, 28, 8, 20))).toContain('50')
    expect([timeIn('Nowhere/Town'), timeIn('')]).toEqual(['', ''])
  })
})
