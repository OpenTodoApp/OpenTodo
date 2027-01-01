// @vitest-environment happy-dom
// All workspaces in the app (OpenSpec change all-workspaces, tasks 2.2, 2.3, 2.5, 2.6,
// 3.1, 3.2, 4.1): the switcher's choice, the sidebar's three destinations, the
// combined Today with each task's workspace on its chip, the Calendar's switches,
// "*" in the Calendars menu, leaving through an entity, and the Settings switch.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta, setMeta } from '../lib/db'
import { applyOps, completeTask, createProject, createTask, resetDeviceId } from '../lib/ops'
import type { User, Workspace, WorkspaceMember } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { ALL_WORKSPACES, CURRENT_WORKSPACE_KEY, readWorkspaceState, switchTo } from '../lib/workspaces'
import { click, mockFetch, noPublicLinks, render, visibleText, waitFor } from '../ui/test-utils'
import { AllWorkspacesEmpty } from './AllWorkspacesEmpty'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'
import { commands } from './palette/registry'
import { Sidebar } from './Sidebar'
import { TaskListView } from './TaskListView'
import { WorkspaceGeneral } from './WorkspaceGeneral'
import { leavesAll } from './combinedViews'
import { WorkspaceHost } from './NewWorkspaceDialog'
import { useLiveTasks } from '../lib/liveTasks'
import { TabBar, TabletRail } from './TabBar'
import { navigate, parseRoute } from './router'
import { useTabCounts } from './tabCounts'
import { followEntity, routeAfterSwitch } from './workspaceNav'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const ws = (id: string, name: string, extra: Partial<Workspace> = {}): Workspace => ({ id, name, icon: '', color: '', default: false, role: 'owner', ownerId: 'u1', ...extra })
const PERSONAL = ws('w-p', 'Personal', { default: true }), FAMILY = ws('w-family', 'Family', { color: '#22c55e' })
const DAY = '2026-12-04'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 4, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  mockFetch(noPublicLinks)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** Personal: Garden and a project-less task; Family: House with a timed task and a project-less one. */
async function seed(family: Partial<Workspace> = {}) {
  await db.workspaces.bulkPut([PERSONAL, { ...FAMILY, ...family }])
  await switchTo('w-p')
  const garden = await createProject({ name: 'Garden' })
  const mow = await createTask({ title: 'Mow the lawn', project_id: garden, due: { date: DAY, time: '09:00' } })
  const call = await createTask({ title: 'Call mum', due: { date: DAY } })
  await switchTo('w-family')
  const house = await createProject({ name: 'House' })
  const boiler = await createTask({ title: 'Fix the boiler', project_id: house, due: { date: DAY, time: '10:00' } })
  const bins = await createTask({ title: 'Take out the bins', due: { date: DAY } })
  return { garden, house, mow, call, boiler, bins }
}

const trigger = (root: ParentNode) => root.querySelector<HTMLElement>('[data-workspace-trigger]')!

describe('the switcher (D1)', () => {
  it('offers All workspaces first with two or more workspaces, and choosing it keeps Today', async () => {
    await seed()
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} onSearch={() => {}} />)
    await waitFor(() => visibleText(trigger(r.container)).includes('Family'))
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector(`[data-workspace-item="${ALL_WORKSPACES}"]`))
    const items = [...document.querySelectorAll('[data-workspace-item]')].map((i) => i.getAttribute('data-workspace-item'))
    expect(items).toEqual([ALL_WORKSPACES, 'w-p', 'w-family'])
    await click(document.querySelector(`[data-workspace-item="${ALL_WORKSPACES}"]`)!)
    await waitFor(() => visibleText(trigger(r.container)).includes('All workspaces'))
    expect(await getMeta(CURRENT_WORKSPACE_KEY, '')).toBe(ALL_WORKSPACES)
    expect(trigger(r.container).querySelector('[data-workspace-mark="all"]')).not.toBeNull()
    await r.unmount()
  })

  it('offers no All workspaces with one workspace', async () => {
    await db.workspaces.bulkPut([PERSONAL])
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} onSearch={() => {}} />)
    await waitFor(() => visibleText(trigger(r.container)).includes('Personal'))
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-workspace-item="w-p"]'))
    expect(document.querySelector(`[data-workspace-item="${ALL_WORKSPACES}"]`)).toBeNull()
    await r.unmount()
  })

  it('the palette offers Switch to All workspaces with two workspaces, outside it', () => {
    const base = { route: { view: 'today' as const }, user, today: DAY, list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false }
    const ids = (w: Parameters<typeof commands>[0]['workspaces']) => commands({ ...base, workspaces: w }).map((c) => c.id).filter((id) => id.startsWith('workspace:switch'))
    expect(ids({ list: [PERSONAL, FAMILY], current: 'w-p' })).toEqual(['workspace:switch:w-family', 'workspace:switch:all'])
    expect(ids({ list: [PERSONAL], current: 'w-p' })).toEqual([])
    // In All workspaces: every workspace, the default one too.
    expect(ids({ list: [PERSONAL, FAMILY], current: 'w-p', all: true })).toEqual(['workspace:switch:w-p', 'workspace:switch:w-family'])
  })
})

