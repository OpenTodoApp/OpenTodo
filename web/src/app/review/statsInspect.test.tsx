// @vitest-environment happy-dom
// Looking behind a number (OpenSpec change statistics-inspect, tasks 2.x, 3.x): the tiles
// and marks show the tasks behind them in place, by pointer and keyboard; Escape and the
// close button hide them; a period change drops them; labels and the previous period in
// "Where does my time go?"; nothing is requested.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setDateTime } from '../../lib/dates'
import type { Label, Project, Task, TimeEntry } from '../../lib/types'
import { click, key, render } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { StatsContent } from './StatsView'

const NOW = new Date(2026, 9, 14, 12, 0) // Wednesday 14 October 2026
const at = (d: number, h = 10, m = 0) => new Date(2026, 9, d, h, m).getTime()

let fetchSpy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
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

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Task ${id}`, project_id: 'work', completed_at: null, created_at: at(1), deleted_at: null, due: null, series_id: null,
  assignee_id: null, estimate_minutes: null, labels: [], ...over,
} as Task)
const projects = [{ id: 'work', name: 'Work', deleted_at: null }, { id: 'home', name: 'Home', deleted_at: null }] as Project[]
const labels = [{ id: 'deep', name: 'deep' }, { id: 'writing', name: 'writing' }] as Label[]
const entry = (id: string, taskId: string, from: number, minutes: number): TimeEntry =>
  ({ id, task_id: taskId, user_id: 'u1', started_at: from, ended_at: from + minutes * 60_000, device_id: 'd', note: '', created_at: from, deleted_at: null } as TimeEntry)

// This week: Report and Slides on Tuesday (Slides a day late), Call on Monday; Inbox task created on Tuesday.
const week = [
  task('report', { title: 'Report', completed_at: at(13, 14, 20), labels: ['deep', 'writing'] }),
  task('slides', { title: 'Slides', completed_at: at(13, 9), due: { date: '2026-10-12' }, labels: ['writing'] }),
  task('call', { title: 'Call', project_id: 'home', completed_at: at(12, 16), due: { date: '2026-10-12' } }),
  task('new', { title: 'New idea', project_id: null, created_at: at(13, 11) }),
]
const entries = [
  entry('e1', 'report', at(13, 9), 120), entry('e2', 'slides', at(13, 12), 60), entry('e3', 'call', at(12, 10), 30),
  entry('e0', 'report', at(6, 9), 50), // last week
]

const view = (period: 'this-week' | 'this-month' = 'this-week') => (
  <StatsContent tasks={week} projects={projects} labels={labels} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period={period} entries={entries} now={NOW.getTime()} />
)
const detailIn = (root: ParentNode) => root.querySelector<HTMLElement>('[data-detail]')
const titles = (root: ParentNode | null) => [...(root?.querySelectorAll('[data-detail-task]') ?? [])].map((b) => b.querySelector('span')!.textContent)

describe('Statistics: looking behind a number', () => {
  it("Done tile: a button named by its label and value that shows the period's completions below the tiles, newest first", async () => {
    const r = await render(view())
    const toggle = r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="done"]')!
    expect(toggle.getAttribute('aria-label')).toBe('Done 3')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const block = r.container.querySelector('[data-stats-tiles-block]')!
    const detail = detailIn(block)!
    expect(detail.id).toBe(toggle.getAttribute('aria-controls'))
    expect(detail.querySelector('[data-detail-title]')!.textContent).toBe('Done · 3')
    expect(titles(detail)).toEqual(['Report', 'Slides', 'Call'])
    expect(detail.querySelector('[data-detail-task="report"]')!.textContent).toContain('Work · 13 Oct · 14:20')
    // The heading is announced politely.
    expect(block.querySelector('[aria-live="polite"]')!.textContent).toBe('Done · 3')
    // Activating it again hides the details.
    await click(toggle)
    expect(detailIn(block)).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
    await r.unmount()
  })

  it('On time tile: the completions that came after their due date, each with the days late', async () => {
    const r = await render(view())
    expect(r.container.querySelector('[data-tile="on-time"] [data-tile-value]')!.textContent).toBe('50 %')
    await click(r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="on-time"]')!)
    const detail = detailIn(r.container.querySelector('[data-stats-tiles-block]')!)!
    expect(detail.querySelector('[data-detail-title]')!.textContent).toBe('1 completed after its due date')
    expect(titles(detail)).toEqual(['Slides'])
    expect(detail.textContent).toContain('1 day late')
    await r.unmount()
  })

  it('Tracked tile: the tasks the time went on, most first; the close button hides it and returns focus to the tile', async () => {
    const r = await render(view())
    const toggle = r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="tracked"]')!
    await click(toggle)
    const detail = detailIn(r.container.querySelector('[data-stats-tiles-block]')!)!
    expect(titles(detail)).toEqual(['Report', 'Slides', 'Call'])
    expect(detail.querySelector('[data-detail-task="report"]')!.textContent).toContain('2h')
    await click(detail.querySelector<HTMLButtonElement>('[data-detail-close]')!)
    expect(detailIn(r.container.querySelector('[data-stats-tiles-block]')!)).toBeNull()
    expect(document.activeElement).toBe(toggle)
    await r.unmount()
  })

  it("Shapes: Done and Tracked draw the week's days so far, On time a meter, Streak 14 days, all hidden from assistive technology", async () => {
    const r = await render(view())
    const bars = r.container.querySelectorAll('[data-tile="done"] [data-spark] > span')
    expect(bars).toHaveLength(3)
    expect(r.container.querySelector('[data-tile="on-time"] [data-meter]')).toBeTruthy()
    const days = r.container.querySelectorAll('[data-tile="streak"] [data-day-row] > span')
    expect(days).toHaveLength(14)
    expect([...days].slice(-3).map((d) => d.hasAttribute('data-on'))).toEqual([true, true, false])
    for (const s of r.container.querySelectorAll('[data-tile-shape]')) expect(s.getAttribute('aria-hidden')).toBe('true')
    await r.unmount()
  })

  it('Keyboard through Keeping up: Enter selects a day and shows its completed and created tasks; Escape hides them and keeps focus', async () => {
    const r = await render(view())
    const fig = r.container.querySelector('[data-panel="keeping-up"]')!
    const cells = fig.querySelectorAll<HTMLElement>('[role="gridcell"]')
    // The week so far: Monday to today, Wednesday; the grid starts on the last point.
    expect(cells).toHaveLength(3)
    cells[2].focus()
    await key(cells[2], 'ArrowLeft')
    const tuesday = document.activeElement as HTMLElement
    expect(tuesday).toBe(cells[1])
    await key(tuesday, 'Enter')
    expect(tuesday.getAttribute('aria-selected')).toBe('true')
    const detail = detailIn(fig)!
    expect(detail.querySelector('[data-detail-title]')!.textContent).toBe('Tuesday 13 Oct · 2 completed, 1 created')
    expect(titles(detail)).toEqual(['Report', 'Slides', 'New idea'])
    expect(detail.textContent).toContain('Inbox')
    expect(document.activeElement).toBe(tuesday)
    await key(tuesday, 'Escape')
    expect(detailIn(fig)).toBeNull()
    expect(tuesday.getAttribute('aria-selected')).toBe('false')
    expect(document.activeElement).toBe(tuesday)
    await r.unmount()
  })

  it('A click on an hour cell lists the tasks completed then; a click on the selected cell hides them', async () => {
    const r = await render(view())
    const fig = r.container.querySelector('[data-panel="hours"]')!
    const cell = [...fig.querySelectorAll<HTMLElement>('[role="gridcell"]')].find((c) => c.getAttribute('aria-label') === 'Tuesday 14:00: 1 completed')!
    await click(cell)
    expect(titles(detailIn(fig))).toEqual(['Report'])
    await click(cell)
    expect(detailIn(fig)).toBeNull()
    await r.unmount()
  })

  it("A heatmap day lists that day's completions; a day without any is not selectable", async () => {
    const r = await render(view())
    const fig = r.container.querySelector('[data-panel="heatmap"]')!
    await click(fig.querySelector<HTMLElement>('[data-day="2026-10-12"]')!)
    expect(titles(detailIn(fig))).toEqual(['Call'])
    const empty = fig.querySelector<HTMLElement>('[data-day="2026-10-14"]')!
    expect(empty.hasAttribute('data-selectable')).toBe(false)
    await click(empty)
    expect(empty.getAttribute('aria-selected')).toBe('false')
    expect(titles(detailIn(fig))).toEqual(['Call'])
    await r.unmount()
  })

  it("Where does my time go: a project's bar lists its tasks with their time, and its tick and tooltip name last week", async () => {
    const r = await render(view())
    const fig = r.container.querySelector('[data-panel="time"]')!
    const work = fig.querySelector<HTMLElement>('[data-bar="Work"]')!
    expect(work.getAttribute('aria-label')).toBe('Work: 3h · Last week: 50m')
    expect(work.querySelector('[data-previous]')).toBeTruthy()
    expect(fig.querySelector<HTMLElement>('[data-bar="Home"] [data-previous]')).toBeNull()
    expect(fig.querySelector('[data-previous-legend]')!.textContent).toBe('Last week')
    expect([...fig.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Project', 'Tracked', 'Last week'])
    await click(work)
    expect(titles(detailIn(fig))).toEqual(['Report', 'Slides'])
    // The bars keep their own height, so the details follow the last bar with no band (only line charts and the hour grid fill their card).
    expect(fig.querySelector('[data-chart-summary]')!.className).not.toContain('flex-1')
    expect(r.container.querySelector('[data-panel="keeping-up"] [data-chart-summary]')!.className).toContain('flex-1')
    await r.unmount()
  })

  it('Time by label: a task counts once per label, one without a label as "No label"; the choice is remembered', async () => {
    const r = await render(view())
    const fig = r.container.querySelector('[data-panel="time"]')!
    const labelsOption = [...fig.querySelectorAll<HTMLElement>('[data-breakdown] [role="radio"]')].find((b) => b.textContent === 'Labels')!
    await click(labelsOption)
    const bars = [...fig.querySelectorAll<HTMLElement>('[data-bar]')].map((b) => b.getAttribute('aria-label')!.split(' · ')[0])
    expect(bars).toEqual(['writing: 3h', 'deep: 2h', 'No label: 30m'])
    expect(localStorage.getItem('ot.stats.breakdown')).toBe('label')
    await click(fig.querySelector<HTMLElement>('[data-bar="writing"]')!)
    expect(titles(detailIn(fig))).toEqual(['Report', 'Slides'])
    await r.unmount()
  })

  it('A period change hides every selection', async () => {
    const r = await render(view())
    await click(r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="done"]')!)
    await click(r.container.querySelector<HTMLElement>('[data-panel="time"] [data-bar="Work"]')!)
    expect(r.container.querySelectorAll('[data-detail]')).toHaveLength(2)
    await r.rerender(view('this-month'))
    expect(r.container.querySelectorAll('[data-detail]')).toHaveLength(0)
    await r.unmount()
  })

  it('axe finds nothing with details shown', async () => {
    const r = await render(view())
    await click(r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="done"]')!)
    await click(r.container.querySelector<HTMLElement>('[data-panel="time"] [data-bar="Work"]')!)
    const axe = (await import('axe-core')).default
    const res = await axe.run(r.container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(res.violations.map((v) => v.id)).toEqual([])
    await r.unmount()
  })

  it('Two lists open: each is named by its own heading (unique ids)', async () => {
    const r = await render(view())
    await click(r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="done"]')!)
    await click(r.container.querySelector<HTMLElement>('[data-panel="time"] [data-bar="Work"]')!)
    const lists = [...r.container.querySelectorAll<HTMLElement>('[data-detail]')]
    expect(lists).toHaveLength(2)
    const ids = lists.map((l) => l.getAttribute('aria-labelledby')!)
    expect(new Set(ids).size).toBe(2)
    expect(lists.map((l) => r.container.querySelector(`[id="${ids[lists.indexOf(l)]}"]`)!.textContent)).toEqual(['Done · 3', 'Work · 3h'])
    await r.unmount()
  })

  it('A selection is kept by what it names: a bar that moves stays selected, one that goes away ends it', async () => {
    const r = await render(view())
    const fig = () => r.container.querySelector('[data-panel="time"]')!
    await click(fig().querySelector<HTMLElement>('[data-bar="Home"]')!)
    expect(titles(detailIn(fig()))).toEqual(['Call'])
    // A sync brings 5 more hours on Home: it moves to the first row, and the selection follows it.
    const more = [...entries, entry('e9', 'call', at(14, 8), 300)]
    await r.rerender(<StatsContent tasks={week} projects={projects} labels={labels} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" entries={more} now={NOW.getTime()} />)
    expect(fig().querySelectorAll('[data-bar]')[0].getAttribute('data-bar')).toBe('Home')
    expect(fig().querySelector('[data-bar="Home"]')!.getAttribute('aria-selected')).toBe('true')
    expect(detailIn(fig())!.querySelector('[data-detail-title]')!.textContent).toBe('Home · 5h 30m')
    // The polite region keeps what it said on selection; a count that a sync changed is not read out.
    expect(fig().querySelector('[data-detail-announce]')!.textContent).toBe('Home · 30m')
    // Home's time is gone (its task trashed): the selection ends.
    await r.rerender(<StatsContent tasks={week.map((x) => (x.id === 'call' ? { ...x, deleted_at: at(14) } : x))} projects={projects} labels={labels} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" entries={more} now={NOW.getTime()} />)
    expect(detailIn(fig())).toBeNull()
    await r.unmount()
  })

  it('A heatmap day stays selected when a new week shifts the columns', async () => {
    const r = await render(view())
    const fig = () => r.container.querySelector('[data-panel="heatmap"]')!
    await click(fig().querySelector<HTMLElement>('[data-day="2026-10-12"]')!)
    await r.rerender(<StatsContent tasks={week} projects={projects} labels={labels} memberships={[]} me="u1" today="2026-10-19" weekStart={1} period="this-week" entries={entries} now={NOW.getTime()} />)
    expect(fig().querySelector('[data-day="2026-10-12"]')!.getAttribute('aria-selected')).toBe('true')
    expect(titles(detailIn(fig()))).toEqual(['Call'])
    await r.unmount()
  })

  it('Escape on a tile or in its list hides the details and leaves focus on the tile', async () => {
    const r = await render(view())
    const toggle = r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="done"]')!
    await click(toggle)
    toggle.focus()
    await key(toggle, 'Escape')
    expect(r.container.querySelector('[data-stats-tiles-block] [data-detail]')).toBeNull()
    await click(toggle)
    const row = r.container.querySelector<HTMLElement>('[data-stats-tiles-block] [data-detail-task]')!
    row.focus()
    await key(row, 'Escape')
    expect(r.container.querySelector('[data-stats-tiles-block] [data-detail]')).toBeNull()
    expect(document.activeElement).toBe(toggle)
    await r.unmount()
  })

  it('On time is a toggle only while a completion was late; it closes when none is any more', async () => {
    const r = await render(view())
    await click(r.container.querySelector<HTMLButtonElement>('[data-tile-toggle="on-time"]')!)
    expect(r.container.querySelector('[data-stats-tiles-block] [data-detail]')).toBeTruthy()
    // The late task's due date moves (a sync): nothing is late, so no toggle and no details.
    const onTime = week.map((x) => (x.id === 'slides' ? { ...x, due: { date: '2026-10-13' } } : x))
    await r.rerender(<StatsContent tasks={onTime} projects={projects} labels={labels} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" entries={entries} now={NOW.getTime()} />)
    expect(r.container.querySelector('[data-tile-toggle="on-time"]')).toBeNull()
    expect(r.container.querySelector('[data-stats-tiles-block] [data-detail]')).toBeNull()
    await r.unmount()
  })
})
