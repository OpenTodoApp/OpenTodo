// @vitest-environment happy-dom
// "Day totals in Week": off by default, the Week heads name the day only; on, each
// shows the Plan's figure and capacity bar.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GRID_PREFS_META_KEY } from '../lib/calendar'
import { db, setMeta } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'

const DAY = '2026-10-14'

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

const head = (root: ParentNode) => root.querySelector<HTMLElement>(`[data-day-header="${DAY}"]`)

describe('Day totals in Week', () => {
  it('is off by default', async () => {
    await createTask({ title: 'Write report', due: { date: DAY }, estimate_minutes: 195 })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.textContent?.includes('Write report') ?? false, 'the task')
    expect(r.container.querySelector('[data-capacity]')).toBeNull()
    expect(r.container.querySelector('[data-plan-capacity]')).toBeNull()
    await r.unmount()
  })

  it('shows planned time against the day length, with a bar', async () => {
    await setMeta(GRID_PREFS_META_KEY, { dayLength: 600, weekCapacity: true })
    await createTask({ title: 'Write report', due: { date: DAY }, estimate_minutes: 195 })
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => head(r.container)?.querySelector('[data-capacity]')?.textContent === '3h 15m / 10h', 'the figure')
    expect(head(r.container)!.querySelector('[data-plan-capacity] [data-segment="tasks"]')).not.toBeNull()
    await r.unmount()
  })
})