describe('the sidebar in All workspaces (D8)', () => {
  it('lists Today, Upcoming and Calendar, and no projects', async () => {
    await seed()
    await switchTo(ALL_WORKSPACES)
    const r = await render(<Sidebar route={{ view: 'today' }} user={user} onSearch={() => {}} />)
    await waitFor(() => visibleText(trigger(r.container)).includes('All workspaces'))
    await waitFor(() => r.container.querySelector('[data-destination="today"]') !== null)
    const destinations = [...r.container.querySelectorAll('[data-sidebar-primary] [data-destination]')].map((d) => d.getAttribute('data-destination'))
    // Today, Upcoming and the Calendar (its last mode), nothing else.
    expect(destinations).toHaveLength(3)
    expect(destinations).toContain('today')
    expect(destinations).toContain('upcoming')
    expect(destinations.every((v) => ['today', 'upcoming', 'day', 'week', 'month', 'quarter', 'plan'].includes(v!))).toBe(true)
    expect(r.container.textContent).not.toContain('Garden')
    expect(r.container.textContent).not.toContain('House')
    expect(r.container.querySelector('[data-sidebar-more]')).toBeNull()
    await r.unmount()
  })
})

describe('Today across workspaces', () => {
  it('lists every counted workspace\'s tasks, each chip with its workspace', async () => {
    const ids = await seed()
    await switchTo(ALL_WORKSPACES)
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => r.container.querySelector(`[data-task-id="${ids.bins}"]`) !== null, 'Family\'s task')
    for (const id of [ids.mow, ids.call, ids.boiler, ids.bins]) expect(r.container.querySelector(`[data-task-id="${id}"]`)).not.toBeNull()
    const chip = (id: string) => r.container.querySelector(`[data-task-id="${id}"] [data-project]`)
    // The project's name follows the workspace's mark; a task without a project shows the workspace's name.
    expect(chip(ids.boiler)!.getAttribute('data-workspace')).toBe('w-family')
    expect(chip(ids.boiler)!.querySelector('[data-workspace-mark]')).not.toBeNull()
    expect(visibleText(chip(ids.boiler)!)).toContain('House')
    expect(visibleText(chip(ids.bins)!)).toContain('Family')
    expect(chip(ids.mow)!.getAttribute('data-workspace')).toBe('w-p')
    await r.unmount()
  })

  it('leaves out a workspace turned off in Settings, and shows nothing with every one off', async () => {
    const ids = await seed()
    await switchTo(ALL_WORKSPACES)
    await applyOps([{ id: 'o1', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'all_workspaces_hidden', value: '["w-family"]', ts: Date.now(), device: 'laptop' }] as never)
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => r.container.querySelector(`[data-task-id="${ids.mow}"]`) !== null, 'Personal\'s task')
    expect(r.container.querySelector(`[data-task-id="${ids.boiler}"]`)).toBeNull()
    await r.unmount()
    await applyOps([{ id: 'o2', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'all_workspaces_hidden', value: '["w-family","w-p"]', ts: Date.now() + 1, device: 'laptop' }] as never)
    expect((await readWorkspaceState()).shown).toEqual([])
    const e = await render(<AllWorkspacesEmpty />)
    expect(visibleText(e.container)).toContain('No workspace is shown here.')
    await e.unmount()
  })
})

