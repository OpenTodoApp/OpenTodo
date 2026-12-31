import { describe, expect, it } from 'vitest'
import { atTimeOffset, keptOffset } from './reminderAtTime'
import { relativeFireAt } from './reminderTime'
import type { Due } from './types'

const dated = (date: string, time?: string): Due => (time ? { date, time } : { date })
const zone = 'Europe/Rome'

describe('a reminder typed as a time of day (reminder-keeps-time)', () => {
  it('stays at that time when the due gets a time, changes it or moves', () => {
    expect(atTimeOffset(300, 840, dated('2027-01-02', '10:00'))).toBe(240)
    expect(atTimeOffset(240, 840, dated('2027-01-02', '16:30'))).toBe(-150)
    expect(atTimeOffset(300, 840, dated('2027-01-05'))).toBe(300)
  })
  it('keeps the day it was on, counted from the due', () => {
    expect(atTimeOffset(-1140, 840, dated('2027-01-02', '08:00'))).toBe(-1080)
    expect(atTimeOffset(1740, 840, dated('2027-01-02', '20:00'))).toBe(1080)
  })
  it('only when it still fires at that time and has at_time', () => {
    const fire = relativeFireAt(dated('2027-01-02'), 300, zone)
    const r = { kind: 'relative' as const, offset_minutes: 300, fire_at: fire, at_time: '14:00' }
    expect(keptOffset(r, dated('2027-01-02', '10:00'), zone)).toBe(240)
    expect(keptOffset({ ...r, at_time: null }, dated('2027-01-02', '10:00'), zone)).toBeNull()
    expect(keptOffset({ ...r, fire_at: fire! + 3_600_000 }, dated('2027-01-02', '10:00'), zone)).toBeNull()
    expect(keptOffset({ ...r, fire_at: null }, dated('2027-01-02', '10:00'), zone)).toBe(240)
    expect(keptOffset(r, null, zone)).toBeNull()
    expect(keptOffset(r, dated('2027-01-09'), zone)).toBeNull() // same offset: nothing to write
  })
})
