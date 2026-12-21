// A calendar sync account that needs attention, named in the calendar views
// (OpenSpec change calsync-health-in-views, GitHub issue 3044).
import { describe, expect, it } from 'vitest'
import type { CalendarSubscription } from '../../lib/types'
import { syncTrouble, syncTroubleText } from './CalendarStatus'

const sub: CalendarSubscription = { id: 's1', name: 'Personal', color: '#2563eb', enabled: true, lastSuccessAt: 0 }

describe('syncTrouble', () => {
  it('names the first connection that needs attention, never a subscription or a healthy one', () => {
    expect(syncTrouble([sub, { ...sub, managed: true, connectionName: 'Fastmail' }])).toBeNull()
    expect(syncTrouble([{ ...sub, syncState: 'failed' }])).toBeNull()
    expect(syncTrouble([sub, { ...sub, managed: true, connectionName: 'Fastmail', syncState: 'reconnect', syncedAt: 5 }])).toEqual({ name: 'Fastmail', at: 5 })
    expect(syncTrouble(undefined)).toBeNull()
  })

  it('says since when: the time today, the date before, nothing when it never synced', () => {
    const now = new Date(2026, 9, 14, 18, 0).getTime()
    expect(syncTroubleText({ name: 'Fastmail', at: new Date(2026, 9, 14, 17, 2).getTime() }, now)).toBe('Fastmail hasn’t synced since 17:02')
    expect(syncTroubleText({ name: 'Fastmail', at: new Date(2026, 9, 12, 17, 2).getTime() }, now)).toMatch(/^Fastmail hasn’t synced since .*12.*(17:02|5:02\sPM)$/)
    expect(syncTroubleText({ name: 'Fastmail', at: null }, now)).toBe('Fastmail hasn’t synced')
  })
})
