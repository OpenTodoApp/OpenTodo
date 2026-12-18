// @vitest-environment happy-dom
// Calendars from this device (OpenSpec change device-calendars): what the web app makes of
// the shell's read, and when it uploads.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShellDeviceCalendars, ShellDeviceOccurrence } from '../generated/bridge'
import { staleDevice } from './calendarFeeds'
import type { CalendarSubscription } from './types'

const api = vi.hoisted(() => ({
  calendarSubscriptions: vi.fn(),
  updateCalendarSubscription: vi.fn(),
  uploadCalendarOccurrences: vi.fn(),
  createCalendarSubscription: vi.fn(),
}))
vi.mock('./api', () => ({ api }))

const { deviceChoices, saveChoices, stopFor, syncDeviceCalendars, uploadHash, uploadOccurrences, uploadWindow } = await import('./deviceCalendars')
const { resetModuleState } = await import('./moduleState')

const occ = (calendarId: string, uid: string, date: string, extra: Partial<ShellDeviceOccurrence> = {}): ShellDeviceOccurrence => ({
  calendarId, uid, instance: `${date}T09:00:00Z`, title: 'Standup', location: 'Room 4',
  start: { date, time: '09:00', tz: 'America/New_York' }, end: { date, time: '09:30', tz: 'America/New_York' }, allDay: false, free: false, ...extra,
})

const sub = (id: string, extra: Partial<CalendarSubscription> = {}): CalendarSubscription => ({
  id, name: id, color: '#3b82f6', enabled: true, lastSuccessAt: null, source: 'device', deviceId: 'store-1', deviceName: 'iPhone', deviceCalendarId: `cal-${id}`, ...extra,
})

describe('what is uploaded', () => {
  it('only the calendar, earliest first, one per identity', () => {
    const all = [occ('cal-w', 'b', '2026-10-21'), occ('cal-p', 'x', '2026-10-19'), occ('cal-w', 'a', '2026-10-20'), occ('cal-w', 'a', '2026-10-20')]
    const { occurrences, truncated } = uploadOccurrences(all, 'cal-w', false)
    expect(occurrences.map((o) => o.uid)).toEqual(['a', 'b'])
    expect(occurrences[0]).toMatchObject({ summary: 'Standup', location: 'Room 4' })
    expect(truncated).toBe(false)
  })

  it('busy only drops the title and the place before anything leaves the device', () => {
    const { occurrences } = uploadOccurrences([occ('cal-w', 'a', '2026-10-20', { free: true })], 'cal-w', true)
    expect(occurrences[0]).not.toHaveProperty('summary')
    expect(occurrences[0]).not.toHaveProperty('location')
    expect(occurrences[0].free).toBe(true)
  })

  it('the hash ignores order and changes with content and busy only', () => {
    const a = uploadOccurrences([occ('c', 'a', '2026-10-20'), occ('c', 'b', '2026-10-21')], 'c', false).occurrences
    const b = uploadOccurrences([occ('c', 'b', '2026-10-21'), occ('c', 'a', '2026-10-20')], 'c', false).occurrences
    expect(uploadHash(a, false, false)).toBe(uploadHash(b, false, false))
    expect(uploadHash(a, false, false)).toMatch(/^[0-9a-f]{64}$/)
    expect(uploadHash(a, true, false)).not.toBe(uploadHash(a, false, false))
    const moved = uploadOccurrences([occ('c', 'a', '2026-10-20', { title: 'Moved' }), occ('c', 'b', '2026-10-21')], 'c', false).occurrences
    expect(uploadHash(moved, false, false)).not.toBe(uploadHash(a, false, false))
  })

  it('a window of 30 days back and 90 ahead', () => {
    expect(uploadWindow(new Date(2026, 9, 22))).toEqual({ from: '2026-09-22', to: '2027-01-20' })
  })
})

describe('stop reasons', () => {
  const read = (extra: Partial<ShellDeviceCalendars> = {}): ShellDeviceCalendars => ({ access: 'full', storeId: 'store-1', calendars: [{ id: 'cal-w', title: 'Work', color: '#000000', account: 'Google' }], occurrences: [], ...extra })

  it('access lost, calendar gone, and both back', () => {
    expect(stopFor(sub('w'), read({ access: 'denied' }))).toBe('device_access')
    expect(stopFor(sub('w'), read({ calendars: [] }))).toBe('device_calendar_gone')
    expect(stopFor(sub('w', { stoppedReason: 'device_access' }), read())).toBe('')
    expect(stopFor(sub('w'), read())).toBeUndefined()
  })

  it('the dialog ticks what this device uploads, not another device\'s', () => {
    const subs = [sub('w', { busyOnly: true }), sub('other', { deviceId: 'store-2', deviceCalendarId: 'cal-p' })]
    const choices = deviceChoices(read({ calendars: [...read().calendars, { id: 'cal-p', title: 'Personal', color: '#ff0000', account: 'iCloud' }] }), subs, false)
    expect(choices.map((c) => [c.title, c.chosen, c.busyOnly])).toEqual([['Work', true, true], ['Personal', false, false]])
  })
})

