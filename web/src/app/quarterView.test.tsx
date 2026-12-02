// @vitest-environment happy-dom
// The Quarter view (OpenSpec change quarter-view-and-plan-spans, tasks 2.1-2.3): the
// route and the remembered mode, the three months of a calendar quarter with their
// density marks, the switch's order and a step to the next quarter.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { resetTaskPage } from './taskPage.testkit'
import { navigate, parseRoute, routePath, useRoute } from './router'
import QuarterView from './QuarterView'
import { readCalendarMode } from '../lib/calendarMode'
import { SHORTCUTS } from '../lib/shortcuts'

beforeEach(async () => {
  resetTaskPage()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 18, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  navigate({ view: 'quarter' }, { replace: true })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** The Quarter at the current address, following navigation (the Shell's part). */
function Routed() {
  const r = useRoute()
  return r.view === 'quarter' ? <QuarterView date={r.date} /> : <p data-left={routePath(r)} />
}

const day = (root: ParentNode, d: string) => root.querySelector<HTMLElement>(`[data-year-day="${d}"]`)

describe('quarter route', () => {
  it('parses /quarter with an optional date, is remembered for /calendar and has g q', async () => {
    expect(parseRoute('/quarter/2026-11-18')).toEqual({ view: 'quarter', date: '2026-11-18' })
    expect(parseRoute('/quarter')).toEqual({ view: 'quarter' })
    expect(routePath({ view: 'quarter', date: '2026-11-18' })).toBe('/quarter/2026-11-18')
    expect(SHORTCUTS.find((s) => s.id === 'go.quarter')!.keys).toEqual(['g q'])
    const r = await render(<Routed />)
    await waitFor(() => readCalendarMode() === 'quarter', 'the remembered mode')
    expect(parseRoute('/calendar')).toEqual({ view: 'quarter' })
    await r.unmount()
  })
})

describe('quarter grid', () => {
  it('shows the three months of the quarter with a mark per planned thing', async () => {
    await createTask({ title: 'One', due: { date: '2026-11-03' } })
    await createTask({ title: 'Two', due: { date: '2026-11-03' } })
    const r = await render(<Routed />)
    await waitFor(() => day(r.container, '2026-11-03')?.getAttribute('data-count') === '2', 'the marks')
    expect([...day(r.container, '2026-11-03')!.querySelectorAll('[data-quarter-mark]')].map((m) => `${m.getAttribute('data-quarter-mark')} ${m.textContent}`).sort()).toEqual(['task One', 'task Two'])
    expect(r.container.querySelectorAll('[data-year-cells]')).toHaveLength(3)
    expect([...r.container.querySelectorAll('[data-year-month]')].map((m) => m.getAttribute('data-year-month'))).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(r.container.querySelector('[data-calendar-page="quarter"]')).toBeTruthy()
    expect(r.container.querySelector('h1')!.textContent).toContain('Q4 2026')
    expect(day(r.container, '2026-10-01')?.getAttribute('data-count')).toBe('0')
    expect(day(r.container, '2026-10-01')!.querySelector('[data-quarter-mark]')).toBeNull()
    await r.unmount()
  })

  it('A day\'s marks: three marks, the projection dashed, then +N; the three months share a week count', async () => {
    for (const title of ['A', 'B', 'C', 'D']) await createTask({ title, due: { date: '2026-11-26' } })
    await createTask({ title: 'Water', due: { date: '2026-11-19' }, recurrence: 'every thursday' })
    const r = await render(<Routed />)
    await waitFor(() => day(r.container, '2026-11-26')?.getAttribute('data-count') === '5', 'the counts')
    const cell = day(r.container, '2026-11-26')!
    expect(cell.querySelectorAll('[data-quarter-mark="task"]')).toHaveLength(3)
    expect(cell.querySelector('[data-quarter-more]')!.textContent).toBe('+2')
    expect(cell.querySelector('.sr-only')!.textContent).toBe('November 26, 5 tasks')
    // The weekly task's own day is a task; its projected occurrences are dashed marks of their own.
    expect(day(r.container, '2026-11-19')!.querySelector('[data-quarter-mark]')!.getAttribute('data-quarter-mark')).toBe('task')
    expect(day(r.container, '2026-12-03')!.querySelector('[data-quarter-mark]')!.getAttribute('data-quarter-mark')).toBe('projected')
    // November 2026 takes six weeks from a Monday and five from a Sunday: the three blocks take the same row count either way.
    const rows = [...r.container.querySelectorAll('[data-quarter-cells]')].map((g) => g.querySelectorAll('[role="row"]').length)
    expect(new Set(rows).size).toBe(1)
    await r.unmount()
  })

  it('opens the calendar quarter of an anchor near a boundary', async () => {
    const r = await render(<QuarterView date="2027-01-31" />)
    await waitFor(() => !!r.container.querySelector('[data-year-cells]'))
    expect(r.container.querySelector('h1')!.textContent).toContain('Q1 2027')
    expect([...r.container.querySelectorAll('[data-year-month]')].map((m) => m.getAttribute('data-year-month'))).toEqual(['2027-01', '2027-02', '2027-03'])
    await r.unmount()
  })

  it('sits between Month and Plan in the range switch, and steps a quarter keeping the day', async () => {
    const r = await render(<Routed />)
    const sw = r.container.querySelector('[role="group"][aria-label="Calendar range"]')!
    expect([...sw.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Day', 'Week', 'Month', 'Quarter', 'Plan', 'Year'])
    expect(sw.querySelector('[aria-pressed="true"]')!.textContent).toBe('Quarter')
    await click(r.container.querySelector('[data-page-header] button[aria-label="Next quarter"]')!)
    await waitFor(() => r.container.querySelector('h1')!.textContent?.includes('Q1 2027'), 'the next quarter')
    expect(day(r.container, '2027-02-18')?.getAttribute('aria-selected')).toBe('true')
    await r.unmount()
  })
})
