// @vitest-environment happy-dom
// The Completed view for reviews (OpenSpec change completed-view-review): narrowed to
// projects, grouped by day or by project, searched, and done rows without a strikethrough.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { completedDisplay, filterCompleted, parseCompletedDisplay, setCompletedDisplay, toggleCompletedProject } from '../lib/completedDisplay'
import { db } from '../lib/db'
import { currentDateTime } from '../lib/dates'
import { LOGBOOK_PAGE, logbookGroups, periodHeading } from '../lib/logbook'
import { resetModuleState } from '../lib/moduleState'
import { mutateMany, resetDeviceId, type Change } from '../lib/ops'
import type { Task } from '../lib/types'
import { click, render, type as typeInto, waitFor } from '../ui/test-utils'
import { resetCollapsedGroups } from './collapsedGroups'
import { TaskListView } from './TaskListView'

const at = (iso: string, hour = 12) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, hour).getTime()
}

function task(id: string, completed_at: number | null, extra: Partial<Task> = {}): Task {
  return {
    id, title: id, description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0, created_at: 0,
    completed_at, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...extra,
  }
}

describe('completed display options', () => {
  beforeEach(() => { localStorage.clear(); resetModuleState() })

  it('reads a missing or unknown value as every completion by day', () => {
    const plain = { groupBy: 'day', projects: [], order: 'newest', hidden: [] }
    expect(parseCompletedDisplay(null)).toEqual(plain)
    expect(parseCompletedDisplay('{nope')).toEqual(plain)
    expect(parseCompletedDisplay('{"groupBy":"year","projects":["a",1,"a"],"order":"up","hidden":["labels","nope"]}')).toEqual({ ...plain, projects: ['a'], hidden: ['labels'] })
    expect(parseCompletedDisplay('{"groupBy":"week","order":"oldest"}')).toEqual({ ...plain, groupBy: 'week', order: 'oldest' })
  })

  it('keeps the choice on this device', () => {
    setCompletedDisplay({ groupBy: 'project', projects: ['work'] })
    expect(completedDisplay()).toEqual({ groupBy: 'project', projects: ['work'], order: 'newest', hidden: [] })
    expect(parseCompletedDisplay(localStorage.getItem('completed.display'))).toEqual({ groupBy: 'project', projects: ['work'], order: 'newest', hidden: [] })
    setCompletedDisplay({ groupBy: 'day', projects: [] })
    expect(localStorage.getItem('completed.display')).toBeNull()
  })

  it('narrows to projects (the Inbox as "") and to every word of the search, in title or notes, ignoring accents', () => {
    const tasks = [
      task('a', 1, { title: 'Café invoice', project_id: 'work' }),
      task('b', 2, { title: 'Dentist', description: 'call the clinic' }),
      task('c', 3, { title: 'Garden', project_id: 'home' }),
    ]
    const ids = (xs: Task[]) => xs.map((x) => x.id)
    const plain = completedDisplay()
    expect(ids(filterCompleted(tasks, { ...plain, projects: ['work', ''] }, ''))).toEqual(['a', 'b'])
    expect(ids(filterCompleted(tasks, plain, 'cafe'))).toEqual(['a'])
    expect(ids(filterCompleted(tasks, plain, 'CALL clinic'))).toEqual(['b'])
    expect(ids(filterCompleted(tasks, { ...plain, projects: ['home'] }, 'invoice'))).toEqual([])
  })

  it('groups by project in the order of each project’s newest completion', () => {
    const tasks = [
      task('w1', at('2026-10-10'), { project_id: 'work' }),
      task('i1', at('2026-10-12'), {}),
      task('w2', at('2026-10-14'), { project_id: 'work' }),
    ]
    const { groups } = logbookGroups(tasks, LOGBOOK_PAGE, 'project')
    expect(groups.map((g) => [g.project, g.tasks.map((x) => x.id)])).toEqual([['work', ['w2', 'w1']], [null, ['i1']]])
  })

  // completed-by-day-and-project (#3303): each day, then its projects.
  it('groups by day, then by project inside each day', () => {
    const tasks = [
      task('w1', at('2026-10-13', 9), { project_id: 'work' }),
      task('h1', at('2026-10-13', 10), { project_id: 'home' }),
      task('w2', at('2026-10-14', 9), { project_id: 'work' }),
      task('h2', at('2026-10-14', 10), { project_id: 'home' }),
      task('w3', at('2026-10-14', 11), { project_id: 'work' }),
    ]
    const { groups } = logbookGroups(tasks, LOGBOOK_PAGE, 'day-project')
    expect(groups.map((g) => [g.date, g.project, g.day, g.tasks.map((x) => x.id)])).toEqual([
      ['2026-10-14', 'work', 'start', ['w3', 'w2']], ['2026-10-14', 'home', 'more', ['h2']],
      ['2026-10-13', 'home', 'start', ['h1']], ['2026-10-13', 'work', 'more', ['w1']],
    ])
  })

  it('a chip turns one project off and on; all on reads as no narrowing', () => {
    const plain = completedDisplay()
    const present = ['work', 'home', '']
    const off = toggleCompletedProject(plain, 'home', present)
    expect(off).toEqual(['work', ''])
    expect(toggleCompletedProject({ ...plain, projects: off }, 'home', present)).toEqual([])
  })

  // completed-view-options D2: by week (the week starting on the preferred day) and by month.
  it('groups by week and by month, oldest first when asked, and in one group with None', () => {
    const tasks = [
      task('a', at('2026-09-30')), // Wednesday
      task('b', at('2026-10-05')), // Monday
      task('c', at('2026-10-11')), // Sunday
      task('d', at('2026-10-12')), // Monday
    ]
    const monday = { ...currentDateTime(), weekStart: 1 }
    const of = (by: Parameters<typeof logbookGroups>[2], order: 'newest' | 'oldest' = 'newest') =>
      logbookGroups(tasks, LOGBOOK_PAGE, by, order, monday).groups.map((g) => [g.date, g.tasks.map((x) => x.id).join('')])
    expect(of('week')).toEqual([['2026-10-12', 'd'], ['2026-10-05', 'cb'], ['2026-09-28', 'a']])
    expect(of('month')).toEqual([['2026-10-01', 'dcb'], ['2026-09-01', 'a']])
    expect(of('month', 'oldest')).toEqual([['2026-09-01', 'a'], ['2026-10-01', 'bcd']])
    expect(of('none')).toEqual([['', 'dcba']])
    expect(of('day', 'oldest').map(([, ids]) => ids).join('')).toBe('abcd')
  })

  it('names weeks and months from today', () => {
    const p = { ...currentDateTime(), weekStart: 1 }
    expect(periodHeading('week', '2026-10-12', '2026-10-16', p)).toBe('This week')
    expect(periodHeading('week', '2026-10-05', '2026-10-16', p)).toBe('Last week')
    expect(periodHeading('week', '2026-09-28', '2026-10-16', p)).toMatch(/^Week of /)
    expect(periodHeading('month', '2026-10-01', '2026-10-16', p)).toBe('This month')
    expect(periodHeading('month', '2026-09-01', '2026-10-16', p)).toBe('Last month')
    expect(periodHeading('month', '2025-12-01', '2026-01-10', p)).toBe('Last month')
    expect(periodHeading('month', '2025-11-01', '2026-01-10', p)).toBe('November 2025')
  })
})

