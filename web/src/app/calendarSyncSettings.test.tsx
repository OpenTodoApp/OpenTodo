// @vitest-environment happy-dom
// Settings → Integrations → Calendar sync (OpenSpec change calendar-two-way, task
// 4.2): the member state without the switch, the cards' states, connecting a
// CalDAV account and choosing its calendars, Delete confirming before the API
// call, and the message a Google sign-in leaves in the address.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { CalendarConnection } from '../lib/types'
import { click, render, type, waitFor } from '../ui/test-utils'
import { CalendarSyncPanel, GOOGLE_HELP, googleResultText, microsoftResultText, syncStateLine } from './CalendarSyncPanel'
import { validTenant } from './CalendarSyncDialogs'
import { loadHelp } from '../lib/help'
import { CalendarsSettings } from './CalendarsSettings'
import { requestSettingsFocus, takeSettingsFocus } from './settingsIndex'

const NOW = new Date(2026, 9, 26, 12, 0).getTime()
const base: CalendarConnection = {
  id: 'c1', provider: 'caldav', name: 'Fastmail', server_url: 'https://caldav.fastmail.com', username: 'me@example.com',
  calendars: [{ url: 'https://caldav.fastmail.com/cal/work/', name: 'Work', color: '#3366CC', read_only: false },
    { url: 'https://caldav.fastmail.com/cal/family/', name: 'Family', color: '#FF0000', read_only: false },
    { url: 'https://caldav.fastmail.com/cal/holidays/', name: 'Holidays', color: '', read_only: true }],
  target: 'https://caldav.fastmail.com/cal/work/', read: [], include_date_only: false, enabled: true, state: 'ok',
  next_sync_at: NOW, last_sync_at: NOW - 120_000, last_success_at: NOW - 120_000, last_error: '', last_error_at: null,
  stopped_reason: '', last_run: { moved: 1, renamed: 0, unscheduled: 0, written: 3, removed: 1, conflicts: 0, refused: 0, partial: false },
  password_set: true, event_count: 12, created_at: NOW, updated_at: NOW,
}
let calls: { key: string; body: unknown }[] = []

