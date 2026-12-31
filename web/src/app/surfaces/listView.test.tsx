// @vitest-environment happy-dom
// The `list` view against the lists the web app draws (native-lists-android task 1.3): for a
// seeded account, the Inbox, Upcoming, a project and a label give the same groups, in the same
// order, with the same rows as the list on screen; a project's section fold reads as the list
// folds it and the fold intent writes it; a board is not native.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { publishEncryption } from '../../lib/e2ee'
import { createLabel } from '../../lib/labels'
import { setListDisplay } from '../../lib/listDisplay'
import { createProject, createTask, resetDeviceId, updateProject } from '../../lib/ops'
import { createSection, saveViewMode, setSectionCollapsed } from '../../lib/sections'
import { mockFetch, noPublicLinks, render, waitFor } from '../../ui/test-utils'
import type { ShellListView } from '../../generated/bridge'
import { defaults, swipeSettings } from '../swipeSettings'
import { prune } from '../../lib/shellChannel'
import { validate } from '../../generated/bridgeSchema'
import { resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import type { ListRoute } from '../task-list/useListModel'
import { toggleCollapsed } from '../task-list/collapsedRows'
import { useListView, type LiveList } from './useListView'
import { routePath } from '../router'

let n = 0
let live: LiveList | null = null

function Probe({ path }: { path: string }) {
  live = useListView(path)
  return null
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 8, 0))
  useDatabase(`list-view-${Date.now()}-${n++}`)
  resetDeviceId()
  mockFetch(noPublicLinks)
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'MD', hour12: false, weekStart: 1 })
  live = null
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  resetPanel()
  publishEncryption({ enabled: false, unlocked: false })
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const step = () => vi.setSystemTime(new Date(Date.now() + 1))
const groupsOnScreen = () => [...document.querySelectorAll<HTMLElement>('[data-task-id]')]
  .map((e) => e.querySelector<HTMLElement>('[data-row-title]')?.textContent?.trim() ?? '')
const titlesSent = (v: ShellListView) => v.sections.filter((s) => !s.folded).flatMap((s) => s.rows.map((r) => r.title))

async function seed() {
  const work = await createProject({ name: 'Work', color: 'blue' }); step()
  const later = await createSection(work, 'Later'); step()
  const home = await createLabel({ name: 'Home', color: 'green' }); step()
  await createTask({ title: 'Sort the mail' }); step()
  await createTask({ title: 'Read the letter' }); step()
  await createTask({ title: 'Call Ada', due: { date: '2026-10-31' } }); step()
  await createTask({ title: 'Book dentist', due: { date: '2026-11-02' }, labels: [home] }); step()
  await createTask({ title: 'Write report', project_id: work, labels: [home] }); step()
  await createTask({ title: 'Plan offsite', project_id: work, section_id: later }); step()
  return { work, later, home }
}

async function open(route: ListRoute) {
  const r = await render(<><TaskListView route={route} /><Probe path={routePath(route)} /></>)
  mounted.push(r)
}

async function same(route: ListRoute, expected: string) {
  await open(route)
  await waitFor(() => !!live?.view && groupsOnScreen().includes(expected) && titlesSent(live.view).includes(expected), 'the view and the list')
  const view = live!.view!
  expect(view.native).toBe(true)
  expect(titlesSent(view)).toEqual(groupsOnScreen())
  return view
}

