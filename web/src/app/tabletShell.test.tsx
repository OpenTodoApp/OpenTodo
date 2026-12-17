// @vitest-environment happy-dom
// The touch tablet (OpenSpec change calm-mobile, "Tablet bar and panel"): from 768 px to
// below 1280 px on a touch screen, a floating rail instead of the sidebar column, the
// sidebar as a drawer from its menu, and a task in a floating panel that a tap outside closes.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { logicalToday } from '../lib/dates'
import type { User } from '../lib/types'
import { click, minWidthPx, render, waitFor } from '../ui/test-utils'
import { openTaskPanel, panelTaskId, resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { pushOverlay } from '../ui/overlay/stack'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
let width = 1180
let height = 820
let coarse = true
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  width = 1180
  height = 820
  coarse = true
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*coarse/.test(q) ? coarse : /pointer:\s*fine/.test(q) ? !coarse : q.includes('min-width') ? minWidthPx(q) <= width : q.includes('min-height') ? minWidthPx(q.replace('height', 'width')) <= height : false,
    media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

const rail = () => document.querySelector('[data-tablet-rail]')

describe('the touch tablet', () => {
  it('shows the rail with the four destinations, and the sidebar only as a drawer from its menu', async () => {
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!rail(), 'the rail')
    expect([...rail()!.querySelectorAll('[data-rail-tab]')].map((el) => el.getAttribute('data-rail-tab'))).toEqual(['inbox', 'today', 'upcoming', 'projects'])
    expect(rail()!.querySelector('[data-rail-tab="today"]')!.getAttribute('aria-current')).toBe('page')
    const aside = document.querySelector('aside[data-sidebar]')!
    expect(aside.getAttribute('aria-hidden')).toBe('true')
    await click(rail()!.querySelector<HTMLElement>('[data-rail-menu]')!)
    await waitFor(() => aside.getAttribute('aria-hidden') === null, 'the drawer open')
    await r.unmount()
  })

  it('opens a task in a floating panel that a tap outside closes', async () => {
    const id = await createTask({ title: 'Renew passport', due: { date: logicalToday() } })
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!rail(), 'the rail')
    openTaskPanel(id)
    await waitFor(() => !!document.querySelector(`[data-detail-for="${id}"][data-floating]`), 'the floating panel')
    await click(document.querySelector<HTMLElement>('[data-panel-scrim]')!)
    await waitFor(() => panelTaskId() === null, 'the panel closed')
    await r.unmount()
  })

  it('keeps the panel open when a tap outside only closes a picker opened from it', async () => {
    const id = await createTask({ title: 'Renew passport', due: { date: logicalToday() } })
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!rail(), 'the rail')
    openTaskPanel(id)
    await waitFor(() => !!document.querySelector(`[data-detail-for="${id}"][data-floating]`), 'the floating panel')
    // A picker open at the press closes on it, as Popover does; the click then lands on the scrim.
    const picker = pushOverlay(() => {})
    const scrim = document.querySelector<HTMLElement>('[data-panel-scrim]')!
    window.dispatchEvent(new Event('pointerdown'))
    picker.pop()
    scrim.click()
    expect(panelTaskId()).toBe(id)
    window.dispatchEvent(new Event('pointerdown'))
    scrim.click()
    await waitFor(() => panelTaskId() === null, 'the panel closed')
    await r.unmount()
  })

  it('keeps the sidebar column on a phone held sideways, where the rail would reach the safe areas', async () => {
    width = 844
    height = 390
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]'), 'the shell')
    expect(rail()).toBeNull()
    await r.unmount()
  })

  it('keeps the sidebar column with a mouse at the same width', async () => {
    coarse = false
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('aside[data-sidebar]'), 'the shell')
    expect(rail()).toBeNull()
    expect(document.querySelector('aside[data-sidebar]')!.getAttribute('aria-hidden')).toBeNull()
    await r.unmount()
  })
})