describe('the Calendar in All workspaces (D5, D6)', () => {
  const blocks = (root: ParentNode) => [...root.querySelectorAll('[data-block]')].map((b) => b.getAttribute('data-block'))

  it('shows only the tasks of workspaces with Calendar on', async () => {
    const ids = await seed({ features: { calendar: false } })
    await switchTo(ALL_WORKSPACES)
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => blocks(r.container).includes(ids.mow), 'Personal\'s block')
    expect(blocks(r.container)).not.toContain(ids.boiler)
    await r.unmount()
  })

  it('hides a calendar under "*" only', async () => {
    await seed()
    await db.calendarSubscriptions.put({ id: 'cal-h', name: 'Holidays', color: '#2563eb', enabled: true, lastSuccessAt: Date.now() } as never)
    await db.calendarEvents.put({ id: 'fair', subscriptionId: 'cal-h', uid: 'fair', summary: 'fair', location: '', start: { date: DAY, time: '15:00' }, end: { date: DAY, time: '16:00' }, allDay: false, free: false } as never)
    await setMeta('calendar.events.window', { from: '2026-11-01', to: '2027-01-31', fetchedAt: Date.now() })
    await applyOps([{ id: 'o3', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'calendars_hidden', value: JSON.stringify({ 'w-p': ['cal-x'] }), ts: Date.now(), device: 'laptop' }] as never)
    await switchTo(ALL_WORKSPACES)
    await db.outbox.clear()
    const r = await render(<CalendarView mode="day" date={DAY} />)
    await waitFor(() => r.container.querySelector('[data-event="fair"]') !== null, 'the event')
    await click(r.container.querySelector('[data-calendars-menu]')!)
    await waitFor(() => document.querySelector('[role="menu"] [data-calendar-row="cal-h"]') !== null, 'the menu')
    await click(document.querySelector('[role="menu"] [data-calendar-row="cal-h"]')!)
    await waitFor(() => r.container.querySelector('[data-event="fair"]') === null, 'hidden in All workspaces')
    expect(JSON.parse((await db.userPrefs.get(USER_PREFS_ID))!.calendars_hidden!)).toEqual({ '*': ['cal-h'], 'w-p': ['cal-x'] })
    expect((await db.outbox.toArray()).filter((o) => o.field === 'calendars_hidden')).toHaveLength(1)
    await r.unmount()
  })
})

describe('leaving All workspaces (D7)', () => {
  it('Today, Upcoming and the Calendar stay; other views leave it; Settings does not', () => {
    expect(routeAfterSwitch({ view: 'inbox' }, ALL_WORKSPACES)).toEqual({ view: 'today' })
    expect(routeAfterSwitch({ view: 'week' }, ALL_WORKSPACES)).toEqual({ view: 'week' })
    expect(routeAfterSwitch({ view: 'upcoming' }, 'w-p')).toEqual({ view: 'upcoming' })
    expect(leavesAll({ view: 'inbox' })).toBe(true)
    expect(leavesAll({ view: 'project', id: 'x' })).toBe(true)
    expect(leavesAll({ view: 'settings' })).toBe(false)
    expect(leavesAll({ view: 'plan' })).toBe(false)
  })

  it('opening a project switches to its workspace, the default one too', async () => {
    const { house, garden } = await seed()
    await switchTo(ALL_WORKSPACES)
    expect(await followEntity('project', house)).toBe(true)
    expect(await getMeta(CURRENT_WORKSPACE_KEY, '')).toBe('w-family')
    await switchTo(ALL_WORKSPACES)
    expect(await followEntity('project', garden)).toBe(true)
    expect(await getMeta(CURRENT_WORKSPACE_KEY, '')).toBe('w-p')
  })
})

