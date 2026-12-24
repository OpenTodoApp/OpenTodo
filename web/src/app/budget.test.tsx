// @vitest-environment happy-dom
// The interface budget (OpenSpec change ux-overhaul, design-system "Interface
// budget", app-shell "Three columns, three scrollers"): measurable limits every
// screen change must stay inside. Two of them are checked here over seeded
// fixtures; the last one (primary sidebar items) arrives with task 4.1.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTaskOpen } from '../lib/userPrefs'
import { db } from '../lib/db'
import { setDateTime } from '../lib/dates'
import { createComment } from '../lib/comments'
import { setCurrentUserId } from '../lib/sharing'
import { createLabel } from '../lib/labels'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { saveViewMode } from '../lib/sections'
import type { User } from '../lib/types'
import { render, waitFor, minWidthPx } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { TaskListView } from './TaskListView'
// The limits, shared with the interface audit tour (scripts/ux-audit, ux-audit-three-widths D2).
import budget from './budget.json'


const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

/** At most the sidebar, the content column and the panel scroll vertically. */
export const MAX_SCROLLERS = budget.MAX_SCROLLERS
/** Above the first task of a list: the header and the quick add, nothing else. */
export const MAX_CHROME_ROWS = budget.MAX_CHROME_ROWS
/** A page header's visible actions, besides its title, overflow menu and Help (interface guide rule 2). */
export const MAX_HEADER_ACTIONS = budget.MAX_HEADER_ACTIONS
/** A task shows at most seven things by default: its facts with a value; an unset one is an item of the Add menu, never a row (interface guide rule 3). */
export const MAX_EMPTY_TASK_ITEMS = budget.MAX_EMPTY_TASK_ITEMS
/** The task page's facts column (task-full-page D1): at most four named groups of at most six rows. */
export const MAX_FACT_GROUPS = budget.MAX_FACT_GROUPS
export const MAX_FACTS_PER_GROUP = budget.MAX_FACTS_PER_GROUP
/** A row in Today: at most five items in its metadata line; the time column and the quiet trailing group are counted apart (rows-v2 D10). */
export const MAX_ROW_META_ITEMS = budget.MAX_ROW_META_ITEMS

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

/** Elements that scroll vertically on their own, outside designated regions and overlays. */
export function scrollers(root: ParentNode): Element[] {
  return [...root.querySelectorAll('*')].filter((el) => /\boverflow-y-auto\b|\boverflow-auto\b|\boverflow-y-scroll\b/.test(el.className) && !el.closest('[data-scroll-y], [data-overlay-root], [data-overlay]'))
}

/** Where a list page's content starts: its first task row, a timeline's grid, a board or a group of sub-projects (rows too). */
const CONTENT = '[data-task-id], [data-timeline] > [role="grid"], [data-board], [data-sub-projects]'

/**
 * The list page's children before the one holding its content, and inside a layout's own
 * wrapper (the timeline) its children before the grid: a row of controls the layout draws
 * above its grid is chrome too (header-diet). An element laid over the grid (\`absolute\`) is not a row.
 */
export function chromeRows(root: ParentNode): Element[] {
  const page = root.querySelector('[data-list-page]')
  if (!page) return []
  const out: Element[] = []
  let level: Element | null = page
  while (level) {
    let next: Element | null = null
    for (const child of level.children) {
      if (child.matches(CONTENT)) return out
      if (child.querySelector(CONTENT)) { next = child; break }
      if (!child.classList.contains('absolute') && !child.classList.contains('sr-only')) out.push(child)
    }
    level = next?.matches('[data-timeline]') ? next : null
  }
  return out
}

/**
 * The controls a page header shows besides its title, its overflow menu and Help: the
 * actions and any control in the lead line (header-diet). Hidden ones (a touch-only
 * button, an active filter's chip that is not there) are not drawn, so they do not count.
 */
export function headerActions(root: ParentNode): Element[] {
  const header = root.querySelector('[data-page-header]')
  if (!header) return []
  return [...header.querySelectorAll('[data-page-actions] button, [data-page-actions] a, [data-page-lead] button')]
    .filter((el) => !el.closest('.hidden, .sr-only, [hidden]') && !el.matches('[aria-haspopup="menu"], [data-help-screen]'))
}