describe('Completed view', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 16, 12, 0))
    await db.delete()
    await db.open()
    resetDeviceId()
    localStorage.clear()
    resetModuleState()
    resetCollapsedGroups()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetCollapsedGroups()
  })

  const headings = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-group-header] [data-group-label]')].map((h) => h.textContent)
  const titles = (root: ParentNode) => [...root.querySelectorAll('[data-task-id]')].map((r) => r.getAttribute('data-task-id'))

  async function seed(): Promise<void> {
    const changes: Change[] = [
      { entity: 'project', entityId: 'work', patch: { name: 'Work', position: 0, color: '#3b82f6', deleted_at: null } },
      ...[['report', 'Send the report', 'work', at('2026-10-16', 9)], ['plants', 'Water the plants', null, at('2026-10-15', 18)], ['slides', 'Draft the slides', 'work', at('2026-10-14', 10)]]
        .map(([id, title, project, ms], i): Change => ({
          entity: 'task', entityId: id as string,
          patch: { title, project_id: project, priority: 4, labels: [], position: i, created_at: (ms as number) - 1000, completed_at: ms, deleted_at: null },
        })),
    ]
    await mutateMany(changes)
  }

  it('shows done titles muted without a strikethrough', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => titles(r.container).length === 3)
    expect(r.container.querySelector('[data-task-id] .line-through')).toBeNull()
    expect(r.container.querySelector('[data-task-id] [data-check-mark] svg')).toBeTruthy()
    await r.unmount()
  })

  it('searches the completed tasks and clears from the empty state', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => titles(r.container).length === 3)
    // The search is a header button with its field in a popover (rows-one-system D5).
    await click(r.container.querySelector<HTMLElement>('button[data-completed-search]')!)
    await waitFor(() => !!document.querySelector('input[type="search"][aria-label="Search completed tasks"]'), 'the search field')
    const search = document.querySelector<HTMLInputElement>('input[type="search"][aria-label="Search completed tasks"]')!
    await typeInto(search, 'slides')
    await waitFor(() => titles(r.container).join() === 'slides')
    expect(r.container.querySelector('button[data-completed-search][data-narrowed]')).toBeTruthy()
    await typeInto(search, 'nothing like this')
    await waitFor(() => titles(r.container).length === 0 && !!r.container.textContent?.includes('Clear'))
    await r.unmount()
  })

  it('groups by project and narrows to the chosen projects', async () => {
    await seed()
    setCompletedDisplay({ groupBy: 'project' })
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => headings(r.container).join() === 'Work,No project')
    expect(titles(r.container)).toEqual(['report', 'slides', 'plants'])
    setCompletedDisplay({ projects: [''] })
    await waitFor(() => headings(r.container).join() === 'No project')
    expect(titles(r.container)).toEqual(['plants'])
    expect(r.container.querySelector('[data-display-trigger][data-narrowed]')).toBeTruthy()
    await r.unmount()
  })

  it('Day, then project draws the day above coloured project blocks; a chip hides a project', async () => {
    await seed()
    setCompletedDisplay({ groupBy: 'day-project' })
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => r.container.querySelectorAll('[data-day-heading]').length === 3)
    expect(headings(r.container)).toEqual(['Work', 'No project', 'Work'])
    const work = r.container.querySelector<HTMLElement>('[data-group$=":work"]')!
    expect(work.style.borderInlineStartColor).toBeTruthy()
    await waitFor(() => !!r.container.querySelector('[data-completed-chip="work"]'))
    await click(r.container.querySelector<HTMLElement>('[data-completed-chip="work"]')!)
    await waitFor(() => titles(r.container).join() === 'plants')
    expect(r.container.querySelector('[data-completed-chip="work"]')!.getAttribute('aria-pressed')).toBe('false')
    await r.unmount()
  })

  it('groups by week, lists oldest first and follows Show on rows (completed-view-options)', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => titles(r.container).length === 3)
    expect(r.container.querySelector('[data-task-id="report"]')?.textContent).toContain('Work')
    setCompletedDisplay({ groupBy: 'week', order: 'oldest', hidden: ['project'] })
    await waitFor(() => titles(r.container).join() === 'slides,plants,report')
    expect(headings(r.container)).toEqual(['This week'])
    expect(r.container.querySelector('[data-task-id="report"]')?.textContent).not.toContain('Work')
    expect(r.container.querySelector('[data-display-trigger][data-narrowed]')).toBeTruthy()
    setCompletedDisplay({ groupBy: 'none' })
    await waitFor(() => headings(r.container).length === 0 && titles(r.container).length === 3)
    await r.unmount()
  })

  it('offers every option in its panel', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => titles(r.container).length === 3)
    await click(r.container.querySelector<HTMLElement>('button[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-completed-order]'), 'the panel')
    const group = document.querySelector<HTMLSelectElement>('[data-completed-group]')!
    expect([...group.options].map((o) => o.value)).toEqual(['day', 'day-project', 'week', 'month', 'project', 'none'])
    await click(document.querySelector<HTMLElement>('[data-display-props] [data-prop="labels"]')!)
    expect(completedDisplay().hidden).toEqual(['labels'])
    expect(document.querySelector('[data-display-props] [data-prop="labels"]')?.getAttribute('aria-pressed')).toBe('false')
    await r.unmount()
  })
})
