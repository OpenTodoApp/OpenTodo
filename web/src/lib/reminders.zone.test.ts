// reminders-follow-zone: floating reminders move to the same wall time in a new zone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta, setMeta, useDatabase } from './db'
import { completeTask, createTask, resetDeviceId } from './ops'
import { refreshViewerZone, viewerZone, zonedInstant } from './dates'
import { addReminder, followDeviceZone, followZoneChange, REMINDER_ZONE_KEY, snoozeReminder } from './reminders'

let n = 0
beforeEach(() => {
  useDatabase(`reminders-zone-${Date.now()}-${n++}`)
  resetDeviceId()
})

const HERE = viewerZone()
const AWAY = HERE === 'America/New_York' ? 'Asia/Shanghai' : 'America/New_York'
const NOW = Date.UTC(2027, 0, 1)

describe('followZoneChange', () => {
  it('moves a relative reminder of a floating due to the same wall time in the new zone', async () => {
    const t = await createTask({ title: 'Call', due: { date: '2027-03-10', time: '09:00' } })
    const r = await addReminder(t, { kind: 'relative', offset_minutes: -30 })
    expect(await followZoneChange(HERE, AWAY, NOW)).toBe(1)
    expect((await db.reminders.get(r))?.fire_at).toBe(zonedInstant('2027-03-10', '08:30', AWAY))
  })

  it('moves a date-only due and a deadline reminder (09:00 in the new zone)', async () => {
    const t = await createTask({ title: 'Pay', due: { date: '2027-03-10' }, deadline: '2027-03-12' })
    const rel = await addReminder(t, { kind: 'relative', offset_minutes: 0 })
    const dl = await addReminder(t, { kind: 'deadline', offset_minutes: -1440 })
    expect(await followZoneChange(HERE, AWAY, NOW)).toBe(2)
    expect((await db.reminders.get(rel))?.fire_at).toBe(zonedInstant('2027-03-10', '09:00', AWAY))
    expect((await db.reminders.get(dl))?.fire_at).toBe(zonedInstant('2027-03-11', '09:00', AWAY))
  })

  it('leaves zoned dues, absolute and snoozed reminders where they are', async () => {
    const zoned = await createTask({ title: 'Flight', due: { date: '2027-03-10', time: '21:00', tz: 'Asia/Tokyo' } })
    const z = await addReminder(zoned, { kind: 'relative', offset_minutes: 0 })
    const t = await createTask({ title: 'Call', due: { date: '2027-03-10', time: '09:00' } })
    const abs = await addReminder(t, { kind: 'absolute', fire_at: Date.UTC(2027, 2, 9, 12) })
    const snoozed = await addReminder(t, { kind: 'relative', offset_minutes: -60 })
    const snoozedAt = await snoozeReminder(snoozed, '1h', zonedInstant('2027-03-10', '08:00', HERE))
    const before = { z: (await db.reminders.get(z))?.fire_at, abs: (await db.reminders.get(abs))?.fire_at }
    expect(await followZoneChange(HERE, AWAY, NOW)).toBe(0)
    expect((await db.reminders.get(z))?.fire_at).toBe(before.z)
    expect((await db.reminders.get(abs))?.fire_at).toBe(before.abs)
    expect((await db.reminders.get(snoozed))?.fire_at).toBe(snoozedAt)
  })

  it('leaves past reminders and completed tasks alone', async () => {
    const t = await createTask({ title: 'Old', due: { date: '2026-03-10', time: '09:00' } })
    await addReminder(t, { kind: 'relative', offset_minutes: 0 })
    const done = await createTask({ title: 'Done', due: { date: '2027-03-10', time: '09:00' } })
    await addReminder(done, { kind: 'relative', offset_minutes: 0 })
    await completeTask(done)
    expect(await followZoneChange(HERE, AWAY, NOW)).toBe(0)
  })

  it('is a no-op for the same or an unknown zone', async () => {
    const t = await createTask({ title: 'Call', due: { date: '2027-03-10', time: '09:00' } })
    await addReminder(t, { kind: 'relative', offset_minutes: 0 })
    expect(await followZoneChange(HERE, HERE, NOW)).toBe(0)
    expect(await followZoneChange('Not/AZone', AWAY, NOW)).toBe(0)
  })
})

describe('followDeviceZone', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    refreshViewerZone()
  })

  it('only records the zone on its first run', async () => {
    const t = await createTask({ title: 'Call', due: { date: '2027-03-10', time: '09:00' } })
    const r = await addReminder(t, { kind: 'relative', offset_minutes: 0 })
    const fire = (await db.reminders.get(r))?.fire_at
    expect(await followDeviceZone(NOW)).toBe(0)
    expect(await getMeta(REMINDER_ZONE_KEY, null)).toBe(HERE)
    expect((await db.reminders.get(r))?.fire_at).toBe(fire)
  })

  it('moves floating reminders when the device has changed zone since its last run', async () => {
    const t = await createTask({ title: 'Call', due: { date: '2027-03-10', time: '09:00' } })
    const r = await addReminder(t, { kind: 'relative', offset_minutes: 0 })
    await setMeta(REMINDER_ZONE_KEY, HERE)
    const real = Intl.DateTimeFormat.prototype.resolvedOptions
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(function (this: Intl.DateTimeFormat) {
      return { ...real.call(this), timeZone: AWAY }
    })
    refreshViewerZone()
    expect(await followDeviceZone(NOW)).toBe(1)
    expect((await db.reminders.get(r))?.fire_at).toBe(zonedInstant('2027-03-10', '09:00', AWAY))
    expect(await getMeta(REMINDER_ZONE_KEY, null)).toBe(AWAY)
    expect(await followDeviceZone(NOW)).toBe(0) // idempotent
  })
})