describe('Show in All workspaces (D3)', () => {
  const members: WorkspaceMember[] = []

  it('the switch writes one user_prefs op, offline, and keeps unknown ids', async () => {
    await db.workspaces.bulkPut([PERSONAL, FAMILY])
    await applyOps([{ id: 'o4', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'all_workspaces_hidden', value: '["w-unseen"]', ts: Date.now(), device: 'laptop' }] as never)
    await db.outbox.clear()
    const r = await render(<WorkspaceGeneral ws={FAMILY} members={members} user={user} online={false} />)
    await waitFor(() => r.container.querySelector('#workspace-show-in-all') !== null, 'the switch')
    const sw = r.container.querySelector<HTMLElement>('#workspace-show-in-all')!
    expect(sw.getAttribute('aria-checked')).toBe('true')
    await click(sw)
    await waitFor(() => r.container.querySelector('#workspace-show-in-all')!.getAttribute('aria-checked') === 'false', 'off')
    expect((await db.userPrefs.get(USER_PREFS_ID))?.all_workspaces_hidden).toBe('["w-family","w-unseen"]')
    expect((await db.outbox.toArray()).filter((o) => o.field === 'all_workspaces_hidden')).toHaveLength(1)
    await r.unmount()
  })

  it('is not offered with one workspace', async () => {
    await db.workspaces.bulkPut([PERSONAL])
    const r = await render(<WorkspaceGeneral ws={PERSONAL} members={members} user={user} online />)
    await waitFor(() => r.container.querySelector('[data-default-workspace-note]') !== null)
    expect(r.container.querySelector('#workspace-show-in-all')).toBeNull()
    await r.unmount()
  })
})