async function seed() {
  const project = await createProject({ name: 'Home' })
  await createLabel({ name: 'errand' })
  for (let i = 0; i < 12; i++) await createTask({ title: `Inbox task ${i}`, due: i % 3 === 0 ? { date: '2026-10-14' } : i % 3 === 1 ? { date: '2026-10-20' } : null })
  for (let i = 0; i < 8; i++) await createTask({ title: `Home task ${i}`, project_id: project, estimate_minutes: 30 })
  return { project }
}

describe('scroll regions', () => {
  it('the shell has at most three vertical scrollers with a task open, in every list view', async () => {
    const { project } = await seed()
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Inbox task 11'))
    expect(scrollers(r.container).length).toBeLessThanOrEqual(MAX_SCROLLERS)
    for (const route of [{ view: 'inbox' } as const, { view: 'today' } as const, { view: 'upcoming' } as const, { view: 'project', id: project } as const]) {
      navigate(route)
      await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
      const row = r.container.querySelector<HTMLElement>('[data-task-id] button.min-w-0')!
      row.click()
      await waitFor(() => !!document.querySelector('[data-detail-for]'))
      const found = scrollers(document.body)
      expect(found.length, `${route.view}: ${found.map((e) => e.className).join(' | ')}`).toBeLessThanOrEqual(MAX_SCROLLERS)
    }
    await r.unmount()
  })
})