describe('staleness', () => {
  const NOW = Date.UTC(2026, 9, 22, 12)
  const HOUR = 3_600_000
  it('the oldest enabled device calendar older than 12 hours', () => {
    expect(staleDevice([sub('w', { lastSuccessAt: NOW - 2 * HOUR })], NOW)).toBeNull()
    expect(staleDevice([sub('w', { lastSuccessAt: NOW - 14 * HOUR }), sub('p', { lastSuccessAt: NOW - 20 * HOUR, deviceName: 'iPad' }), sub('off', { enabled: false, lastSuccessAt: 0 })], NOW))
      .toEqual({ at: NOW - 20 * HOUR, device: 'iPad' })
    expect(staleDevice([sub('u', { source: 'url', lastSuccessAt: 0 })], NOW)).toBeNull()
  })
})

describe('syncDeviceCalendars', () => {
  let answer: ShellDeviceCalendars
  const reads: unknown[] = []

  beforeEach(() => {
    resetModuleState()
    reads.length = 0
    answer = { access: 'full', storeId: 'store-1', calendars: [{ id: 'cal-w', title: 'Work', color: '#000000', account: 'Google' }], occurrences: [occ('cal-w', 'a', '2026-10-20')] }
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.0.0', capabilities: ['device-calendars'], readDeviceCalendars: async (json: string) => { reads.push(JSON.parse(json)); return JSON.stringify(answer) } } as never
    api.calendarSubscriptions.mockResolvedValue({ subscriptions: [sub('w'), sub('elsewhere', { deviceId: 'store-2' }), { ...sub('u'), source: 'url' }] })
    api.uploadCalendarOccurrences.mockResolvedValue({ changed: true })
    api.updateCalendarSubscription.mockResolvedValue({ subscription: sub('w') })
  })
  afterEach(() => {
    delete window.opentodoShell
    vi.clearAllMocks()
  })

  it('uploads this device\'s calendars and never asks for access', async () => {
    expect(await syncDeviceCalendars()).toEqual({ uploaded: 1, stopped: 0 })
    expect(reads.every((r) => (r as { requestAccess: boolean }).requestAccess === false)).toBe(true)
    expect(api.uploadCalendarOccurrences).toHaveBeenCalledTimes(1)
    const [id, body] = api.uploadCalendarOccurrences.mock.calls[0]
    expect(id).toBe('w')
    expect(body).toMatchObject({ deviceId: 'store-1', truncated: false, occurrences: [{ uid: 'a', summary: 'Standup' }] })
  })

  it('skips an unchanged calendar, and waits five minutes unless forced', async () => {
    const hash = uploadHash(uploadOccurrences(answer.occurrences, 'cal-w', false).occurrences, false, false)
    api.calendarSubscriptions.mockResolvedValue({ subscriptions: [sub('w', { uploadHash: hash })] })
    let now = 1_000_000
    expect(await syncDeviceCalendars({ now: () => now })).toEqual({ uploaded: 0, stopped: 0 })
    now += 60_000
    await syncDeviceCalendars({ now: () => now })
    expect(api.calendarSubscriptions).toHaveBeenCalledTimes(1)
    await syncDeviceCalendars({ now: () => now, force: true })
    expect(api.calendarSubscriptions).toHaveBeenCalledTimes(2)
    expect(api.uploadCalendarOccurrences).not.toHaveBeenCalled()
  })

  it('access turned off marks the calendars stopped and uploads nothing', async () => {
    await syncDeviceCalendars()
    api.uploadCalendarOccurrences.mockClear()
    // Without access the shell cannot name the store: the one read last time is used.
    answer = { access: 'denied', storeId: '', calendars: [], occurrences: [] }
    expect(await syncDeviceCalendars({ force: true })).toEqual({ uploaded: 0, stopped: 1 })
    expect(api.updateCalendarSubscription).toHaveBeenCalledWith('w', { stoppedReason: 'device_access' })
    expect(api.uploadCalendarOccurrences).not.toHaveBeenCalled()
  })

  it('outside a shell, or offline, nothing happens and nothing throws', async () => {
    api.calendarSubscriptions.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await syncDeviceCalendars()).toEqual({ uploaded: 0, stopped: 0 })
    delete window.opentodoShell
    expect(await syncDeviceCalendars({ force: true })).toEqual({ uploaded: 0, stopped: 0 })
  })

  it('saving the dialog creates the ticked calendar with its device and uploads it', async () => {
    api.createCalendarSubscription.mockResolvedValue({ subscription: sub('new') })
    api.calendarSubscriptions.mockResolvedValue({ subscriptions: [] })
    const res = await saveChoices([{ id: 'cal-w', title: 'Work', color: '#000000', account: 'Google', chosen: true, busyOnly: true }], 'store-1', 'iPhone')
    expect(res.error).toBeUndefined()
    expect(api.createCalendarSubscription).toHaveBeenCalledWith({ device: { id: 'store-1', name: 'iPhone', calendarId: 'cal-w' }, name: 'Work', color: '#000000', busyOnly: true })
  })
})