describe('leaving by address, and the phone tab bar (D7, Q4)', () => {
  it('the panel opens over All workspaces; the Inbox switches to the default workspace', async () => {
    const { boiler } = await seed()
    await switchTo(ALL_WORKSPACES)
    const r = await render(<WorkspaceHost route={{ view: 'today' }} panelTask={null} />)
    await r.rerender(<WorkspaceHost route={{ view: 'today' }} panelTask={boiler} />)
    await r.rerender(<WorkspaceHost route={{ view: 'week' }} panelTask={null} />)
    await r.rerender(<WorkspaceHost route={{ view: 'settings' }} panelTask={null} />)
    expect(await getMeta(CURRENT_WORKSPACE_KEY, '')).toBe(ALL_WORKSPACES)
    await r.rerender(<WorkspaceHost route={{ view: 'inbox' }} panelTask={null} />)
    await waitFor(async () => (await getMeta(CURRENT_WORKSPACE_KEY, '')) === 'w-p', 'switched to Personal')
    await r.unmount()
  })

  it('leaves the root launch to the startup handler across equivalent renders', async () => {
    await seed()
    await switchTo(ALL_WORKSPACES)
    history.replaceState(null, '', '/')
    const r = await render(<WorkspaceHost route={{ view: 'inbox' }} panelTask={null} />)
    try {
      await r.rerender(<WorkspaceHost route={{ view: 'inbox' }} panelTask={null} />)
      expect((await readWorkspaceState()).all).toBe(true)
      await r.rerender(<WorkspaceHost route={{ view: 'today' }} panelTask={null} />)
      await r.rerender(<WorkspaceHost route={{ view: 'inbox' }} panelTask={null} />)
      await waitFor(async () => !(await readWorkspaceState()).all, 'later navigation to Inbox still leaves All')
    } finally { await r.unmount() }
  })

  it('does not reopen another workspace’s project on the Projects tab', async () => {
    const { house } = await seed()
    navigate({ view: 'project', id: house })
    navigate({ view: 'upcoming' })
    const r = await render(<TabBar route={{ view: 'upcoming' }} onSearch={() => {}} />)
    const projects = () => r.container.querySelector('[data-tab="projects"]')!
    try {
      await switchTo(ALL_WORKSPACES)
      await waitFor(() => !projects(), 'no Projects in All')
      await switchTo('w-p')
      await waitFor(() => !!projects(), 'Personal tabs')
      await click(projects())
      expect(location.pathname).toBe('/projects')
      expect((await readWorkspaceState()).current).toBe('w-p')
    } finally { await r.unmount() }
  })

  it('drops the previous workspace’s Today dot with its tasks, even before idle time', async () => {
    await db.workspaces.bulkPut([PERSONAL, FAMILY])
    await setMeta('userId', 'u1')
    await switchTo('w-p')
    const tomorrow = await createTask({ title: 'Tomorrow', due: { date: '2026-12-05' } })
    await completeTask(await createTask({ title: 'Already done', due: { date: DAY } }))
    await switchTo('w-family')
    await createTask({ title: 'Family only', due: { date: DAY } })
    function Phone() {
      const tasks = useLiveTasks()
      return <><div data-personal={tasks?.some((t) => t.id === tomorrow)} /><TabBar route={{ view: 'upcoming' }} onSearch={() => {}} /></>
    }
    const r = await render(<Phone />)
    const tab = () => r.container.querySelector('[data-tab="today"]')!
    try {
      await waitFor(() => !!tab().querySelector('[data-dot]'), 'Family Today dot')
      await switchTo('w-p')
      await waitFor(() => !!r.container.querySelector('[data-personal="true"]'), 'Personal tasks')
      expect(tab().querySelector('[data-dot]')).toBeNull()
      expect(tab().textContent).not.toContain('1 task')
    } finally { await r.unmount() }
  })

  it('follows the combined sidebar on phones and tablets without saving over personal places', async () => {
    await seed()
    await setMeta('userId', 'u1')
    const normal = 'projects,anytime,notes,upcoming'
    await applyOps([
      { id: 'tab', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'tab_bar', value: normal, ts: Date.now(), device: 'laptop' },
      { id: 'order', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'sidebar_order', value: 'calendar,upcoming,today', ts: Date.now(), device: 'laptop' },
    ] as never)
    const r = await render(<>
      <TabBar route={{ view: 'upcoming' }} onSearch={() => {}} />
      <TabletRail route={{ view: 'upcoming' }} onMenu={() => {}} onSearch={() => {}} onAdd={() => {}} />
    </>)
    const places = (attr = 'data-tab') => [...r.container.querySelectorAll('[' + attr + ']')].map((e) => e.getAttribute(attr)).join()
    const dot = () => r.container.querySelector('[data-tab="today"] [data-tab-count]')?.getAttribute('data-tab-count')
    try {
      await waitFor(() => places() === normal, 'personal places')
      await switchTo(ALL_WORKSPACES)
      await waitFor(() => places() === 'calendar,upcoming,today' && dot() === '4', 'combined places and count', 3000)
      expect(places('data-rail-tab')).toBe(places())
      await click(r.container.querySelector('[data-tab="calendar"]')!)
      expect(['day', 'week', 'month', 'quarter', 'plan']).toContain(parseRoute(location.pathname).view)
      expect((await readWorkspaceState()).all).toBe(true)
      await applyOps([{ id: 'hide', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'all_workspaces_hidden', value: '["w-p"]', ts: Date.now(), device: 'laptop' }] as never)
      await waitFor(() => dot() === '2', 'Family count')
      await db.workspaces.put({ ...FAMILY, features: { calendar: false } })
      await waitFor(() => places() === 'upcoming,today', 'no Calendar')
      expect(places('data-rail-tab')).toBe(places())
      await switchTo('w-p')
      await waitFor(() => places() === normal, 'restored places')
      expect((await db.userPrefs.get(USER_PREFS_ID))?.tab_bar).toBe(normal)
    } finally { await r.unmount() }
  })

  it('All workspaces has no Inbox count and Today counts every shown workspace', async () => {
    await seed()
    await setMeta('userId', 'u1')
    let seen: { inbox: number; today: number } | null = null
    function Counts() { seen = useTabCounts(); return null }
    await switchTo('w-family')
    await createTask({ title: 'Sort the photos' })
    const r = await render(<Counts />)
    await waitFor(() => (seen?.inbox ?? 0) > 0, 'Family\'s Inbox count')
    await switchTo(ALL_WORKSPACES)
    await waitFor(() => seen?.inbox === 0 && seen.today === 4, 'All workspaces\' counts')
    await r.unmount()
  })
})