describe('the list view', () => {
  it('updates custom swipes on the same native list without changing its menu or legacy rows', async () => {
    await seed()
    const first = await same({ view: 'inbox' }, 'Sort the mail')
    const row = () => live!.view!.sections.flatMap(s => s.rows)[0]
    const before = row()
    expect(before.swipeLeft).toBeUndefined()
    try {
      swipeSettings.set({ left: ['tomorrow', 'labels', 'delete'], right: [] })
      await waitFor(() => live?.view !== first, 'a new row publication')
      expect(live?.view?.native).toBe(true)
      expect(row().swipeLeft?.primary?.id).toBe('tomorrow')
      expect(row().swipeLeft?.more.map(a => a.id)).toEqual(['labels', 'delete'])
      expect(row().swipeRight).toEqual({ more: [] })
      expect(row().actions).toEqual(before.actions)
      expect(validate('ShellListView', live!.view)).toBeNull()
      expect(prune('ShellRowView', row(), 3)).toEqual(before)
      swipeSettings.set(defaults)
      await waitFor(() => !row().swipeLeft, 'back to defaults')
      expect(row()).toEqual(before)
    } finally {
      swipeSettings.set(defaults)
    }
  })

  it('holds the rows the web Inbox draws, in its order', async () => {
    await seed()
    const view = await same({ view: 'inbox' }, 'Sort the mail')
    expect(view.title).toBe('Inbox')
    expect(view.strip).toBeUndefined()
    const row = view.sections.flatMap((s) => s.rows)[0]
    expect(row.actions.map((a) => a.id)).toContain('move')
    expect(row.actions.find((a) => a.id === 'move')!.task).toEqual({ action: 'sheet', ids: [row.id], sheet: 'move' })
    // Process, as the phone's bar offers it while the Inbox holds tasks (native-lists-polish D1).
    expect(view.primary).toEqual({ label: 'Process', icon: 'inbox', route: '/triage' })
    expect(view.menu.map((a) => a.id)).toEqual(['select', 'display', 'more'])
  })

  it('folds a parent’s subtasks where the web list folds them (native-lists-polish D2)', async () => {
    const { work } = await seed()
    const parentId = await createTask({ title: 'Pack the boxes', project_id: work }); step()
    await createTask({ title: 'Draft the outline', project_id: work, parent_id: parentId }); step()
    const view = await same({ view: 'project', id: work }, 'Draft the outline')
    expect(view.sections.flatMap((s) => s.rows).find((r) => r.id === parentId)?.fold).toEqual({ open: true, collapse: 'Collapse subtasks', expand: 'Expand subtasks' })
    toggleCollapsed(parentId, true)
    await waitFor(() => !titlesSent(live!.view!).includes('Draft the outline'), 'the subtask folded')
    expect(groupsOnScreen()).not.toContain('Draft the outline')
    expect(live!.view!.sections.flatMap((s) => s.rows).find((r) => r.id === parentId)?.fold).toMatchObject({ open: false })
    toggleCollapsed(parentId, false)
  })

  it('folds Upcoming’s nested subtasks when Nest subtasks is on (nest-subtasks-more-views)', async () => {
    await seed()
    const parentId = await createTask({ title: 'Plan trip', due: { date: '2026-10-31' } }); step()
    const childId = await createTask({ title: 'Book flights', due: { date: '2026-10-31' }, parent_id: parentId }); step()
    await setListDisplay({ kind: 'upcoming' }, { subtasks: true })
    const view = await same({ view: 'upcoming' }, 'Book flights')
    const rows = view.sections.flatMap((s) => s.rows)
    expect(rows.find((r) => r.id === parentId)?.fold).toEqual({ open: true, collapse: 'Collapse subtasks', expand: 'Expand subtasks' })
    expect(rows.find((r) => r.id === childId)?.depth).toBe(1)
    toggleCollapsed(parentId, true)
    await waitFor(() => !titlesSent(live!.view!).includes('Book flights'), 'the subtask folded')
    expect(live!.view!.sections.flatMap((s) => s.rows).find((r) => r.id === parentId)?.fold).toMatchObject({ open: false })
    toggleCollapsed(parentId, false)
  })

  it('gives Upcoming its week, a day only where it has tasks', async () => {
    await seed()
    const view = await same({ view: 'upcoming' }, 'Call Ada')
    expect(view.strip).toHaveLength(7)
    expect(view.strip![0]).toMatchObject({ id: '2026-10-31', count: 1 })
    expect(view.strip![1]).toMatchObject({ id: '2026-11-01', count: 0 })
    expect(view.strip![0].a11y).toContain('1 task')
  })

  it('lets a drag reorder the sections the web list reorders, in a shell that sends the route (native-list-reorder)', async () => {
    const { work, home } = await seed()
    const sections = async (route: ListRoute, expected: string) => (await same(route, expected)).sections.filter((s) => s.rows.length)
    // An older shell sends no route with `reorder`: nothing moves.
    expect((await sections({ view: 'inbox' }, 'Sort the mail')).every((s) => !s.reorderable)).toBe(true)
    for (const r of mounted.splice(0)) await r.unmount()
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['list-reorder'] }
    try {
      const inbox = await sections({ view: 'inbox' }, 'Sort the mail')
      expect(inbox.every((s) => s.reorderable)).toBe(true)
      const rows = inbox.flatMap((s) => s.rows)
      const [sort, read] = [rows.find((x) => x.title === 'Sort the mail')!, rows.find((x) => x.title === 'Read the letter')!]
      // Move up and Move down name the list (native-row-menu); Move up writes the order as a drag does.
      expect(read.actions.find((a) => a.id === 'move-up')!.task).toEqual({ action: 'move-up', ids: [read.id], route: routePath({ view: 'inbox' }) })
      expect(await live!.step(sort.id, 1)).toBeTruthy()
      await waitFor(() => titlesSent(live!.view!).indexOf('Read the letter') < titlesSent(live!.view!).indexOf('Sort the mail'), 'the step')
      expect(await live!.step(sort.id, -1)).toBeTruthy()
      await waitFor(() => titlesSent(live!.view!).indexOf('Sort the mail') < titlesSent(live!.view!).indexOf('Read the letter'), 'the step back')
      // Read the letter dropped above Sort the mail: the web list shows the same order.
      expect(await live!.reorder(read.id, undefined, sort.id)).toBeTruthy()
      await waitFor(() => titlesSent(live!.view!).indexOf('Read the letter') < titlesSent(live!.view!).indexOf('Sort the mail'), 'the new order')
      await waitFor(() => groupsOnScreen().indexOf('Read the letter') < groupsOnScreen().indexOf('Sort the mail'), 'the web list too')
      for (const r of mounted.splice(0)) await r.unmount()
      // Upcoming: its days of the day order.
      const days = await sections({ view: 'upcoming' }, 'Call Ada')
      expect(days.find((s) => s.rows.some((x) => x.title === 'Call Ada'))?.reorderable).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      expect((await sections({ view: 'project', id: work }, 'Write report')).every((s) => s.reorderable)).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      expect((await sections({ view: 'label', id: home }, 'Write report')).every((s) => s.reorderable)).toBe(true)
    } finally {
      delete window.opentodoShell
    }
  })

  it('lets a row be dragged into another section where the web list does, in a shell that moves rows across (native-list-move)', async () => {
    const { work, home } = await seed()
    const sections = async (route: ListRoute, expected: string) => (await same(route, expected)).sections.filter((s) => s.rows.length)
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['list-reorder'] }
    try {
      // A shell that only reorders: no section takes another's rows.
      expect((await sections({ view: 'project', id: work }, 'Write report')).some((s) => s.across)).toBe(false)
      for (const r of mounted.splice(0)) await r.unmount()
      window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['list-reorder', 'list-move'] }
      expect((await sections({ view: 'project', id: work }, 'Write report')).every((s) => s.across)).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      const days = await sections({ view: 'upcoming' }, 'Call Ada')
      expect(days.find((s) => s.rows.some((x) => x.title === 'Call Ada'))?.across).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      // A label's groups keep their rows.
      expect((await sections({ view: 'label', id: home }, 'Write report')).some((s) => s.across)).toBe(false)
    } finally {
      delete window.opentodoShell
    }
  })

  it('selects on the native screen and drags ticked rows together where the web list does, in a shell that selects (native-list-select)', async () => {
    const { work, home } = await seed()
    const view = async (route: ListRoute, expected: string) => same(route, expected)
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['list-reorder', 'list-move'] }
    try {
      // A shell that does not select: the web list's selection, as before.
      const before = await view({ view: 'project', id: work }, 'Write report')
      expect(before.select).toBeUndefined()
      expect(before.sections.some((s) => s.together)).toBe(false)
      for (const r of mounted.splice(0)) await r.unmount()
      window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['list-reorder', 'list-move', 'list-select'] }
      const project = await view({ view: 'project', id: work }, 'Write report')
      expect(project.select?.title).toBe('{count} selected')
      expect(project.select?.done).toBe('Done')
      expect(project.select?.actions.map((a) => a.id)).toEqual(['complete', 'more', 'delete'])
      expect(project.select?.actions[1].task).toEqual({ action: 'sheet', ids: [], sheet: 'select', view: 'project' })
      expect(project.sections.filter((s) => s.rows.length).every((s) => s.together)).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      const days = (await view({ view: 'upcoming' }, 'Call Ada')).sections
      expect(days.find((s) => s.rows.some((x) => x.title === 'Call Ada'))?.together).toBe(true)
      for (const r of mounted.splice(0)) await r.unmount()
      // A label selects, but its groups keep their rows.
      const label = await view({ view: 'label', id: home }, 'Write report')
      expect(label.select).toBeDefined()
      expect(label.sections.some((s) => s.together)).toBe(false)
    } finally {
      delete window.opentodoShell
    }
  })

  it('gives a project its colour and sections, and folds a section where the list does', async () => {
    const { work } = await seed()
    const view = await same({ view: 'project', id: work }, 'Write report')
    expect(view.title).toBe('Work')
    expect(view.hue).toMatch(/^#[0-9a-f]{6}$/i)
    expect(view.sections.map((s) => s.title)).toContain('Later')
    expect(live!.fold(view.sections.find((s) => s.title === 'Later')!.id, false)).toBe(true)
    await waitFor(() => !!live?.view?.sections.find((s) => s.title === 'Later')?.folded, 'the fold')
    expect(titlesSent(live!.view!)).not.toContain('Plan offsite')
    // A project's own list does not name it on each row, as the phone list (3.2).
    expect(view.sections.flatMap((s) => s.rows).flatMap((r) => r.facts).some((f) => f.kind === 'project')).toBe(false)
    expect(view.sections.find((s) => s.title === 'Later')!.a11y).toMatch(/^Later, \d+ open tasks?$/)
    // Its dot, its line, a section's add and the other layouts (native-lists-polish D3 to D5).
    expect(view.mark).toBe(view.hue)
    expect(view.subtitle).toBe('0% done')
    expect(view.sections.find((s) => s.title === 'Later')!.add).toBe('Add a task to Later')
    expect(view.menu.map((a) => a.id)).toEqual(['select', 'display', 'layout:board', 'layout:timeline', 'layout:calendar', 'add-section', 'more'])
    expect(view.menu.find((a) => a.id === 'layout:board')!.task).toEqual({ action: 'layout', ids: [], layout: 'board', route: `/project/${work}` })
    // The web project's menu, a new section and each section's menu over the list (native-list-menus D1, D2).
    expect(view.menu.find((a) => a.id === 'add-section')!.task).toEqual({ action: 'add-section', ids: [], section: work })
    expect(view.menu.at(-1)).toEqual({ id: 'more', label: 'More options', icon: 'ellipsis', task: { action: 'menu', ids: [] } })
    const later = view.sections.find((s) => s.title === 'Later')!
    expect(later.menu).toEqual({ id: 'section-menu', label: 'Section menu for Later', icon: 'ellipsis', task: { action: 'section-menu', ids: [], section: later.id.replace('section:', '') } })
  })

  it('sends the project note as plain text, from the first line with something to show', async () => {
    const work = await createProject({ name: 'Work' }); step()
    await updateProject(work, { description: '---\n\n**Goal:** see [Venue plan](https://example.org/p)\nmore' }); step()
    await createTask({ title: 'Buy primer', project_id: work })
    await render(<Probe path={`/project/${work}`} />).then((r) => mounted.push(r))
    const note = () => live?.view?.cards?.find((c) => c.kind === 'note')
    await waitFor(() => !!note(), 'the note card')
    expect(note()!.title).toBe('Goal: see Venue plan')
  })

  it('sends no empty state for a project led by its sub-projects (#3180)', async () => {
    const home = await createProject({ name: 'Home' }); step()
    const garden = await createProject({ name: 'Garden', parent_id: home }); step()
    await createTask({ title: 'Mow', project_id: garden }); step()
    await render(<Probe path={`/project/${home}`} />).then((r) => mounted.push(r))
    await waitFor(() => !!live?.view?.sections.some((s) => s.title === 'Sub-projects'), 'the Sub-projects section')
    expect(live!.view!.empty).toBeUndefined()
    const errands = await createProject({ name: 'Errands' }); step()
    await render(<Probe path={`/project/${errands}`} />).then((r) => mounted.push(r))
    await waitFor(() => live?.view?.title === 'Errands' && !!live.view.empty, 'a leaf project\'s empty state')
  })

  it('gives a label its colour and rows', async () => {
    const { home } = await seed()
    const view = await same({ view: 'label', id: home }, 'Write report')
    expect(view.title).toBe('Home')
    expect(view.hue).toMatch(/^#[0-9a-f]{6}$/i)
    // Nor a label's own name, or the project (3.2).
    const facts = view.sections.flatMap((s) => s.rows).flatMap((r) => r.facts)
    expect(facts.some((f) => f.kind === 'labels' || f.kind === 'project')).toBe(false)
  })

  it('says a board is not native', async () => {
    const { work, later } = await seed()
    await setSectionCollapsed(work, later, false)
    await saveViewMode(work, 'board')
    await render(<Probe path={`/project/${work}`} />).then((r) => mounted.push(r))
    await waitFor(() => live?.view?.native === false, 'the board')
    expect(live!.view!.sections).toEqual([])
  })

  it('draws a board as its columns in a shell that draws one (native-board)', async () => {
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['board-native'] }
    try {
      const { work } = await seed()
      await saveViewMode(work, 'board')
      await render(<Probe path={`/project/${work}`} />).then((r) => mounted.push(r))
      await waitFor(() => live?.view?.board === true, 'the board')
      const view = live!.view!
      expect(validate('ShellListView', view)).toBeNull()
      expect(view.native).toBe(true)
      expect(view.sections.map((s) => [s.title, s.rows.map((r) => r.title)])).toEqual([['No section', ['Write report']], ['Later', ['Plan offsite']]])
      expect(view.sections.every((s) => !s.reorderable && !s.across)).toBe(true)
      expect(view.sections[1].add).toBe('Add a task to Later')
      expect(view.menu.map((a) => a.id)).toContain('layout:list')
      expect(view.menu.map((a) => a.id)).not.toContain('layout:board')
    } finally { delete window.opentodoShell }
  })

  it('moves a card to another column of the native board as the web board drops it (native-board D3)', async () => {
    window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.26.0', capabilities: ['board-native', 'list-move'] }
    try {
      const { work, later } = await seed()
      await saveViewMode(work, 'board')
      await render(<Probe path={`/project/${work}`} />).then((r) => mounted.push(r))
      await waitFor(() => live?.view?.board === true, 'the board')
      const view = live!.view!
      expect(view.sections.map((s) => [s.id, !!s.across])).toEqual([['section:', true], [`section:${later}`, true]])
      const report = view.sections[0].rows[0]
      expect(await live!.reorder(report.id, view.sections[1].rows[0].id, undefined, `section:${later}`)).toBeTruthy()
      // No section empties and leaves the board, as the web board's column does.
      await waitFor(() => live!.view!.sections.find((s) => s.title === 'Later')!.rows.some((r) => r.title === 'Write report'), 'the move')
      expect(live!.view!.sections.map((s) => s.title)).toEqual(['Later'])
    } finally { delete window.opentodoShell }
  })
})
