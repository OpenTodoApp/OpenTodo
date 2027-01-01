// @vitest-environment happy-dom
// The tab bar's places (OpenSpec change tab-bar-places): the bar, the drawer and
// Settings → Appearance → Layout → Tab bar on a 390 px phone.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { createView, deleteView } from '../lib/views'
import type { User } from '../lib/types'
import { click, minWidthPx, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate, parseRoute } from './router'
import { Shell } from './Shell'
import { Sidebar } from './Sidebar'
import { TabBarView } from './TabBarSettings'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*fine/.test(q) ? false : /pointer:\s*coarse/.test(q) ? true : minWidthPx(q) <= 390,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  navigate({ view: 'inbox' })
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

const store = (value: string) => applyOps([{ id: `o${Math.random()}`, entity: 'user_prefs', entityId: 'me', field: 'tab_bar', value, ts: Date.now(), device: 'laptop' }] as never)
const tabs = () => [...document.querySelectorAll('[data-tab]')].map((t) => t.getAttribute('data-tab')).join()
const tab = (id: string) => document.querySelector<HTMLButtonElement>(`[data-tab="${id}"]`)!

describe('the chosen places', () => {
  it('draws Calendar and a saved view, opens them and marks them current', async () => {
    const v = await createView({ name: 'Next few days', query: 'today | overdue' })
    await store(`inbox,today,calendar,view:${v}`)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => tabs() === `inbox,today,calendar,view:${v}`, 'the chosen places')
    expect(tab(`view:${v}`).textContent).toBe('Next few days')
    await click(tab('calendar'))
    await waitFor(() => ['day', 'week', 'month', 'quarter', 'plan'].includes(parseRoute(location.pathname).view), 'the calendar')
    await waitFor(() => tab('calendar').getAttribute('aria-current') === 'page', 'Calendar current')
    await click(tab(`view:${v}`))
    await waitFor(() => location.pathname === `/views/${v}`, 'the view')
    await waitFor(() => tab(`view:${v}`).getAttribute('aria-current') === 'page', 'the view current')
    await r.unmount()
  })

  it('a Search tab opens the search palette and stays unmarked (#3763)', async () => {
    await store('inbox,today,upcoming,search')
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => tabs() === 'inbox,today,upcoming,search', 'the chosen places')
    expect(tab('search').textContent).toBe('Search')
    expect(tab('search').getAttribute('aria-current')).toBeNull()
    await click(tab('search'))
    await waitFor(() => !!document.querySelector('[role="dialog"] input'), 'the search palette')
    expect(parseRoute(location.pathname).view).toBe('inbox')
    await r.unmount()
  })

  it('a deleted view falls back to the first default place the bar lacks', async () => {
    const v = await createView({ name: 'Soon', query: 'today | overdue' })
    await store(`inbox,today,calendar,view:${v}`)
    await deleteView(v)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => tabs() === 'inbox,today,calendar,upcoming', 'the fallback')
    await r.unmount()
  })

  it('the drawer leaves out the places the bar holds and lists the ones it lacks', async () => {
    await store('inbox,today,calendar,projects')
    const r = await render(<Sidebar route={{ view: 'inbox' }} user={user} />)
    const primary = () => [...document.querySelectorAll('nav[data-sidebar-primary] [data-sidebar-item]')].map((b) => (b.textContent ?? '').split(',')[0])
    await waitFor(() => primary().includes('Upcoming'), 'Upcoming in the drawer')
    expect(primary()).toEqual(['Upcoming', 'Anytime', 'Views'])
    await r.unmount()
  })
})

describe('Settings → Tab bar', () => {
  it('a select per place swaps places, the menu moves them, Reset shows once chosen', async () => {
    const changes: string[][] = []
    const places = [
      { id: 'inbox', label: 'Inbox', icon: 'inbox' }, { id: 'today', label: 'Today', icon: 'sun' },
      { id: 'upcoming', label: 'Upcoming', icon: 'calendar-days' }, { id: 'projects', label: 'Projects', icon: 'folder' },
    ] as const
    const options = [...places.map((p) => ({ id: p.id, label: p.label, group: 'place' as const })), { id: 'calendar' as const, label: 'Calendar', group: 'place' as const }, { id: 'view:v1' as const, label: 'Soon', group: 'view' as const }]
    const r = await render(<TabBarView places={[...places]} options={options} chosen={false} onChange={(p) => changes.push(p)} onReset={() => {}} />)
    const selects = document.querySelectorAll<HTMLSelectElement>('[data-tab-bar-select]')
    expect(selects.length).toBe(4)
    expect(document.querySelector('[data-tab-bar-reset]')).toBeNull()
    expect(selects[3]!.querySelector('optgroup')?.getAttribute('label')).toBe('Saved views')
    selects[0]!.value = 'projects'
    selects[0]!.dispatchEvent(new Event('change', { bubbles: true }))
    expect(changes.at(-1)).toEqual(['projects', 'today', 'upcoming', 'inbox'])
    selects[2]!.value = 'view:v1'
    selects[2]!.dispatchEvent(new Event('change', { bubbles: true }))
    expect(changes.at(-1)).toEqual(['inbox', 'today', 'view:v1', 'projects'])
    await r.unmount()
    const r2 = await render(<TabBarView places={[...places]} options={options} chosen onChange={() => {}} onReset={() => {}} />)
    expect(document.querySelector('[data-tab-bar-reset]')).not.toBeNull()
    await r2.unmount()
  })
})
