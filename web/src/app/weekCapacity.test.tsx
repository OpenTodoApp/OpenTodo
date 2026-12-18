// @vitest-environment happy-dom
// The Week's heads show the Day view's capacity line (OpenSpec change week-day-totals).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GRID_PREFS_META_KEY } from '../lib/calendar'
import { db, setMeta } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'

const DAY = '2026-10-14'
const EMPTY = '2026-10-15'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const line = (root: ParentNode, date: string) => root.querySelector<HTMLElement>(`[data-day-header="${date}"] [data-capacity]`)

describe('hours in the Week heads', () => {
  it('shows planned hours against the day length, and nothing on an empty day', async () => {
    await setMeta(GRID_PREFS_META_KEY, { dayLength: 600 })
    await createTask({ title: 'Write report', due: { date: DAY }, estimate_minutes: 435 })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => line(r.container, DAY)?.textContent === '7h 15m / 10h', 'the figure')
    expect(line(r.container, EMPTY)).toBeNull()
    await r.unmount()
  })

  it('marks a day over capacity as the Day view does', async () => {
    await createTask({ title: 'Deep work', due: { date: DAY }, estimate_minutes: 540 })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => line(r.container, DAY)?.hasAttribute('data-over') ?? false, 'over')
    expect(line(r.container, DAY)!.className).toContain('text-danger')
    await r.unmount()
  })
})