function serve(routes: Record<string, unknown>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${new URL(url, 'http://x').pathname}`
    calls.push({ key, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (key in routes) {
      const body = typeof routes[key] === 'function' ? (routes[key] as () => unknown)() : routes[key]
      return body === null ? new Response(null, { status: 204 }) : new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({ error: { code: 'not_found', message: 'not found' } }), { status: 404 })
  }))
}

const keys = () => calls.map((c) => c.key)


const button = (root: ParentNode, text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === text)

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

describe('calendar sync panel', () => {
  it('opens on the Sync part when a link asks for the calendar sync card (issue 3044)', async () => {
    serve({ 'GET /api/v1/settings/calendar-sync': { enabled: false, google: false, max_connections: 3 } })
    let r = await render(<CalendarsSettings isOwner={false} email="ada@example.com" />)
    expect(r.container.querySelector('[data-testid="calendar-sync-panel"]')).toBeNull()
    await r.unmount()
    requestSettingsFocus('calendar-sync-heading')
    r = await render(<CalendarsSettings isOwner={false} email="ada@example.com" />)
    expect(r.container.querySelector('[data-testid="calendar-sync-panel"]')).not.toBeNull()
    takeSettingsFocus()
    await r.unmount()
  })

  it('tells a member the owner has not enabled it, with no actions', async () => {
    serve({ 'GET /api/v1/settings/calendar-sync': { enabled: false, google: false, max_connections: 3 } })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => r.container.textContent!.includes('The owner has not enabled calendar sync'))
    expect(r.container.querySelector('[role="switch"]')).toBeNull()
    expect(button(r.container, 'Connect CalDAV')).toBeUndefined()
    await r.unmount()
  })

  it('leads each card with its state and asks before deleting', async () => {
    const reconnect: CalendarConnection = { ...base, id: 'c2', name: 'Google', provider: 'google', state: 'reconnect', stopped_reason: 'unauthorized' }
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [base, reconnect] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: 'cid', secret_set: true, from_env: false, redirect_uri: 'https://todo.example/api/v1/calendar-sync/google/callback' },
      'DELETE /api/v1/calendar-sync/connections/c1': null,
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner />)
    await waitFor(() => r.container.querySelector('[data-calendar-connection="c2"]') !== null)
    const card = r.container.querySelector('[data-calendar-connection="c1"]')!
    expect(card.textContent).toContain('Synced 2 min ago')
    expect(card.textContent).toContain('Tasks go to Work')
    expect(card.textContent).toContain('3 events written')
    const google = r.container.querySelector('[data-calendar-connection="c2"]')!
    expect(google.textContent).toContain('the Google or Microsoft access was removed')
    expect(button(google, 'Reconnect')).toBeDefined()
    expect(button(r.container, 'Connect Google')).toBeDefined()

    await click(r.container.querySelector('button[aria-label="Actions for Fastmail"]')!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Delete')), 'the actions menu')
    await click([...document.querySelectorAll('[role="menuitem"]')].find((e) => e.textContent?.includes('Delete'))!)
    await waitFor(() => document.body.textContent!.includes('12 events already written stay in the calendar'))
    expect(keys()).not.toContain('DELETE /api/v1/calendar-sync/connections/c1')
    await click([...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((b) => b.textContent === 'Delete')!)
    await waitFor(() => keys().includes('DELETE /api/v1/calendar-sync/connections/c1'))
    await waitFor(() => r.container.querySelector('[data-calendar-connection="c1"]') === null)
    await r.unmount()
  })

  it('connects a CalDAV account and then asks for its calendars', async () => {
    const created: CalendarConnection = { ...base, state: 'choose_calendar', target: '', last_run: null, last_success_at: null }
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'POST /api/v1/calendar-sync/connections': { connection: created },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: { ...base, state: 'pending' } },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Connect CalDAV') !== undefined)
    expect(button(r.container, 'Connect Google')).toBeUndefined()
    await click(button(r.container, 'Connect CalDAV')!)
    await waitFor(() => document.querySelector('[data-testid="caldav-connect"]') !== null)
    const form = document.querySelector('[data-testid="caldav-connect"]')!
    await type(form.querySelector('input[aria-label="Server"]')!, 'caldav.fastmail.com')
    await type(form.querySelector('input[aria-label="Username"]')!, 'me@example.com')
    await type(form.querySelector('input[aria-label="App password"]')!, 'app-pass')
    await click(button(form, 'Find calendars')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') !== null)
    expect(calls.find((c) => c.key === 'POST /api/v1/calendar-sync/connections')!.body).toEqual({ server_url: 'caldav.fastmail.com', username: 'me@example.com', password: 'app-pass' })
    const choice = document.querySelector('[data-testid="calendar-choice"]')!
    // The first writable calendar is proposed; the read-only one is never offered as the target.
    expect(choice.querySelector('[data-target-calendar]')!.textContent).toBe('Work')
    await click(choice.querySelector('[role="switch"]')!)
    await click(button(choice, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect(calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body).toEqual({ target: base.target, read: [], include_date_only: true, scope: { mode: 'all', workspaces: [], projects: [], inboxes: [] } })
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') === null)
    await r.unmount()
  })

  it('writes each project into a calendar of its own (calsync-project-calendars)', async () => {
    await db.projects.put({ id: 'p-home', name: 'Home', position: 1 } as never)
    await db.projects.put({ id: 'p-office', name: 'Office', position: 2 } as never)
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [{ ...base, state: 'choose_calendar' }] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: base },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Choose calendars') !== undefined)
    await click(button(r.container, 'Choose calendars')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') !== null)
    const choice = document.querySelector('[data-testid="calendar-choice"]')!
    expect(choice.querySelector('[data-project-calendars]')).toBeNull()
    await click(choice.querySelector<HTMLInputElement>('input[data-calendar-per-project="projects"]')!)
    await waitFor(() => choice.querySelector('[data-project-calendar="p-home"]') !== null)
    // Only the other writable calendars are offered; the read-only one never is.
    const pick = choice.querySelector<HTMLSelectElement>('[data-project-calendar="p-home"]')!
    expect([...pick.options].map((o) => o.textContent)).toEqual(['The calendar above', 'Family'])
    pick.value = 'https://caldav.fastmail.com/cal/family/'
    pick.dispatchEvent(new Event('change', { bubbles: true }))
    await click(button(choice, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect((calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body as { project_calendars: unknown }).project_calendars)
      .toEqual({ 'p-home': 'https://caldav.fastmail.com/cal/family/' })
    await r.unmount()
  })

  it('chooses a colour for a shown calendar (#2180)', async () => {
    const family = 'https://caldav.fastmail.com/cal/family/'
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [{ ...base, state: 'choose_calendar', read: [family] }] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: base },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Choose calendars') !== undefined)
    await click(button(r.container, 'Choose calendars')!)
    await waitFor(() => document.querySelector(`[data-calendar-color="${family}"]`) !== null)
    const pick = document.querySelector<HTMLSelectElement>(`[data-calendar-color="${family}"]`)!
    expect(pick.value).toBe('')
    pick.value = 'blue'
    pick.dispatchEvent(new Event('change', { bubbles: true }))
    await click(button(document.querySelector('[data-testid="calendar-choice"]')!, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect((calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body as { calendar_colors: unknown }).calendar_colors)
      .toEqual({ [family]: '#3b82f6' })
    await r.unmount()
  })

  it('turns on editing events, then letting assistants edit them (calendar-event-edits 5.5)', async () => {
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [{ ...base, state: 'choose_calendar' }] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: base },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Choose calendars') !== undefined)
    await click(button(r.container, 'Choose calendars')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') !== null)
    const choice = document.querySelector('[data-testid="calendar-choice"]')!
    // The second switch shows only while the first is on.
    expect(choice.querySelector('[data-assistant-edits]')).toBeNull()
    await click(choice.querySelector('[data-edit-events] [role="switch"]')!)
    await waitFor(() => choice.querySelector('[data-assistant-edits]') !== null)
    await click(choice.querySelector('[data-assistant-edits] [role="switch"]')!)
    await click(button(choice, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect(calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body).toMatchObject({ edit_events: true, assistant_edits: true })
    await r.unmount()
  })

  it('shows what a Google sign-in returned and cleans the address', async () => {
    window.history.replaceState(null, '', '/settings/integrations/calendar-sync?calendar-sync=denied')
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => r.container.textContent!.includes('the permission was not granted'))
    expect(window.location.search).toBe('')
    await r.unmount()
  })
})

describe('Microsoft in calendar sync (outlook-calendar-sync)', () => {
  const msClient = { client_id: 'app-id', tenant: 'common', secret_set: true, from_env: false,
    redirect_uri: 'https://todo.example/api/v1/calendar-sync/microsoft/callback', refused_at: null as number | null }

  it('offers Connect Microsoft with a client, stacked with the other ways to connect', async () => {
    const outlook: CalendarConnection = { ...base, id: 'c3', provider: 'microsoft', name: 'Outlook', server_url: 'https://graph.microsoft.com/v1.0',
      username: 'me@outlook.com', calendars: [{ url: 'AAMk-cal', name: 'Calendar', color: '', read_only: false }], target: 'AAMk-cal' }
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, microsoft: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [outlook] },
      'POST /api/v1/calendar-sync/microsoft/start': { url: 'about:blank' },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Connect Microsoft') !== undefined)
    const add = r.container.querySelector('[data-add-connection]')!
    expect([...add.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Connect CalDAV', 'Connect Google', 'Connect Microsoft'])
    expect(add.className).toContain('flex-col')
    for (const b of add.querySelectorAll('button')) expect(b.className).toContain('w-full')
    const card = r.container.querySelector('[data-calendar-connection="c3"]')!
    expect(card.textContent).toContain('Outlook · me@outlook.com')
    // No mailbox zone: times are written in UTC and the card says so.
    expect(card.querySelector('[data-calendar-utc]')!.textContent).toBe('Times in UTC: set your Outlook time zone')
    await r.unmount()
  })

  it('shows members no Microsoft button without a client, and the owner the client fields', async () => {
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, microsoft: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'GET /api/v1/settings/calendar-sync/microsoft': { ...msClient, client_id: '', secret_set: false },
      'PUT /api/v1/settings/calendar-sync/microsoft': { ...msClient, tenant: 'organizations' },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const member = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(member.container, 'Connect CalDAV') !== undefined)
    expect(button(member.container, 'Connect Microsoft')).toBeUndefined()
    expect(member.container.textContent).not.toContain('Microsoft client')
    await member.unmount()

    const r = await render(<CalendarSyncPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('Microsoft client'))
    expect(button(r.container, 'Connect Microsoft')).toBeUndefined()
    const row = [...r.container.querySelectorAll('button')].filter((b) => b.textContent === 'Set up')
    await click(row[row.length - 1])
    await waitFor(() => document.querySelector('[data-testid="microsoft-client"]') !== null)
    const form = document.querySelector('[data-testid="microsoft-client"]')!
    expect((form.querySelector('input[aria-label="Redirect address"]') as HTMLInputElement).value).toBe(msClient.redirect_uri)
    expect(form.querySelector('[data-learn-more]')).not.toBeNull()
    await type(form.querySelector('input[aria-label="Application (client) ID"]')!, 'app-id')
    await type(form.querySelector('input[aria-label="Tenant"]')!, 'contoso corp')
    await waitFor(() => (button(form, 'Save') as HTMLButtonElement).disabled)
    expect(form.textContent).toContain('Enter common, organizations, consumers')
    const tenant = form.querySelector('input[aria-label="Tenant"]') as HTMLInputElement
    tenant.value = ''
    await type(tenant, 'organizations')
    await type(form.querySelector('input[aria-label="Client secret"]')!, 's3cret')
    await click(button(form, 'Save')!)
    await waitFor(() => keys().includes('PUT /api/v1/settings/calendar-sync/microsoft'))
    expect(calls.find((c) => c.key === 'PUT /api/v1/settings/calendar-sync/microsoft')!.body).toEqual({ client_id: 'app-id', tenant: 'organizations', client_secret: 's3cret' })
    await r.unmount()
  })

  it('tells the owner Microsoft refused the secret', async () => {
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, microsoft: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'GET /api/v1/settings/calendar-sync/microsoft': { ...msClient, refused_at: NOW - 3_600_000 },
    })
    const r = await render(<CalendarSyncPanel isOwner />)
    await waitFor(() => r.container.textContent!.includes('Secret refused'))
    await click(button(r.container, 'Change')!)
    await waitFor(() => document.querySelector('[data-testid="microsoft-client"]') !== null)
    expect(document.querySelector('[data-testid="microsoft-client"]')!.textContent).toContain('Microsoft refused the client secret')
    await r.unmount()
  })

  it('shows what a Microsoft sign-in returned', async () => {
    window.history.replaceState(null, '', '/settings/integrations/calendar-sync?calendar-sync=admin_consent_required&provider=microsoft')
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, microsoft: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => r.container.textContent!.includes('administrator must approve OpenTodo'))
    expect(window.location.search).toBe('')
    await r.unmount()
  })

  it('names why Google did not connect and links to the fix (google-sync-guide)', async () => {
    window.history.replaceState(null, '', '/settings/integrations/calendar-sync?calendar-sync=caldav_api_disabled')
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => r.container.textContent!.includes('the CalDAV API is not enabled'))
    expect(r.container.querySelector('[data-learn-more][data-help-screen="calendar-sync/caldav_api_disabled"]')).not.toBeNull()
    await r.unmount()
  })

  it('says how to fix a redirect address the page is not open at', async () => {
    window.history.replaceState(null, '', '/settings/integrations/calendar-sync')
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
    })
    const fetchOk = globalThis.fetch as ReturnType<typeof vi.fn>
    const inner = fetchOk.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>
    fetchOk.mockImplementation(async (url: string, init?: RequestInit) => (String(url).includes('/google/start')
      ? new Response(JSON.stringify({ error: { code: 'base_url_mismatch', message: 'Google would return to http://x/api/v1/calendar-sync/google/callback' } }), { status: 409 })
      : inner(url, init)))
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Connect Google') !== undefined)
    await click(button(r.container, 'Connect Google')!)
    await waitFor(() => r.container.querySelector('[data-help-screen="calendar-sync/base_url_mismatch"]') !== null)
    await r.unmount()
  })

  it('says how to fix a client ID Google never issued (#3795)', async () => {
    window.history.replaceState(null, '', '/settings/integrations/calendar-sync')
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: true, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [] },
    })
    const fetchOk = globalThis.fetch as ReturnType<typeof vi.fn>
    const inner = fetchOk.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>
    fetchOk.mockImplementation(async (url: string, init?: RequestInit) => (String(url).includes('/google/start')
      ? new Response(JSON.stringify({ error: { code: 'google_client_id_invalid', message: 'not a Google client ID' } }), { status: 409 })
      : inner(url, init)))
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Connect Google') !== undefined)
    await click(button(r.container, 'Connect Google')!)
    await waitFor(() => r.container.querySelector('[data-help-screen="calendar-sync/google_client_refused"]') !== null)
    await r.unmount()
  })

  it('checks tenants and words the results', () => {
    for (const ok of ['', 'common', 'organizations', 'consumers', 'contoso.onmicrosoft.com', '72f988bf-86f1-41af-91ab-2d7cd011db47']) expect(validTenant(ok)).toBe(true)
    for (const bad of ['contoso corp', 'contoso', '../x']) expect(validTenant(bad)).toBe(false)
    expect(microsoftResultText('connected')).toBeNull()
    expect(microsoftResultText('denied')).toContain('permission was not granted')
    expect(microsoftResultText('authorization_failed')).toContain('did not complete the sign-in')
    expect(syncStateLine({ ...base, state: 'stopped', stopped_reason: 'microsoft_client_refused' }, NOW)).toContain('client secret')
    expect(syncStateLine({ ...base, state: 'stopped', stopped_reason: 'calendar_read_only' }, NOW)).toContain('can no longer be changed')
  })

  it('writes tasks into None with a read-only password and only shows calendars (calsync-read-only)', async () => {
    const family = 'https://caldav.fastmail.com/cal/family/'
    // A read-only app password: no calendar can be written, so None is proposed.
    const readOnlyCals = base.calendars.map((c) => ({ ...c, read_only: true }))
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [{ ...base, calendars: readOnlyCals, target: '', state: 'choose_calendar', read: [family] }] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: { ...base, calendars: readOnlyCals, target: '', read_only: true, read: [family], state: 'pending' } },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => button(r.container, 'Choose calendars') !== undefined)
    await click(button(r.container, 'Choose calendars')!)
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') !== null)
    const choice = document.querySelector('[data-testid="calendar-choice"]')!
    expect(choice.querySelector('[data-target-calendar]')!.textContent).toBe('None')
    expect(choice.textContent).toContain('a read-only app password is enough')
    // Nothing about writing tasks or editing events is offered.
    expect(choice.querySelector('[data-edit-events]')).toBeNull()
    expect(choice.textContent).not.toContain('Include tasks without a time')
    await click(button(choice, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect(calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body).toEqual({ read_only: true, read: [family] })
    await waitFor(() => r.container.querySelector('[data-calendar-read-only]') !== null)
    expect(r.container.querySelector('[data-calendar-read-only]')!.textContent).toBe('Only shows calendars · 1 calendar shown')
    await r.unmount()
  })

  it('keeps a read-only connection on None (calsync-read-only)', async () => {
    serve({
      'GET /api/v1/settings/calendar-sync': { enabled: true, google: false, max_connections: 3 },
      'GET /api/v1/calendar-sync/connections': { connections: [{ ...base, target: '', read_only: true }] },
      'GET /api/v1/settings/calendar-sync/google': { client_id: '', secret_set: false, from_env: false, redirect_uri: 'x' },
      'PATCH /api/v1/calendar-sync/connections/c1': { connection: { ...base, target: '', read_only: true } },
      'GET /api/v1/calendar-feeds/events': { events: [], subscriptions: [] },
    })
    const r = await render(<CalendarSyncPanel isOwner={false} />)
    await waitFor(() => r.container.querySelector('[data-calendar-read-only]') !== null)
    await click([...r.container.querySelectorAll<HTMLElement>('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Actions for'))!)
    await waitFor(() => [...document.querySelectorAll('[role="menuitem"]')].some((e) => e.textContent?.includes('Choose calendars')))
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((e) => e.textContent?.includes('Choose calendars'))!)
    await waitFor(() => document.querySelector('[data-testid="calendar-choice"]') !== null)
    const choice = document.querySelector('[data-testid="calendar-choice"]')!
    expect(choice.querySelector('[data-target-calendar]')!.textContent).toBe('None')
    await click(button(choice, 'Save')!)
    await waitFor(() => keys().includes('PATCH /api/v1/calendar-sync/connections/c1'))
    expect(calls.find((c) => c.key === 'PATCH /api/v1/calendar-sync/connections/c1')!.body).toEqual({ read_only: true, read: [] })
    await r.unmount()
  })

  it('explains a refused write and offers Reconnect (issue 3043)', () => {
    const c = { ...base, state: 'reconnect' as const, stopped_reason: 'write_refused' }
    expect(syncStateLine(c, NOW)).toContain('can only read')
    expect(syncStateLine(c, NOW)).not.toContain('write_refused')
  })
})

describe('calendar sync texts', () => {
  it('links only to sections the guide has', async () => {
    const { bundle } = await loadHelp()
    for (const { helpScreen: screen } of Object.values(GOOGLE_HELP)) expect(bundle.screens[screen], screen).toMatchObject({ page: 'calendar-sync' })
  })

  it('words the states and the Google results', () => {
    expect(syncStateLine({ ...base, state: 'choose_calendar' }, NOW)).toBe('Choose the calendar to write tasks into.')
    expect(syncStateLine({ ...base, state: 'failed', last_error: 'timeout' }, NOW)).toBe('The calendar server did not answer in time. · last success 2 min ago')
    expect(syncStateLine({ ...base, state: 'stopped', stopped_reason: 'calendar_missing' }, NOW)).toContain('no longer exists')
    expect(googleResultText('connected')).toBeNull()
    expect(googleResultText('invalid_state')).toContain('sign-in expired')
    for (const result of ['authorization_failed', 'redirect_uri_mismatch', 'google_client_refused', 'scope_not_granted', 'caldav_api_disabled']) {
      expect(googleResultText(result)).not.toContain('Error:')
      expect(GOOGLE_HELP[result]).toBeTruthy()
    }
  })
})
