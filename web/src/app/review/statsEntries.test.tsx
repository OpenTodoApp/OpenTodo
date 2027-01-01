// @vitest-environment happy-dom
// The time entries list and the Today period in Statistics (OpenSpec change
// statistics-time-entries, tasks 1.2, 1.4, 2.3 to 2.6, 3.2 to 3.4, 4.2): the period's
// own entries newest first under the tiles, a running entry counting up, the cap and
// Show more, a row opening its task with Time entries open (task-panel-timeline D4) and the way back, Today's tiles and
// Keeping up, the export of today, and `/stats?period=` without remembering it.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import { logTime, toggleTracking, updateTimeEntry } from '../../lib/timeEntries'
import { BOM } from '../../lib/time'
import type { TimeEntry } from '../../lib/types'
import { click, render, spokenText, visibleText, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate, useRoute } from '../router'
import { openedTask, resetTaskPage, TaskPageHost } from '../taskPage.testkit'
import { readTimelineFilter } from '../task-detail/TaskTimeline'
import { currentAddress, settleTrail } from '../taskTrail'
import { useEffect } from 'react'
import { ENTRIES_FIRST, StatsContent, StatsView } from './StatsView'

const NOW = new Date(2026, 9, 14, 14, 30) // Wednesday 14 October 2026, 14:30
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m).getTime()
let fetchSpy: ReturnType<typeof vi.fn>
beforeEach(async () => {
  resetTaskPage()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  fetchSpy = vi.fn(async () => new Response('{}', { status: 404 }))
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const rows = (root: ParentNode) => [...root.querySelectorAll<HTMLAnchorElement>('[data-panel="entries"] [data-entry-id]')]
const lines = (root: ParentNode) => rows(root).map((a) => [a.querySelector('[data-entry-title]')!.textContent, visibleText(a.querySelector('[data-entry-span]')!), a.querySelector('[data-entry-duration]')!.textContent, a.querySelector('[data-entry-note]')?.textContent ?? ''].join(' | '))
const tile = (root: ParentNode, k: string) => root.querySelector(`[data-tile="${k}"] [data-tile-value]`)?.textContent ?? ''

/** Statistics where the shell would render it, beside the task page, settling the trail on each route as the shell does. */
function Host() {
  const route = useRoute()
  useEffect(() => { settleTrail(currentAddress()) }, [route])
  return <>{route.view === 'stats' && <StatsView />}<TaskPageHost userId="u1" /></>
}

async function seedToday() {
  const report = await createTask({ title: 'Write the report' })
  const call = await createTask({ title: 'Call Mara' })
  const first = await logTime(report, at(14, 9), at(14, 10, 15), 'first draft')
  await toggleTracking(call, { now: at(14, 14, 5) })
  return { report, call, first }
}


/** The period the header's button shows (header-diet: one menu button). */
const chosen = (root: ParentNode) => root.querySelector('[data-period-chooser]')?.getAttribute('data-period-chooser')

describe('Statistics: time entries', () => {
  it('groups by task and by top-level task, remembered on the device (#4244)', async () => {
    const trip = await createTask({ title: 'Plan the trip' })
    const book = await createTask({ title: 'Book the train', parent_id: trip })
    await logTime(trip, at(14, 9), at(14, 10))
    await logTime(book, at(14, 10), at(14, 10, 20))
    await logTime(book, at(14, 11), at(14, 11, 10))
    localStorage.setItem('ot.stats.period', 'today')
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 3, 'three entries')
    const seg = (id: string) => r.container.querySelector<HTMLElement>(`[data-entries-by] [data-segment="${id}"]`)!
    const groups = () => [...r.container.querySelectorAll('[data-entry-group]')].map((a) => `${a.querySelector('[data-group-duration]')!.textContent} ${a.querySelector('[data-group-meta]')!.textContent}`)
    await click(seg('task'))
    await waitFor(() => groups().length === 2, 'two tasks')
    expect(groups()).toEqual(['1h 1 entry', '30m 2 entries'])
    await click(seg('parent'))
    await waitFor(() => groups().length === 1, 'one top-level task')
    expect(groups()).toEqual(['1h 30m 3 entries, with subtasks'])
    expect(localStorage.getItem('ot.stats.entries-by')).toBe('parent')
    await r.unmount()
  })

  it("Today's entries: newest first, the running one reading now, no day; only the user's own; no request; axe", async () => {
    const { report } = await seedToday()
    await logTime(report, at(13, 9), at(13, 10)) // yesterday: not in Today
    await db.timeEntries.put({ id: 'other', task_id: report, user_id: 'u2', started_at: at(14, 11), ended_at: at(14, 11, 30), note: '', device_id: 'd2', created_at: at(14, 11), deleted_at: null } as TimeEntry)
    localStorage.setItem('ot.stats.period', 'today')
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 2, 'two rows')
    expect(lines(r.container)).toEqual(['Call Mara | 14:05–now | 25m | ', 'Write the report | 09:00–10:15 | 1h 15m | first draft'])
    // The visible text is the name, with hidden separators and "running" in words (WCAG 2.5.3).
    expect(rows(r.container)[0].hasAttribute('aria-label')).toBe(false)
    expect(spokenText(rows(r.container)[0])).toBe('Call Mara, 25m, 14:05–now, running')
    expect(spokenText(rows(r.container)[1])).toBe('Write the report, 1h 15m, 09:00–10:15, first draft')
    expect(rows(r.container)[0].hasAttribute('aria-live')).toBe(false)
    expect(tile(r.container, 'tracked')).toBe('1h 40m')
    // Under the tiles, before the chart panels.
    const list = r.container.querySelector('[data-panel="entries"]')!
    expect(r.container.querySelector('[data-testid="stats-tiles"]')!.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(list.compareDocumentPosition(r.container.querySelector('[data-testid="stats-panels"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(fetchSpy).not.toHaveBeenCalled()
    const axe = (await import('axe-core')).default
    const res = await axe.run(r.container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(res.violations.map((v) => v.id)).toEqual([])
    await r.unmount()
  })

  it('A running entry counts up a minute later: the row reads from the ticking now', async () => {
    await seedToday()
    const tasks = await db.tasks.toArray()
    const entries = await db.timeEntries.toArray()
    const props = { tasks, projects: [], memberships: [], me: 'u1', today: '2026-10-14', weekStart: 1, period: 'today' as const, entries }
    const r = await render(<StatsContent {...props} now={NOW.getTime()} />)
    expect(rows(r.container)[0].querySelector('[data-entry-duration]')!.textContent).toBe('25m')
    await r.rerender(<StatsContent {...props} now={NOW.getTime() + 60_000} />)
    expect(rows(r.container)[0].querySelector('[data-entry-duration]')!.textContent).toBe('26m')
    expect(r.container.querySelector('[data-tile="tracked"] [data-tile-value]')!.textContent).toBe('1h 41m')
    await r.unmount()
  })

  it('This week shows the day in each row; an entry across midnight belongs to the day it started', async () => {
    const id = await createTask({ title: 'Late call' })
    await logTime(id, at(12, 23, 30), at(13, 0, 30))
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 1)
    expect(lines(r.container)).toEqual(['Late call | 12 Oct · 23:30–00:30 | 1h | '])
    await r.unmount()
  })

  it('The first day of a longer period still shows the day; Today\'s footer names one date', async () => {
    vi.setSystemTime(new Date(2026, 9, 12, 14, 30)) // Monday, the week's first day
    const id = await createTask({ title: 'Plan the week' })
    await logTime(id, at(12, 9), at(12, 10))
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 1)
    expect(lines(r.container)).toEqual(['Plan the week | 12 Oct · 09:00–10:00 | 1h | '])
    // One day of the week so far: one date here too.
    expect(r.container.querySelector('[data-testid="stats-local"]')!.textContent).toMatch(/^Mon 12 Oct\. Computed/)
    await r.unmount()
    localStorage.setItem('ot.stats.period', 'today')
    const t2 = await render(<StatsView />)
    await waitFor(() => rows(t2.container).length === 1)
    expect(lines(t2.container)).toEqual(['Plan the week | 09:00–10:00 | 1h | '])
    const footer = t2.container.querySelector('[data-testid="stats-local"]')!.textContent!
    expect(footer).not.toContain(' – ')
    expect(footer).toContain('. Computed on this device')
    await t2.unmount()
  })

  it('An untitled task reads Untitled', async () => {
    const id = await createTask({ title: '' })
    await logTime(id, at(14, 9), at(14, 10))
    localStorage.setItem('ot.stats.period', 'today')
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 1)
    expect(lines(r.container)[0]).toMatch(/^Untitled \|/)
    expect(spokenText(rows(r.container)[0])).toMatch(/^Untitled, /)
    await r.unmount()
  })

  it('Nothing tracked in the period: no panel, the Tracked tile reads 0m', async () => {
    const id = await createTask({ title: 'Old' })
    await logTime(id, at(5, 9), at(5, 10)) // last week
    const r = await render(<StatsView />)
    await waitFor(() => tile(r.container, 'tracked') === '0m')
    expect(r.container.querySelector('[data-panel="entries"]')).toBeNull()
    await r.unmount()
  })

  it('A long period: the ten newest first, then Show 50 more; a period change starts over', async () => {
    localStorage.setItem('ot.stats.period', 'this-month')
    const id = await createTask({ title: 'Support' })
    for (let i = 0; i < 70; i++) await db.timeEntries.put({ id: `e${String(i).padStart(3, '0')}`, task_id: id, user_id: 'u1', started_at: at(1 + (i % 13), 8) + i * 60_000, ended_at: at(1 + (i % 13), 8) + i * 60_000 + 30_000, note: '', device_id: 'd', created_at: 0, deleted_at: null } as TimeEntry)
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === ENTRIES_FIRST, 'ten rows')
    const more = () => r.container.querySelector<HTMLElement>('[data-entries-more]')
    expect(more()!.textContent).toBe('Show 50 more')
    const starts = rows(r.container).map((a) => a.dataset.entryId)
    expect(starts[0]).toBe('e064') // day 13, the newest start
    const button = more()
    await click(more()!)
    await waitFor(() => rows(r.container).length === 60)
    expect(more()).toBe(button)
    // Focus moves to the first row the step added.
    await waitFor(() => document.activeElement === rows(r.container)[10], 'focus on row 11')
    expect(more()!.textContent).toBe('Show 10 more')
    await click(more()!)
    await waitFor(() => rows(r.container).length === 70)
    // The last step removes the button: focus is on the first added row, not on the page.
    expect(more()).toBeNull()
    await waitFor(() => document.activeElement === rows(r.container)[60], 'focus on row 61')
    await r.unmount()
  })

  it('A row opens its task with Time entries open; an edit there shows in the list; going back focuses the row on the same period', async () => {
    const { first } = await seedToday()
    navigate({ view: 'stats', period: 'today' })
    const r = await render(<Host />)
    await waitFor(() => rows(r.container).length === 2)
    const row = rows(r.container)[1]
    expect(row.getAttribute('href')).toMatch(/^\/task\//)
    await click(row)
    await waitFor(() => !!document.querySelector('[data-task-dialog="time"] [data-time-tab]'), 'Time entries')
    expect(openedTask()).toBe(row.dataset.taskId)
    // For this open only: the remembered filter stays the user's own.
    expect(readTimelineFilter()).toBe('all')
    // Offline edit through Time entries' own write.
    await updateTimeEntry(first, { ended_at: at(14, 10, 30) })
    history.back()
    await waitFor(() => location.pathname === '/stats' && rows(r.container).length === 2, 'back on Statistics')
    expect(location.search).toBe('?period=today')
    await waitFor(() => rows(r.container)[1].querySelector('[data-entry-duration]')!.textContent === '1h 30m', 'the edit')
    await waitFor(() => document.activeElement === rows(r.container)[1], 'focus on the row')
    expect(fetchSpy).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('Leaving the task some other way and coming back opens as usual: the heading focused, ten rows', async () => {
    const { report } = await seedToday()
    for (let i = 0; i < 12; i++) await logTime(report, at(14, 6, i * 2), at(14, 6, i * 2 + 1))
    navigate({ view: 'stats', period: 'today' })
    const r = await render(<Host />)
    await waitFor(() => rows(r.container).length === ENTRIES_FIRST, 'first ten')
    await click(r.container.querySelector<HTMLElement>('[data-entries-more]')!)
    await waitFor(() => rows(r.container).length === 14, 'all fourteen')
    await click(rows(r.container)[12])
    await waitFor(() => !!document.querySelector('[data-task-dialog="time"] [data-time-tab]'), 'Time entries')
    // Away to the Inbox, then Statistics on Today again from a link.
    navigate({ view: 'inbox' })
    await waitFor(() => location.pathname === '/', 'the inbox')
    navigate({ view: 'stats', period: 'today' })
    await waitFor(() => rows(r.container).length === ENTRIES_FIRST, 'ten rows')
    await waitFor(() => document.activeElement === r.container.querySelector('h1'), 'the heading focused')
    await r.unmount()
  })

  it('A modified click is left to the browser (a new tab)', async () => {
    await seedToday()
    navigate({ view: 'stats', period: 'today' })
    const r = await render(<Host />)
    await waitFor(() => rows(r.container).length === 2)
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    rows(r.container)[0].dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(false)
    // The app did not navigate: its route is still Statistics, and no task page is shown.
    expect(r.container.querySelector('[data-stats-page]')).not.toBeNull()
    expect(document.querySelector('[data-task-dialog="time"] [data-time-tab]')).toBeNull()
    await r.unmount()
  })
})

describe('Statistics: Today and the address', () => {
  it('Today against yesterday; Keeping up as one sentence', async () => {
    for (const [title, d] of [['A', 13], ['B', 13], ['C', 13], ['D', 14], ['E', 14]] as const) {
      const id = await createTask({ title })
      await db.tasks.update(id, { completed_at: at(d, 10), created_at: at(1, 9) })
    }
    await db.tasks.update((await createTask({ title: 'New' })), { created_at: at(14, 9) })
    localStorage.setItem('ot.stats.period', 'today')
    const r = await render(<StatsView />)
    await waitFor(() => tile(r.container, 'done') === '2')
    expect(r.container.querySelector('[data-tile="done"] [data-tile-change]')!.textContent).toContain('−33 % vs yesterday')
    expect(r.container.querySelector('[data-tile="done"] [data-tile-change]')!.getAttribute('data-tile-change')).toBe('down')
    const keeping = r.container.querySelector('[data-panel="keeping-up"]')!
    expect(keeping.textContent).toContain('2 completed and 1 created today.')
    expect(keeping.querySelector('svg, table')).toBeNull()
    await r.unmount()
  })

  it('/stats?period=today shows Today without remembering it; a choice is remembered and drops it from the address', async () => {
    localStorage.setItem('ot.stats.period', 'this-month')
    navigate({ view: 'stats', period: 'today' })
    const r = await render(<Host />)
    await waitFor(() => chosen(r.container) === 'today')
    expect(localStorage.getItem('ot.stats.period')).toBe('this-month')
    await click(r.container.querySelector<HTMLElement>('[data-period-chooser]')!)
    await waitFor(() => !!document.querySelector('[role="menuitemradio"][data-period="this-week"]'), 'the periods')
    await click(document.querySelector<HTMLElement>('[role="menuitemradio"][data-period="this-week"]')!)
    await waitFor(() => location.search === '' && location.pathname === '/stats', 'the address without a period')
    expect(localStorage.getItem('ot.stats.period')).toBe('this-week')
    expect(chosen(r.container)).toBe('this-week')
    await r.unmount()
  })

  it('An unknown period opens the remembered one', async () => {
    localStorage.setItem('ot.stats.period', 'this-year')
    history.replaceState(null, '', '/stats?period=fortnight')
    navigate({ view: 'stats' }, { replace: true })
    const r = await render(<StatsView />)
    await waitFor(() => chosen(r.container) === 'this-year')
    await r.unmount()
  })

  it('Export today: today\'s entries, the running one without an end, and no request', async () => {
    await seedToday()
    const old = await createProject({ name: 'Old' })
    await logTime(await createTask({ title: 'Yesterday', project_id: old }), at(13, 9), at(13, 10))
    localStorage.setItem('ot.stats.period', 'today')
    const blobs: Blob[] = []
    const names: string[] = []
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { blobs.push(b); return 'blob:x' }, revokeObjectURL: () => {} }))
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
    const r = await render(<StatsView />)
    await waitFor(() => rows(r.container).length === 2)
    await click(r.container.querySelector('[aria-label="More actions"]')!)
    await click(document.querySelector('[data-export-time]')!)
    await waitFor(() => names.length === 1)
    expect(names[0]).toBe('time-entries-2026-10-14-2026-10-14.csv')
    const csv = (await blobs[0].text()).replace(BOM, '').trim().split('\r\n')
    expect(csv.slice(1)).toEqual(['2026-10-14,09:00,10:15,75,Write the report,,,first draft', '2026-10-14,14:05,,25,Call Mara,,,'])
    expect(fetchSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
    await r.unmount()
  })
})
