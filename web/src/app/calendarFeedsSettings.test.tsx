// @vitest-environment happy-dom
// Settings → Integrations → Calendar feeds (OpenSpec change calendar-feeds, task
// 7.1): the member state without the switch, a failing row, the feed URL shown
// once, and Delete confirming before the API call.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { CalendarSubscription } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { CalendarFeedsPanel, subscriptionStatus } from './CalendarFeedsPanel'

const NOW = new Date(2026, 9, 14, 12, 0).getTime()
const failing: CalendarSubscription = {
  id: 's1', url: 'https://cal.example.com/a.ics', name: 'Work', color: '#2563eb', enabled: true,
  lastSuccessAt: NOW - 2 * 3600_000, lastError: 'timed out',
}
let calls: string[] = []

function serve(routes: Record<string, unknown>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url, 'http://x').pathname}`
    calls.push(key)
    if (key in routes) {
      const body = routes[key]
      return body === null ? new Response(null, { status: 204 }) : new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({ error: { code: 'not_found', message: 'not found' } }), { status: 404 })
  }))
}


beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  calls = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('calendar feeds panel', () => {
  it('tells a member the owner has not enabled it, with no actions', async () => {
    serve({ 'GET /api/v1/settings/calendar-feeds': { enabled: false } })
    const r = await render(<CalendarFeedsPanel isOwner={false} />)
    await waitFor(() => r.container.textContent!.includes('The owner has not enabled calendar feeds'))
    expect(r.container.querySelector('[role="switch"]')).toBeNull()
    expect([...r.container.querySelectorAll('button')].map((b) => b.textContent)).not.toContain('Add calendar')
    await r.unmount()
  })

  it('shows a failing row with its error and last success, and asks before deleting', async () => {
    serve({
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [failing] },
      'GET /api/v1/calendar-feeds/feed': { feed: null },
      'DELETE /api/v1/calendar-feeds/subscriptions/s1': null,
    })
    const r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.querySelector('[data-subscription-status="s1"]') !== null)
    expect(r.container.querySelector('[data-subscription-status="s1"]')!.textContent).toBe('Failed: timed out · last success 2 h ago')

    await click(r.container.querySelector('button[aria-label="Actions for Work"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Delete')), 'the actions menu')
    await click([...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent?.includes('Delete'))!)
    await waitFor(() => document.querySelector('[role="alertdialog"], [role="dialog"]') !== null)
    expect(document.body.textContent).toContain('disappear from Day and Week on every device')
    expect(calls).not.toContain('DELETE /api/v1/calendar-feeds/subscriptions/s1')
    await click([...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((b) => b.textContent === 'Delete')!)
    await waitFor(() => calls.includes('DELETE /api/v1/calendar-feeds/subscriptions/s1'))
    await waitFor(() => r.container.querySelector('[data-subscription-status="s1"]') === null)
    await r.unmount()
  })

  it('shows the feed URL once after creating it', async () => {
    serve({
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [] },
      'GET /api/v1/calendar-feeds/feed': { feed: null },
      'POST /api/v1/calendar-feeds/feed': { feed: { createdAt: NOW, lastUsedAt: null }, url: 'https://todo.example.com/feeds/secret123/tasks.ics' },
    })
    const r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => [...r.container.querySelectorAll('button')].some((b) => b.textContent === 'Create feed URL'))
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Create feed URL')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-feed-url"]') !== null)
    expect(document.body.textContent).toContain('secret123')
    expect(document.body.textContent).toContain('Google Calendar')
    await click([...document.querySelectorAll('[data-testid="calendar-feed-url"] button')].find((b) => b.textContent === 'Done')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-feed-url"]') === null)
    expect(document.body.textContent).not.toContain('secret123')
    expect(r.container.textContent).toContain('never used')
    await r.unmount()
  })

  it('keeps habits out of the feed with its switch (feed-without-habits)', async () => {
    serve({
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [] },
      'GET /api/v1/calendar-feeds/feed': { feed: { createdAt: NOW, lastUsedAt: null, includeHabits: true } },
      'PATCH /api/v1/calendar-feeds/feed': { feed: { createdAt: NOW, lastUsedAt: null, includeHabits: false } },
    })
    const r = await render(<CalendarFeedsPanel isOwner />)
    const habits = () => r.container.querySelector<HTMLElement>('[data-testid="calendar-task-feed"] [role="switch"]')
    await waitFor(() => habits()?.getAttribute('aria-checked') === 'true')
    expect(habits()!.closest('label')!.textContent).toBe('Include habits')
    await click(habits()!)
    await waitFor(() => habits()?.getAttribute('aria-checked') === 'false')
    expect(calls).toContain('PATCH /api/v1/calendar-feeds/feed')
    await r.unmount()
  })

  it('keeps the last loaded list offline with actions disabled', async () => {
    await db.calendarSubscriptions.put({ ...failing, lastError: undefined })
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    serve({})
    const r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('Changing calendar feeds needs a connection'))
    expect(r.container.textContent).toContain('Work')
    expect([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Add calendar')!.hasAttribute('disabled')).toBe(true)
    vi.restoreAllMocks()
    await r.unmount()
  })

  it('shares a calendar with a workspace, and offers no actions on someone else’s (workspace-calendars)', async () => {
    const person = (workspaceId: string, userId: string) => ({ id: `${workspaceId}\u0000${userId}`, workspaceId, userId, name: userId, role: 'member' as const })
    const ws = (id: string, name: string) => ({ id, name, icon: '', color: '', default: id === 'me', role: 'owner' as const, ownerId: 'ada' })
    await db.workspaces.bulkPut([ws('me', 'Personal'), ws('fam', 'Family')])
    await db.workspaceMembers.bulkPut([person('me', 'ada'), person('fam', 'ada'), person('fam', 'bob')])
    const bodies: string[] = []
    serve({
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [{ ...failing, mine: true, workspaceId: null }, { ...failing, id: 's2', url: '', name: 'School', mine: false, workspaceId: 'fam' }] },
      'GET /api/v1/calendar-feeds/feed': { feed: null },
      'PATCH /api/v1/calendar-feeds/subscriptions/s1': { subscription: { ...failing, lastError: '', mine: true, workspaceId: 'fam' } },
    })
    const answer = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => { if (init?.method === 'PATCH') bodies.push(String(init.body)); return answer(url, init) }))
    const r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('Family'), 'the shared calendar with its workspace')
    expect(r.container.querySelector('button[aria-label="Actions for School"]')).toBeNull()
    expect(r.container.querySelector('[data-subscription-status="s2"]')).toBeNull()

    await click(r.container.querySelector('button[aria-label="Actions for Work"]')!)
    await waitFor(() => document.querySelector('[role="menuitem"]') !== null)
    await click([...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent?.includes('Edit'))!)
    await waitFor(() => document.querySelector('select[aria-label="Share with"]') !== null)
    const select = document.querySelector<HTMLSelectElement>('select[aria-label="Share with"]')!
    expect([...select.options].map((o) => o.text)).toEqual(['Nobody', 'Family'])
    await act(async () => {
      select.value = 'fam'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await click([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Save')!)
    await waitFor(() => bodies.length === 1)
    expect(JSON.parse(bodies[0])).toMatchObject({ workspaceId: 'fam' })
    await waitFor(() => r.container.querySelector('[data-subscription-status="s1"]')!.textContent === 'Refreshed 2 h ago · Family')
    await r.unmount()
  })

  it('shares a calendar from a device without sending an address (device-calendars)', async () => {
    const person = (workspaceId: string, userId: string) => ({ id: `${workspaceId}\u0000${userId}`, workspaceId, userId, name: userId, role: 'member' as const })
    const ws = (id: string, name: string) => ({ id, name, icon: '', color: '', default: id === 'me', role: 'owner' as const, ownerId: 'ada' })
    await db.workspaces.bulkPut([ws('me', 'Personal'), ws('fam', 'Family')])
    await db.workspaceMembers.bulkPut([person('me', 'ada'), person('fam', 'ada'), person('fam', 'bob')])
    const phone: CalendarSubscription = { ...failing, id: 'd1', url: '', name: 'Work', lastError: '', mine: true, workspaceId: null, source: 'device', deviceName: 'iPhone', deviceId: 'store', deviceCalendarId: 'cal' }
    const bodies: string[] = []
    serve({
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [phone] },
      'GET /api/v1/calendar-feeds/feed': { feed: null },
      'PATCH /api/v1/calendar-feeds/subscriptions/d1': { subscription: { ...phone, workspaceId: 'fam' } },
    })
    const answer = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => { if (init?.method === 'PATCH') bodies.push(String(init.body)); return answer(url, init) }))
    const r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.querySelector('button[aria-label="Actions for Work"]') !== null, 'the device row')
    await click(r.container.querySelector('button[aria-label="Actions for Work"]')!)
    await waitFor(() => document.querySelector('[role="menuitem"]') !== null)
    await click([...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent?.includes('Edit'))!)
    await waitFor(() => document.querySelector('select[aria-label="Share with"]') !== null)
    const select = document.querySelector<HTMLSelectElement>('select[aria-label="Share with"]')!
    await act(async () => {
      select.value = 'fam'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await click([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Save')!)
    await waitFor(() => bodies.length === 1)
    const body = JSON.parse(bodies[0])
    expect(body).toMatchObject({ workspaceId: 'fam' })
    expect(body).not.toHaveProperty('url')
    await r.unmount()
  })

  it('words a disabled and a waiting subscription', () => {
    expect(subscriptionStatus({ ...failing, enabled: false, stoppedReason: 'the address was not found (404)' }, NOW)).toBe('Stopped: the address was not found (404)')
    expect(subscriptionStatus({ ...failing, lastError: undefined, lastSuccessAt: null }, NOW)).toBe('Waiting for the first refresh')
    expect(subscriptionStatus({ ...failing, lastError: 'too_large', lastSuccessAt: null }, NOW)).toBe('Failed: the calendar is larger than 32 MB; connect it with calendar sync instead · never refreshed')
    expect(subscriptionStatus({ ...failing, lastError: undefined, lastSuccessAt: NOW - 5 * 60_000 }, NOW)).toBe('Refreshed 5 min ago')
  })

  // device-calendars D7, D8: the device and its last upload, or why it stopped.
  it('words a device calendar', () => {
    const work: CalendarSubscription = { id: 'd1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: NOW - 5 * 60_000, source: 'device', deviceName: 'iPhone', deviceCalendarId: 'cal-1' }
    expect(subscriptionStatus(work, NOW)).toBe('From iPhone · 5 min ago')
    expect(subscriptionStatus({ ...work, lastSuccessAt: null }, NOW)).toBe('Waiting for iPhone')
    expect(subscriptionStatus({ ...work, stoppedReason: 'device_access' }, NOW)).toBe('iPhone no longer allows reading calendars')
    expect(subscriptionStatus({ ...work, stoppedReason: 'device_calendar_gone' }, NOW)).toBe('The calendar is no longer on iPhone')
  })

  it('offers calendars from the iPhone only inside a shell that reads them, and no refresh on a device row', async () => {
    const device: CalendarSubscription = { id: 'd1', name: 'Work', color: '#2563eb', enabled: true, lastSuccessAt: NOW, source: 'device', deviceName: 'iPhone' }
    const routes = {
      'GET /api/v1/settings/calendar-feeds': { enabled: true },
      'GET /api/v1/calendar-feeds/subscriptions': { subscriptions: [device] },
      'GET /api/v1/calendar-feeds/feed': { feed: null },
    }
    serve(routes)
    let r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('From iPhone'))
    expect(r.container.textContent).not.toContain('Add calendars from this iPhone')
    await r.unmount()

    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.0.0', capabilities: ['device-calendars'], readDeviceCalendars: async () => '{"access":"full","storeId":"s","calendars":[],"occurrences":[]}' } as never
    r = await render(<CalendarFeedsPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('Add calendars from this iPhone'))
    await r.unmount()
    delete window.opentodoShell
  })
})
