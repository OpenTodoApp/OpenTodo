// @vitest-environment happy-dom
// The Statistics dashboard on screen (OpenSpec change stats-dashboard, tasks 1.3,
// 3.2, 4.1): tiles before the panels, the period chooser by keyboard, a stored
// period that no longer exists, empty panels as one line, the chart grids by
// keyboard with their tooltip, "Show as table", "keeps slipping", no request, axe.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import { compute, periodFor } from '../../lib/stats'
import type { ActivityEntry } from '../../lib/types'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { openedTask, resetTaskPage } from '../taskPage.testkit'
import { StatsContent, StatsView } from './StatsView'
import { PageActions, usePageBar } from '../../ui'

const NOW = new Date(2026, 9, 14, 12, 0) // Wednesday 14 October 2026
const at = (d: number, h = 10, month = 9) => new Date(2026, month, d, h).getTime()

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
const originalMatchMedia = window.matchMedia
/** Below 768 px: no `min-width` query matches. */
function phone() {
  window.matchMedia = ((q: string) => ({
    matches: !q.includes('min-width'), media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
}
afterEach(() => {
  window.matchMedia = originalMatchMedia
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const tile = (root: ParentNode, k: string) => root.querySelector(`[data-tile="${k}"] [data-tile-value]`)?.textContent ?? ''

async function seedWeek(): Promise<string> {
  const work = await createProject({ name: 'Work' })
  for (const [title, day, due] of [['Report', 12, null], ['Slides', 13, 12], ['Call', 13, null], ['Old', 6, null]] as const) {
    const id = await createTask({ title, project_id: work, due: due ? { date: `2026-10-${due}` } : null })
    await db.tasks.update(id, { completed_at: at(day), created_at: at(1) })
  }
  await createTask({ title: 'Overdue', project_id: work, due: { date: '2026-10-12' } })
  return work
}


/** The shell's phone bar, as far as the page hands it its actions and menu. */
function Bar() {
  const bar = usePageBar()
  return bar ? <div data-test-bar><PageActions actions={bar.actions} overflow={bar.overflow} /></div> : null
}

describe('Statistics dashboard', () => {
  it('tiles first, then the panels; Done equals the headline count, nothing is requested, and axe finds nothing', async () => {
    await seedWeek()
    const r = await render(<StatsView />)
    await waitFor(() => tile(r.container, 'done') === '3')
    const expected = compute({ tasks: await db.tasks.toArray(), projects: await db.projects.toArray(), shared: new Set(), me: 'u1', today: '2026-10-14' }, periodFor('this-week', '2026-10-14', 1), 1)
    expect(tile(r.container, 'done')).toBe(String(expected.completed))
    // One dated completion, Slides, done the day after its due day.
    expect(tile(r.container, 'on-time')).toBe('0 %')
    expect(tile(r.container, 'streak')).toBe('2 days')
    const tiles = r.container.querySelector('[data-testid="stats-tiles"]')!
    const panels = r.container.querySelector('[data-testid="stats-panels"]')!
    expect(tiles.compareDocumentPosition(panels) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(r.container.textContent).toContain('Computed on this device')
    expect(fetchSpy).not.toHaveBeenCalled()
    const axe = (await import('axe-core')).default
    const res = await axe.run(r.container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(res.violations.map((v) => v.id)).toEqual([])
    await r.unmount()
  })

  // #3209: Statistics count the current workspace only (workspaces "The current workspace on a device").
  it('counts the current workspace only', async () => {
    const base = { icon: '', color: 'gray', role: 'owner', ownerId: 'u1' }
    await db.workspaces.bulkPut([{ id: 'w-home', name: 'Personal', default: true, ...base }, { id: 'w-work', name: 'Work', default: false, ...base }] as never[])
    await seedWeek()
    const other = await createTask({ title: 'Elsewhere' })
    // Placed as a sync from another device would place it (create writes the current workspace).
    await db.tasks.update(other, { workspace_id: 'w-work', completed_at: at(13), created_at: at(1) })
    const r = await render(<StatsView />)
    await waitFor(() => tile(r.container, 'done') === '3')
    await r.unmount()
    await db.meta.put({ key: 'currentWorkspace', value: 'w-work' })
    const w = await render(<StatsView />)
    await waitFor(() => tile(w.container, 'done') === '1')
    await w.unmount()
  })

  it('Keyboard: the heading takes focus, the period button is the next stop, and its menu changes the period (header-diet)', async () => {
    await seedWeek()
    const r = await render(<StatsView />)
    await waitFor(() => tile(r.container, 'done') === '3')
    expect(document.activeElement).toBe(r.container.querySelector('h1'))
    const focusable = [...r.container.querySelectorAll<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((el) => el.tabIndex >= 0)
    const button = r.container.querySelector<HTMLElement>('[data-page-header-row] [data-period-chooser]')!
    expect(focusable[0]).toBe(button)
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(button.textContent).toBe('Period This week')
    // One row: the title, the period button, the menu and Help; no radio group, no second row.
    expect(r.container.querySelector('[role="radiogroup"]')).toBeNull()
    expect(r.container.querySelector('[data-page-secondary]')).toBeNull()
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitemradio"]')]
    await click(button)
    await waitFor(() => items().length === 6, 'the six periods')
    expect(items().map((i) => `${i.textContent}:${i.getAttribute('aria-checked')}`)).toEqual(['Today:false', 'This week:true', 'This month:false', 'This quarter:false', 'This year:false', 'Last week:false'])
    // The menu opens on its first item, Today: two steps down is This month.
    expect(document.activeElement).toBe(items()[0])
    await key(items()[0], 'ArrowDown')
    await key(items()[1], 'ArrowDown')
    expect(document.activeElement).toBe(items()[2])
    await click(items()[2])
    await waitFor(() => tile(r.container, 'done') === '4')
    expect(r.container.querySelector('[data-period-chooser]')!.textContent).toBe('Period This month')
    expect(localStorage.getItem('ot.stats.period')).toBe('this-month')
    await click(r.container.querySelector<HTMLElement>('button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[role="menu"] [data-export-time]'), 'the export in the menu')
    await r.unmount()
  })

  it('On a phone the period button is an action of the bar, beside the page menu (phone-stats-period)', async () => {
    phone()
    await seedWeek()
    const r = await render(<><StatsView /><Bar /></>)
    await waitFor(() => tile(r.container, 'done') === '3')
    const bar = r.container.querySelector('[data-test-bar]')!
    await waitFor(() => !!bar.querySelector('[data-period-chooser]'), 'the period in the bar')
    expect([...bar.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Period This week', 'More actions'])
    await r.unmount()
  })

  it('Stored period no longer offered: "last 4 weeks" opens on this week and nothing is written', async () => {
    localStorage.setItem('ot.stats.period', '4-weeks')
    const r = await render(<StatsView />)
    await waitFor(() => !!r.container.querySelector('[data-period-chooser]'))
    expect(r.container.querySelector('[data-period-chooser]')!.getAttribute('data-period-chooser')).toBe('this-week')
    expect(localStorage.getItem('ot.stats.period')).toBe('4-weeks')
    expect(await db.outbox.count()).toBe(0)
    await r.unmount()
  })

  it('Empty history: zeros and one line per panel instead of empty charts', async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    expect(tile(r.container, 'done')).toBe('0')
    expect(tile(r.container, 'on-time')).toBe('–')
    expect(r.container.querySelector('[data-tile="on-time"]')!.textContent).toContain('No due dates in this period')
    expect([...r.container.querySelectorAll('[data-empty]')].map((p) => p.getAttribute('data-panel'))).toEqual(['keeping-up', 'time', 'hours', 'estimates', 'slipping'])
    expect(r.container.querySelector('[data-line-chart]')).toBeNull()
    // The heatmap keeps its 53 weeks whatever the period.
    expect(r.container.querySelector('[data-panel="heatmap"] [data-heatmap]')).toBeTruthy()
    await r.unmount()
  })

  it('Surfaces: tiles and panels are cards on the page, with no well and no shadow (statistics-inspect D2, header-diet)', async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const content = r.container.querySelector('[data-stats-content]')!
    expect(content.className.split(' ')).toContain('@container/stats')
    expect(content.className.split(' ')).not.toContain('ui-column')
    for (const tl of r.container.querySelectorAll('[data-tile]')) {
      expect(tl.className).toContain('surface-card')
      expect(tl.querySelector('[data-tile-value]')!.className).toMatch(/\btext-display\b.*\btabular-nums\b/)
    }
    const panels = [...r.container.querySelectorAll('[data-panel]')]
    expect(panels.length).toBe(6)
    for (const p of panels) {
      expect(p.className).toContain('surface-card')
      expect(p.className).not.toMatch(/\b(ui-section-flat|shadow-\d|border-dashed)\b/)
    }
    await r.unmount()
  })

  it("Columns follow the content's width: tiles 1, 2, 4; panels 1, 2, 3; the wide panels span; the year last and full (statistics-inspect D1)", async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const tiles = r.container.querySelector('[data-testid="stats-tiles"]')!.className
    expect(tiles).toMatch(/\bgrid-cols-1\b/)
    expect(tiles).toContain('@min-[21.25rem]/stats:grid-cols-2')
    expect(tiles).toContain('@min-[40rem]/stats:grid-cols-4')
    const grid = r.container.querySelector('[data-testid="stats-panels"]')!
    expect(grid.className).toMatch(/\bgrid-cols-1 .*@min-\[40rem\]\/stats:grid-cols-2 .*@min-\[80rem\]\/stats:grid-cols-3/)
    for (const id of ['keeping-up', 'hours']) expect(grid.querySelector(`[data-panel="${id}"]`)!.className).toContain('@min-[80rem]/stats:col-span-2')
    expect(grid.querySelector('[data-panel="slipping"]')!.className).toContain('@min-[40rem]/stats:col-span-2')
    expect(grid.querySelector('[data-stats-stack]')!.className.split(' ')).toContain('contents')
    const panels = [...grid.querySelectorAll('[data-panel]')].map((p) => p.getAttribute('data-panel'))
    expect(panels.at(-1)).toBe('heatmap')
    expect(grid.querySelector('[data-panel="heatmap"]')!.className).toContain('col-span-full')
    await r.unmount()
  })

  it('Phone: the heatmap scrolls inside its figure', async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const heatmap = r.container.querySelector('[data-heatmap]')!
    expect(heatmap.hasAttribute('data-scroll-x')).toBe(true)
    expect(heatmap.className).toMatch(/overflow-x-auto/)
    await r.unmount()
  })

  it("A year of done tasks: a month starting in the last weeks ends on the grid's end, so its name is never cut", async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-12-01" weekStart={1} period="this-week" />)
    const months = [...r.container.querySelectorAll<HTMLElement>('[data-heatmap] [aria-hidden="true"] > span[style]')]
    const last = months.at(-1)!
    const weeks = Number(/\/ (\d+)$/.exec(last.style.gridColumn)![1]) - 1
    expect(last.textContent).toBe('Dec')
    expect(last.hasAttribute('data-month-end')).toBe(true)
    expect(last.className).toContain('justify-self-end')
    // Every other month spans its weeks up to the next one and starts on its first week.
    expect(months.slice(0, -1).every((m) => !m.hasAttribute('data-month-end'))).toBe(true)
    expect(weeks).toBeGreaterThan(50)
    await r.unmount()
  })

  it('Phone: a chart or table wider than the screen fades at the edge where more is hidden, and the page never takes the scroll (phone-rest)', async () => {
    // jsdom has no layout: every sideways region is 1400 px of content in 358 px.
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>
    const own = { scrollWidth: Object.getOwnPropertyDescriptor(proto, 'scrollWidth'), clientWidth: Object.getOwnPropertyDescriptor(proto, 'clientWidth') }
    const wide = (el: Element) => el.hasAttribute('data-scroll-x')
    Object.defineProperty(proto, 'scrollWidth', { configurable: true, get(this: Element) { return wide(this) ? 1400 : 0 } })
    Object.defineProperty(proto, 'clientWidth', { configurable: true, get(this: Element) { return wide(this) ? 358 : 0 } })
    await seedWeek()
    const r = await render(<StatsView />)
    try {
      await waitFor(() => !!r.container.querySelector('[data-dot-grid]') && !!r.container.querySelector('[data-heatmap]'), 'the charts')
      const fades = (el: Element) => [el.hasAttribute('data-fade-left'), el.hasAttribute('data-fade-right')].join()
      const scrolled = async (el: HTMLElement, left: number, want: string) => {
        Object.defineProperty(el, 'scrollLeft', { configurable: true, value: left })
        el.dispatchEvent(new Event('scroll'))
        await waitFor(() => fades(el) === want, `fades ${want} at ${left}`, 2000)
      }
      // The dot grid starts at its left edge: more to the right.
      const dots = r.container.querySelector<HTMLElement>('[data-dot-grid]')!
      expect(dots.className.split(' ')).toContain('ui-scroller')
      expect(fades(dots)).toBe('false,true')
      await scrolled(dots, 500, 'true,true')
      await scrolled(dots, 1042, 'true,false')
      // The heatmap is a reversed row: it starts at its right end, with the current week, and more is to the left.
      const heatmap = r.container.querySelector<HTMLElement>('[data-heatmap]')!
      expect(heatmap.className.split(' ')).toEqual(expect.arrayContaining(['ui-scroller', 'flex-row-reverse']))
      heatmap.style.flexDirection = 'row-reverse'
      await scrolled(heatmap, -500, 'true,true')
      await scrolled(heatmap, 0, 'true,false')
      await scrolled(heatmap, -1042, 'false,true')
      // "Show as table" opens the table; it scrolls inside itself with the same fade.
      const fig = r.container.querySelector('[data-panel="heatmap"]')!
      const table = fig.querySelector<HTMLElement>('[data-chart-table]')!
      expect(table.className.split(' ')).toContain('hidden')
      await click(fig.querySelector('[data-show-table]')!)
      expect(table.className.split(' ')).toEqual(expect.arrayContaining(['ui-scroller', 'block', 'overflow-x-auto']))
      expect(table.hasAttribute('data-scroll-x')).toBe(true)
      expect(fades(table)).toBe('false,true')
      expect(fig.querySelector('[data-show-table]')!.textContent).toBe('Hide table')
    } finally {
      for (const [name, was] of Object.entries(own)) { if (was) Object.defineProperty(proto, name, was); else delete proto[name] }
      await r.unmount()
    }
  })
})

describe('accessible charts', () => {
  it('Keyboard through the heatmap: two left arrows move two days back and the tooltip reads the day', async () => {
    const tasks = Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, title: 't', project_id: null, completed_at: at(12), created_at: at(1), deleted_at: null, due: null, series_id: null, assignee_id: null, estimate_minutes: null, labels: [] }))
    const r = await render(<StatsContent tasks={tasks as never} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const grid = r.container.querySelector('[data-panel="heatmap"] [role="grid"]')!
    const active = () => grid.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]')!
    expect(active().getAttribute('data-day')).toBe('2026-10-14')
    active().focus()
    await key(active(), 'ArrowLeft')
    await key(active(), 'ArrowLeft')
    expect(active().getAttribute('data-day')).toBe('2026-10-12')
    expect(document.activeElement).toBe(active())
    expect(r.container.querySelector('[data-panel="heatmap"] [data-chart-tooltip]')!.textContent).toBe('Mon 12 Oct: 5 completed')
    await key(active(), 'ArrowUp')
    expect(active().getAttribute('data-day')).toBe('2026-10-05')
    await r.unmount()
  })

  it('Screen reader: the heatmap has a summary, and "Show as table" exposes one row per month', async () => {
    const tasks = [12, 13].map((d, i) => ({ id: `t${i}`, title: 't', project_id: null, completed_at: at(d), created_at: at(1), deleted_at: null, due: null, series_id: null, assignee_id: null, estimate_minutes: null, labels: [] }))
    const r = await render(<StatsContent tasks={tasks as never} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const fig = r.container.querySelector('[data-panel="heatmap"]')!
    const summary = fig.querySelector('[role="grid"]')!.getAttribute('aria-label')!
    expect(summary).toContain('2 completed in the last 53 weeks')
    expect(summary).toContain('current streak 2 days')
    const toggle = fig.querySelector<HTMLButtonElement>('[data-show-table]')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(fig.querySelector('[data-chart-table]')!.className).toMatch(/\bhidden\b/)
    expect(fig.querySelector('[data-chart-table]')!.className).toMatch(/forced-colors:block/)
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const rows = [...fig.querySelectorAll('[data-chart-table] tbody tr')]
    expect(rows).toHaveLength(13)
    const october = rows[rows.length - 1]
    expect(october.querySelector('th')!.textContent).toBe('October 2026')
    expect([...october.querySelectorAll('td')].slice(11, 14).map((c) => c.textContent)).toEqual(['1', '1', '0'])
    await r.unmount()
  })

  it('Colour not alone: completed and created differ by line style, and the legend names both', async () => {
    const tasks = [{ id: 'a', title: 'a', project_id: null, completed_at: at(13), created_at: at(12), deleted_at: null, due: null, series_id: null, assignee_id: null, estimate_minutes: null, labels: [] }]
    const r = await render(<StatsContent tasks={tasks as never} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    const fig = r.container.querySelector('[data-panel="keeping-up"]')!
    expect(fig.querySelector('[data-series="a"]')!.getAttribute('stroke-dasharray')).toBeNull()
    expect(fig.querySelector('[data-series="b"]')!.getAttribute('stroke-dasharray')).toBe('5 4')
    expect(fig.querySelector('[data-legend]')!.textContent).toBe('CompletedCreated')
    expect(fig.querySelector('[data-end-labels]')!.textContent).toContain('Completed 0')
    await r.unmount()
  })
})

describe('keeps slipping', () => {
  it('lists a task moved later three times on this device, says so, and opens the task', async () => {
    const id = await createTask({ title: 'Renew passport' })
    await db.tasks.update(id, { due: { date: '2026-10-22' } })
    const move = (n: number, from: string, to: string): ActivityEntry => ({ id: `op${n}`, actor: 'u1', entity: 'task', entityId: id, field: 'due', value: { date: to }, from: { date: from }, ts: at(n), device: 'd', projectKey: '', taskId: id })
    await db.activity.bulkPut([move(1, '2026-10-01', '2026-10-08'), move(8, '2026-10-08', '2026-10-15'), move(13, '2026-10-15', '2026-10-22')])
    const r = await render(<StatsView />)
    await waitFor(() => !!r.container.querySelector(`[data-slipping="${id}"]`))
    const panel = r.container.querySelector('[data-panel="slipping"]')!
    expect(panel.textContent).toContain("Based on this device's history")
    expect(panel.textContent).toContain('Inbox · moved 3 times')
    await click(panel.querySelector(`[data-slipping="${id}"]`)!)
    expect(openedTask()).toBe(id)
    expect(fetchSpy).not.toHaveBeenCalled()
    await r.unmount()
  })
})

describe('A year of notes (notes-statistics)', () => {
  const note = (d: number, o: Record<string, unknown> = {}) => ({ title: '', description: 'a thought', project_id: null, created_at: at(d), deleted_at: null, ...o })
  it('shows notes written per day under the tasks heatmap, with no streak', async () => {
    const r = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" notes={[note(13), note(13), note(14)]} />)
    const fig = r.container.querySelector('[data-panel="notes-heatmap"]')!
    expect(fig).not.toBeNull()
    expect(fig.textContent).toContain('A year of notes')
    expect(fig.outerHTML).toContain('3 notes written in the last 53 weeks; busiest day')
    expect(fig.outerHTML).not.toMatch(/streak/i)
    await r.unmount()
  })

  it('is absent without notes written, or where Notes is off', async () => {
    const none = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" notes={[note(13, { template: true })]} />)
    expect(none.container.querySelector('[data-panel="notes-heatmap"]')).toBeNull()
    await none.unmount()
    const off = await render(<StatsContent tasks={[]} projects={[]} memberships={[]} me="u1" today="2026-10-14" weekStart={1} period="this-week" />)
    expect(off.container.querySelector('[data-panel="notes-heatmap"]')).toBeNull()
    await off.unmount()
  })
})
