// @vitest-environment happy-dom
// Today's tracked total on a phone (OpenSpec change statistics-time-entries, task 4.3,
// design D7 and D9): the phone screens draw the shared header's lead line, so the link
// is there with no phone code; a tap opens Statistics on Today, its entries under the
// tiles, and Back returns to Today. At 390 px, through the whole shell.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { logicalToday } from '../../lib/dates'
import { setCurrentUserId } from '../../lib/sharing'
import { logTime } from '../../lib/timeEntries'
import { createTask } from '../../lib/ops'
import type { User } from '../../lib/types'
import { click, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { navigate } from '../router'
import { Shell } from '../Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia
// Noon, so the entry 20 minutes back is on the same day whenever the suite runs.
const NOON = new Date('2026-06-15T12:00:00Z')

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOON)
  await db.delete()
  await db.open()
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width') ? minWidthPx(q) <= 390 : q.includes('coarse'), media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals(); vi.useRealTimers() })

describe('Today header link on a phone', () => {
  it('a tap on the tracked total opens Statistics on Today with the day\'s entries; Back returns to Today', async () => {
    await setCurrentUserId(user.id)
    const today = logicalToday()
    const a = await createTask({ title: 'Write the report', due: { date: today }, estimate_minutes: 120 })
    await logTime(a, Date.now() - 20 * 60_000, Date.now() - 2 * 60_000, 'first draft')
    navigate({ view: 'today' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const link = () => document.querySelector<HTMLAnchorElement>('[data-phone-screen="list"] [data-phone-head] [data-phone-summary] [data-tracked-link]')
    await waitFor(() => !!link(), 'the link in the phone lead line')
    expect(link()!.textContent).toBe('18m tracked')
    expect(link()!.getAttribute('href')).toBe('/stats?period=today')
    // Its 44 px box on touch is not clipped: no ancestor truncates or hides overflow.
    for (let el: HTMLElement | null = link()!.parentElement; el && el !== document.body; el = el.parentElement) {
      expect(el.className.toString().split(/\s+/)).not.toContain('truncate')
      if (el.closest('[data-phone-head]') === el) break
    }
    await click(link()!)
    await waitFor(() => !!document.querySelector('[data-stats-page] [data-panel="entries"] [data-entry-id]'), 'Statistics on Today with its entries')
    expect(location.pathname + location.search).toBe('/stats?period=today')
    expect(document.querySelector('[data-period-chooser]')!.textContent).toContain('Today')
    expect(document.querySelector('[data-panel="entries"]')!.textContent).toContain('Write the report')
    history.back()
    await waitFor(() => location.pathname === '/today' && !!link(), 'back on Today')
    await r.unmount()
  })
})