describe('the Focus screen (focus-mode)', () => {
  it('Phone width: at most one row of chrome above the stage, and no scroll region of its own', async () => {
    const id = await createTask({ title: 'Write the report', description: Array.from({ length: 80 }, (_, i) => `Line ${i} of long notes.`).join('\n\n') })
    navigate({ view: 'focus', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-focus-timer]'))
    const page = r.container.querySelector('[data-focus]')!
    const before: Element[] = []
    for (const child of page.children) {
      if (child.querySelector('[data-focus-timer]') || child.matches('[data-focus-timer]')) break
      if (!child.classList.contains('sr-only')) before.push(child)
    }
    // The header holds only Back, the title and the menu; below 768 px the shell's bar carries them (focus-redesign D2).
    expect(before.map((e) => e.tagName).filter((x) => x !== 'HEADER')).toEqual([])
    expect(before.length).toBeLessThanOrEqual(1)
    expect(scrollers(page)).toEqual([])
    expect(scrollers(r.container).length).toBeLessThanOrEqual(MAX_SCROLLERS)
    await r.unmount()
  })
})

describe('Statistics (stats-dashboard)', () => {
  it('nothing between the header and the tiles, and no vertical scroll region of its own', async () => {
    await createTask({ title: 'Done', due: { date: '2026-10-13' } })
    navigate({ view: 'stats' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-stats-content] [data-testid="stats-tiles"]'))
    const page = r.container.querySelector('[data-stats-page]')!
    expect([...page.children].map((e) => e.tagName)).toEqual(['HEADER', 'DIV'])
    // The tiles open the well; their details, when shown, sit right under them (statistics-inspect).
    expect(page.children[1].firstElementChild!.firstElementChild!.getAttribute('data-testid')).toBe('stats-tiles')
    expect(scrollers(page)).toEqual([])
    expect(scrollers(r.container).length).toBeLessThanOrEqual(MAX_SCROLLERS)
    await r.unmount()
  })
})

describe('the Plan (planner-view)', () => {
  it('one row of chrome above the columns, and no scroll region of its own', async () => {
    await createTask({ title: 'Planned', due: { date: '2026-10-15' }, estimate_minutes: 30 })
    navigate({ view: 'plan' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!r.container.querySelector('[data-plan-grid] [data-plan-task]'))
    const page = r.container.querySelector('[data-calendar-page="plan"]')!
    const before: Element[] = []
    for (const child of page.children) {
      if (child.matches('[data-plan-grid], [data-plan-agenda]')) break
      if (!child.classList.contains('sr-only')) before.push(child)
    }
    // The header holds only Back, the title and the menu; below 768 px the shell's bar carries them (focus-redesign D2).
    expect(before.map((e) => e.tagName).filter((x) => x !== 'HEADER')).toEqual([])
    expect(before.length).toBeLessThanOrEqual(1)
    expect(scrollers(page)).toEqual([])
    expect(scrollers(r.container).length).toBeLessThanOrEqual(MAX_SCROLLERS)
    await r.unmount()
  })
})

describe('chrome above the first task', () => {
  it('flat lists have the header and the quick add only', async () => {
    await seed()
    for (const route of [{ view: 'inbox' } as const, { view: 'today' } as const, { view: 'upcoming' } as const]) {
      const r = await render(<TaskListView route={route} />)
      await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
      const rows = chromeRows(r.container)
      expect(rows.length, `${route.view}: ${rows.map((e) => e.outerHTML.slice(0, 60)).join(' | ')}`).toBeLessThanOrEqual(MAX_CHROME_ROWS)
      await r.unmount()
    }
  })

  // header-diet: the project page had an allowance of three rows, so an empty note's "Add a note" line fitted it, and the
  // timeline's zoom, range and hint rows sat inside its own wrapper, which counted as content. Every layout of an editable
  // project with an empty note (the seed's) now has the header and the quick add only, and its header two actions at most.
  it('a project in every layout has the header and the quick add only, and at most two actions in its header (header-diet)', async () => {
    const { project } = await seed()
    for (const mode of ['list', 'board', 'timeline'] as const) {
      await saveViewMode(project, mode)
      const r = await render(<TaskListView route={{ view: 'project', id: project }} />)
      await waitFor(() => !!r.container.querySelector(CONTENT), mode)
      const rows = chromeRows(r.container)
      expect(rows.length, `${mode}: ${rows.map((e) => e.outerHTML.slice(0, 80)).join(' | ')}`).toBeLessThanOrEqual(MAX_CHROME_ROWS)
      const actions = headerActions(r.container)
      expect(actions.length, `${mode}: ${actions.map((e) => e.outerHTML.slice(0, 80)).join(' | ')}`).toBeLessThanOrEqual(MAX_HEADER_ACTIONS)
      await r.unmount()
    }
  })

  it('no help control inside the list page outside the page header: the quick add has none (lean-chrome D1)', async () => {
    const { project } = await seed()
    for (const route of [{ view: 'inbox' } as const, { view: 'today' } as const, { view: 'upcoming' } as const, { view: 'project', id: project } as const]) {
      const r = await render(<TaskListView route={route} />)
      await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
      const page = r.container.querySelector('[data-list-page]')!
      const header = page.firstElementChild!
      const strays = [...page.querySelectorAll('[data-help-screen]')].filter((el) => !header.contains(el))
      expect(strays.map((e) => e.outerHTML.slice(0, 80)), route.view).toEqual([])
      await r.unmount()
    }
  })

  it('a fresh account\'s Inbox holds the header, the quick add and the empty view only; no start guide inside it (lean-chrome D9)', async () => {
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => !!r.container.querySelector('[data-empty-state="inbox"]'))
    const page = r.container.querySelector('[data-list-page]')!
    const before: Element[] = []
    for (const child of page.children) {
      if (child.matches('[data-empty-state]') || child.querySelector('[data-empty-state]')) break
      before.push(child)
    }
    expect(before.length, before.map((e) => e.outerHTML.slice(0, 60)).join(' | ')).toBeLessThanOrEqual(MAX_CHROME_ROWS)
    expect(page.querySelector('[data-first-run]')).toBeNull()
    await r.unmount()
  })

  it('catches a banner injected between the header and the list', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
    const page = r.container.querySelector('[data-list-page]')!
    const banner = document.createElement('div')
    banner.textContent = 'Try the new thing'
    page.insertBefore(banner, page.children[2])
    expect(chromeRows(r.container).length).toBeGreaterThan(MAX_CHROME_ROWS)
    await r.unmount()
  })
})

describe('visible properties', () => {
  it('an empty task page shows at most seven facts, each with a value, in at most four groups of at most six rows, and one Add menu', async () => {
    // A project's list: the Inbox keeps its task beside the list from 1024 px instead (inbox-split).
    const pid = await createProject({ name: 'Home' })
    await createTask({ title: 'Blank', project_id: pid })
    navigate({ view: 'project', id: pid })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Blank'))
    r.container.querySelector<HTMLElement>('[data-task-id] button.min-w-0')!.click()
    await waitFor(() => !!document.querySelector('[data-task-page] [data-facts]'))
    const groups = [...document.querySelectorAll('[data-task-page] [data-fact-group]')]
    expect(groups.length).toBeLessThanOrEqual(MAX_FACT_GROUPS)
    for (const g of groups) expect(g.querySelectorAll('[data-fact]').length, g.getAttribute('data-fact-group')!).toBeLessThanOrEqual(MAX_FACTS_PER_GROUP)
    // Every row counts. The check used to skip the rows in the quiet tone, so a column of
    // eleven unset actions ("Set a deadline", "Add a place") passed it (task-facts-set-only).
    const rows = [...document.querySelectorAll('[data-task-page] [data-fact]')]
    expect(rows.length, rows.map((e) => e.textContent).join(' | ')).toBeLessThanOrEqual(MAX_EMPTY_TASK_ITEMS)
    // An unset fact is an item of the one Add menu, not a row.
    expect(document.querySelectorAll('[data-task-page] [data-fact] [data-part].text-faint')).toHaveLength(0)
    expect(document.querySelectorAll('[data-task-page] [data-add-property]')).toHaveLength(1)
    await r.unmount()
  })

  it('an empty task in the panel shows no more facet lines than before the timeline: Where, When and How (task-panel-timeline D7)', async () => {
    await createTask({ title: 'Blank' })
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Blank'))
    r.container.querySelector<HTMLElement>('[data-task-id] button.min-w-0')!.click()
    await waitFor(() => !!document.querySelector('[data-detail-for] [data-facets] [data-facet]'))
    const lines = [...document.querySelectorAll('[data-detail-for] [data-facets] [data-facet]')].map((e) => e.getAttribute('data-facet'))
    expect(lines).toEqual(['where', 'when', 'how'])
    // No Labels line without a label, no tracked part without time; the timeline replaced the tab row.
    expect(document.querySelector('[data-detail-for] [data-part="tracked"]')).toBeNull()
    expect(document.querySelector('[data-detail-for] [role="tablist"]')).toBeNull()
    expect(document.querySelectorAll('[data-detail-for] [data-timeline-bar]')).toHaveLength(1)
    await r.unmount()
  })

  it('a busy row in Today shows at most five property items, its time in the column, the project in its cell and the counts beside the title', async () => {
    const project = await createProject({ name: 'Home' })
    const labels = [await createLabel({ name: 'errand' }), await createLabel({ name: 'call' }), await createLabel({ name: 'home' })]
    const id = await createTask({ title: 'Busy', project_id: project, due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 30, labels })
    await createTask({ title: 'Sub one', project_id: project, parent_id: id })
    await createTask({ title: 'Sub two', project_id: project, parent_id: id })
    await setCurrentUserId('u1')
    await createComment({ taskId: id, body: 'A note' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"] [data-row-counts] [data-comments]`), 'the busy row with its counts')
    const row = r.container.querySelector(`[data-task-id="${id}"]`)!
    const items = [...row.querySelectorAll('[data-row-meta] :is([data-row-item], [data-row-labels])')]
    expect(items.length, items.map((e) => e.outerHTML.slice(0, 60)).join(' | ')).toBeLessThanOrEqual(MAX_ROW_META_ITEMS)
    expect(row.querySelector('[data-row-time]')!.textContent).toBe('10:00')
    expect(row.querySelector('[data-row-cell="project"] [data-project]')!.textContent).toBe('Home')
    expect(row.querySelector('[data-row-head] [data-row-counts] [data-progress]')).toBeTruthy()
    await r.unmount()
  })

  it('an origin keeps a busy row inside the budget: the chip is quiet, outside the metadata line (task-origin)', async () => {
    const project = await createProject({ name: 'Home' })
    const labels = [await createLabel({ name: 'errand' }), await createLabel({ name: 'call' })]
    const id = await createTask({ title: 'Captured', project_id: project, due: { date: '2026-10-14', time: '10:00' }, estimate_minutes: 30, labels,
      origin: { kind: 'issue', provider: 'github', id: 'o/r#7', url: 'https://github.com/o/r/issues/7' } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"] [data-origin]`), 'the row with its origin chip')
    const row = r.container.querySelector(`[data-task-id="${id}"]`)!
    expect(row.querySelectorAll('[data-row-meta] :is([data-row-item], [data-row-labels])').length).toBeLessThanOrEqual(MAX_ROW_META_ITEMS)
    expect(row.querySelector('[data-row-meta] [data-origin]')).toBeNull()
    expect(row.querySelector('[data-row-trailing] [data-origin] .text-faint')).toBeTruthy()
    await r.unmount()
  })

  it('focus not obscured: the content scroller keeps room for a toast and the selection bar (rows-v2 D7)', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const content = r.container.querySelector('#content')!
    expect(content.className).toContain('scroll-pb-(--list-scroll-pad)')
    const css = (await import('../index.css?raw')).default
    expect(css).toMatch(/--list-scroll-pad:\s*8rem/)
    await r.unmount()
  })
})

// The phone (phone-v2 D1, D2, D10): the bar and the quick add, two rows, and the add button never covers a row.
describe('on a phone (390 px)', () => {
  const original = window.matchMedia
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({
      matches: minWidthPx(q) <= 390 && !/pointer:\s*fine/.test(q), media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
  })
  afterEach(() => { window.matchMedia = original })

  // header-diet: the index pages are not lists (no [data-list-page]), so the chrome count never looked at them: a
  // bare count, a row of create buttons, an empty Archived tab and a table header sat between the bar and the first name.
  it('Projects, Labels and Views have the bar and their content: no bare count, no button row, no empty tab, no table header (header-diet)', async () => {
    await seed()
    for (const [route, name] of [[{ view: 'projects' }, 'Projects'], [{ view: 'labels' }, 'Labels'], [{ view: 'views' }, 'Views']] as const) {
      navigate(route)
      const r = await render(<Shell user={user} onLogout={() => {}} />)
      await waitFor(() => document.querySelector('[data-phone-head] [data-page-title]')?.textContent === name, name)
      const head = document.querySelector('[data-phone-head]')!
      expect(head.querySelector('[data-phone-summary]'), `${name}: a bare count`).toBeNull()
      expect(head.querySelector('[data-page-actions]'), `${name}: a row of buttons`).toBeNull()
      // One add, in the bar.
      expect(document.querySelectorAll('[data-phone-header] button[aria-label^="New "]'), name).toHaveLength(1)
      if (route.view === 'projects') {
        // The Projects tab is cards on a phone (calm-mobile): no tabs, no table.
        await waitFor(() => !!document.querySelector('[data-project-card]'), 'the projects')
        expect(document.querySelector('[role="tab"]'), 'an empty Archived tab').toBeNull()
        expect(document.querySelector('[data-projects-table]')).toBeNull()
      }
      await r.unmount()
    }
  })

  it('Today, the Inbox and a project show nothing between the bar and the quick add', async () => {
    const { project } = await seed()
    for (const route of [{ view: 'inbox' } as const, { view: 'today' } as const, { view: 'project', id: project } as const]) {
      const r = await render(<TaskListView route={route} />)
      await waitFor(() => r.container.querySelectorAll('[data-task-id]').length > 0)
      // Today's head (title, date, briefing) is its header, in the page on a phone (precision-phone D1).
      const rows = chromeRows(r.container).filter((e) => !e.matches('[data-page-head="day"]'))
      if (route.view === 'today') expect(r.container.querySelector('[data-list-page] > [data-page-head="day"] h1')?.textContent).toBe('Today')
      expect(rows.map((e) => e.outerHTML.slice(0, 120)), route.view).toEqual([rows[0].outerHTML.slice(0, 120)])
      expect(rows[0].querySelector('[role="combobox"]'), route.view).toBeTruthy()
      await r.unmount()
    }
  })

  it('the bar holds Process the Inbox; its overflow lists Select tasks, and Today\'s lists Display mode', async () => {
    await seed()
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-phone-header] [data-triage-start]'))
    expect(document.querySelectorAll('[data-triage-start]')).toHaveLength(1)
    const more = () => document.querySelector<HTMLButtonElement>('[data-phone-header] [data-inbox-menu], [data-phone-header] button[aria-label="More actions"]')
    await waitFor(() => !!more())
    more()!.click()
    await waitFor(() => !!document.querySelector('[data-phone-item="select"]'))
    await r.unmount()
    navigate({ view: 'today' })
    const today = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!more())
    more()!.click()
    await waitFor(() => !!document.querySelector('[data-phone-item="display"]'))
    await today.unmount()
  })

  it('a project\'s bar has no Filter button: the menu lists the filter, and the active one is a chip in the bar (phone-bar-overflow)', async () => {
    const { project } = await seed()
    await createTask({ title: 'Quick call', project_id: project, estimate_minutes: 10 })
    navigate({ view: 'project', id: project })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const bar = () => document.querySelector('[data-phone-header]')!
    const menu = () => document.querySelector<HTMLButtonElement>('[data-phone-header] button[aria-label="Project menu"]')
    await waitFor(() => !!menu() && document.querySelectorAll('[data-task-id]').length === 9)
    expect(bar().querySelector('button[aria-label="Filter"]')).toBeNull()
    expect(bar().querySelector('[data-duration-active]')).toBeNull()
    // The quick filters are Filter…'s first choices, never a second copy in the project menu (menus-one-order).
    const filter = () => document.querySelector<HTMLButtonElement>('[data-menu-label="Filter…"]')
    const choice = () => document.querySelector<HTMLButtonElement>('[role="menuitemcheckbox"][data-menu-label="Quick wins"]')
    menu()!.click()
    await waitFor(() => !!filter())
    expect(choice()).toBeNull()
    filter()!.click()
    await waitFor(() => !!choice())
    expect(choice()!.getAttribute('aria-checked')).toBe('false')
    choice()!.click()
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 1)
    expect(bar().querySelector('[data-duration-active]')!.textContent).toBe('Quick wins')
    menu()!.click()
    await waitFor(() => !!filter())
    filter()!.click()
    await waitFor(() => choice()?.getAttribute('aria-checked') === 'true')
    bar().querySelector<HTMLButtonElement>('[data-clear-duration]')!.click()
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 9)
    expect(bar().querySelector('[data-duration-active]')).toBeNull()
    await r.unmount()
  })

  it('the Inbox lists only its own tasks: no group or subtitle for planned tasks without a project (inbox-only-inbox)', async () => {
    await seed()
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => document.querySelectorAll('[data-task-id]').length === 4)
    expect(document.querySelector('[data-group="planned"]')).toBeNull()
    expect(document.querySelector('[data-phone-subtitle] [data-planned-line]')).toBeNull()
    expect(document.querySelector('[data-planned-line]')).toBeNull()
    await r.unmount()
  })

  it('the content scroller reserves the add button\'s footprint below the last row', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    const content = r.container.querySelector('#content')!
    expect(content.getAttribute('data-add-room')).toBe('true')
    // The floating tab bar's room and the add button's gap are the scroller's own padding (phone-modern-look D1).
    expect((content as HTMLElement).style.paddingBottom).toContain('var(--add-room)')
    const css = (await import('../index.css?raw')).default
    expect(css).toMatch(/--add-room:\s*1rem/)
    // A page that fills the column and scrolls inside itself takes the room back and ends its scroller with it (phone-fab-scroll-room).
    expect(css).toContain('#content[data-add-room] > .page-fill { height: calc(100% + var(--add-room)); margin-bottom: calc(-1 * var(--add-room)); }')
    expect(css).toContain('#content[data-add-room] .add-room-end { padding-bottom: var(--add-room); }')
    // The toast sits above the floating tab bar and the add button beside it (4 rem) with a 1.25 rem gap, never on a row's last line.
    expect(document.documentElement.style.getPropertyValue('--toast-lift')).toBe('5.25rem')
    await r.unmount()
  })
})

// These tests open tasks as pages: the side panel became the default with calm-precise-desktop (D6).
beforeEach(async () => { await setTaskOpen('page') })
