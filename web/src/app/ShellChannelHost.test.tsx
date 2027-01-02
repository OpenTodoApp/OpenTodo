// @vitest-environment happy-dom
// The `counts` view and the page's events on the version 2 channel (bridge-contract task 3.3),
// against a real local database: counts follow added, completed and synced tasks, carry no
// title on an encrypted account and nothing while it is locked.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyAppearance, readAppearance } from '../lib/appearance'
import { setTextSize } from '../lib/textSize'
import { db, setMeta } from '../lib/db'
import { publishEncryption } from '../lib/e2ee'
import { applyOps, archiveProject, completeTask, createProject, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { navigate } from './router'
import { pendingCompleteLink } from '../lib/shellActions'
import { ALL_WORKSPACES, readWorkspaceState, storeWorkspaces, switchTo } from '../lib/workspaces'
import type { WorkspaceEntry } from '../lib/types'
import { leaveTaskPage, taskTrail } from './taskTrail'
import { drawerWaits, frameState, isFramed, reportChrome, requestFrameSetting, setFrameActions } from './nativeFrame'
import { render, waitFor } from '../ui/test-utils'
import { pushOverlay } from '../ui'
import { reportFrameDrawer, reportListCovered } from '../lib/surfaceRequests'
import { act } from 'react'
import { channelOffered, ShellChannelGate } from './ShellChannelGate'
import { registerShortcutScope } from './shortcuts/dispatch'
import { CONTRACT_VERSION } from '../generated/bridge'
import type { ShellChannelMessage, ShellCounts, ShellListView, ShellSidebarView, ShellTaskSheet, ShellTheme } from '../generated/bridge'

const DAY = '2026-12-04'
let sent: ShellChannelMessage[] = []
let port: { postMessage: (json: string) => void; onmessage: ((e: { data: string }) => void) | null }

function asShell(caps = ['surfaces'], schema: number | null = 1) {
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.17.0', capabilities: caps, ...(schema === null ? {} : { schema }) }
  port = { postMessage: (json) => void sent.push(JSON.parse(json) as ShellChannelMessage), onmessage: null }
  window.opentodoShellChannel = port
}
const fromShell = (m: Record<string, unknown>) => port.onmessage!({ data: JSON.stringify({ v: 2, ...m }) })
const lastCounts = () => [...sent].reverse().find((m) => m.id === 's' && m.data)?.data as ShellCounts | undefined
const events = () => sent.filter((m) => m.kind === 'event').map((m) => m.name)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 4, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  await setMeta('userId', 'u1')
  sent = []
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete window.opentodoShell
  delete window.opentodoShellChannel
  publishEncryption({ enabled: false, unlocked: false })
})

describe('the channel host', () => {
  it('reports a native pull as queued while the local account is unconfirmed', async () => {
    asShell()
    const r = await render(<ShellChannelGate />)
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      fromShell({ id: 'pull', kind: 'intent', name: 'sync' })
      const answer = () => sent.find((m) => m.id === 'pull' && m.kind === 'answer')
      await waitFor(() => answer() !== undefined, 'sync answered')
      expect(answer()?.data).toEqual({ status: 'queued' })
      expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).endsWith('/api/v1/sync'))).toBe(false)
    } finally {
      await r.unmount()
    }
  })

  it('loads the page anew when the web view shows a page it kept (#4198)', async () => {
    asShell()
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload, pathname: window.location.pathname, search: '', hash: '' })
    const r = await render(<ShellChannelGate />)
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }))
      expect(reload).not.toHaveBeenCalled()
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
      expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      await r.unmount()
    }
  })

  it('loads nothing outside a shell with surfaces and a schema', async () => {
    for (const [caps, schema] of [[['widgets'], 1], [['surfaces'], null]] as const) {
      asShell([...caps], schema)
      expect(channelOffered()).toBe(false)
      const r = await render(<ShellChannelGate />)
      expect(window.__opentodoChannel).toBeUndefined()
      expect(sent).toEqual([])
      await r.unmount()
    }
  })

  it('serves counts that follow added, completed and synced tasks, and sends the page events', async () => {
    asShell()
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
    await waitFor(() => lastCounts() !== undefined, 'the first counts')
    expect(lastCounts()).toEqual({ inbox: 0, today: 0, locked: false, tabs: ['inbox', 'today', 'upcoming'] })

    const call = await createTask({ title: 'Call the plumber', due: { date: DAY, time: '17:30' } })
    await createTask({ title: 'Buy stamps' })
    await waitFor(() => lastCounts()?.today === 1 && lastCounts()?.inbox === 1, 'added tasks counted')
    expect(lastCounts()!.nextTimedToday).toEqual({ id: call, time: '17:30', title: 'Call the plumber' })

    await completeTask(call)
    await waitFor(() => lastCounts()?.today === 0 && !lastCounts()?.nextTimedToday, 'completed task gone')

    // A task another device made, arriving by sync.
    const ts = Date.now() + 10_000
    await applyOps([
      { id: 'o1', entity: 'task', entityId: 't-sync', field: 'title', value: 'From the laptop', ts, device: 'laptop' },
      { id: 'o2', entity: 'task', entityId: 't-sync', field: 'due', value: { date: DAY }, ts, device: 'laptop' },
      { id: 'o3', entity: 'task', entityId: 't-sync', field: 'position', value: 1, ts, device: 'laptop' },
    ])
    await waitFor(() => lastCounts()?.today === 1, 'synced task counted')
    const pushes = sent.filter((m) => m.kind === 'push')
    expect(pushes.map((m) => m.seq)).toEqual(pushes.map((_, i) => i + 1))

    navigate({ view: 'today' } as never)
    await waitFor(() => sent.some((m) => m.name === 'navigated' && (m.data as { route: string }).route === '/today'), `navigated: ${JSON.stringify(sent.filter((m) => m.name === 'navigated'))}`)

    await r.unmount()
    expect(events().at(-1)).toBe('signed-out')
    expect(window.__opentodoChannel).toBeUndefined()
  })

  it('drops the previous workspace’s Today count with its last timed task', async () => {
    asShell(['surfaces', 'frame'])
    await storeWorkspaces([{ id: 'w1', name: 'Personal', default: true, role: 'owner', ownerId: 'u1' }, { id: 'w2', name: 'Family', role: 'owner', ownerId: 'u1' }] as WorkspaceEntry[])
    await switchTo('w2')
    const task = await createTask({ title: 'Family only', due: { date: DAY, time: '13:00' } })
    const r = await render(<ShellChannelGate />)
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
      await waitFor(() => lastCounts()?.today === 1 && lastCounts()?.nextTimedToday?.id === task, 'Family count')
      await switchTo('w1')
      await waitFor(() => !lastCounts()?.nextTimedToday, 'Personal tasks')
      expect(lastCounts()?.today).toBe(0)
    } finally { await r.unmount() }
  })

  it('picks the next timed task only from the personal work counted in All workspaces', async () => {
    asShell(['surfaces', 'frame'])
    await storeWorkspaces([{ id: 'w1', name: 'Personal', default: true, role: 'owner', ownerId: 'u1' }, { id: 'w2', name: 'Family', role: 'owner', ownerId: 'u1' }] as WorkspaceEntry[])
    await switchTo('w2')
    const project = await createProject({ name: 'Past' })
    await createTask({ title: 'Archived', project_id: project, due: { date: DAY, time: '10:00' } })
    await archiveProject(project)
    const other = await createTask({ title: 'Someone else', due: { date: DAY, time: '11:00' } })
    await updateTask(other, { assignee_id: 'u2' })
    await switchTo('w1')
    const mine = await createTask({ title: 'Mine', due: { date: DAY, time: '12:00' } })
    await switchTo(ALL_WORKSPACES)
    const r = await render(<ShellChannelGate />)
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
      await waitFor(() => lastCounts()?.today === 1, 'only my task')
      expect(lastCounts()?.nextTimedToday?.id).toBe(mine)
      await applyOps([{ id: 'hide', entity: 'user_prefs', entityId: 'me', field: 'all_workspaces_hidden', value: '["w1"]', ts: Date.now(), device: 'laptop' }] as never)
      await waitFor(() => lastCounts()?.today === 0, 'no tasks after excluding Personal')
      expect(lastCounts()?.nextTimedToday).toBeUndefined()
    } finally { await r.unmount() }
  })

  it('updates the native bar, active Calendar and sidebar without a route change in All workspaces', async () => {
    asShell(['surfaces', 'frame'], 3)
    await storeWorkspaces([{ id: 'w1', name: 'Personal', default: true, role: 'owner', ownerId: 'u1' }, { id: 'w2', name: 'Family', role: 'owner', ownerId: 'u1' }] as WorkspaceEntry[])
    navigate({ view: 'week', date: DAY })
    const r = await render(<ShellChannelGate />)
    const sidebar = () => [...sent].reverse().find((m) => m.id === 'sb' && m.data)?.data as ShellSidebarView | undefined
    const active = () => ([...sent].reverse().find((m) => m.name === 'navigated')?.data as { barItem?: string } | undefined)?.barItem
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
      await act(async () => fromShell({ id: 'sb', kind: 'subscribe', name: 'sidebar' }))
      await waitFor(() => !!lastCounts() && !!sidebar() && events().includes('navigated'), 'individual workspace')
      expect(lastCounts()?.bar).toBeUndefined()
      expect(active()).toBeUndefined()
      await switchTo(ALL_WORKSPACES)
      await waitFor(() => sidebar()?.groups[0]?.title === 'Workspace: All workspaces' && !!lastCounts()?.bar, 'combined workspace')
      expect(lastCounts()?.bar?.map((t) => t.id)).toEqual(['today', 'upcoming', 'calendar'])
      expect(sidebar()?.destinations.map((d) => d.id)).toEqual(['today', 'upcoming', 'calendar'])
      expect(sidebar()?.groups.map((g) => g.id)).toEqual(['workspaces'])
      expect(sidebar()?.menu.map((e) => e.id)).toEqual(['settings'])
      expect(sidebar()?.selected).toBe(sidebar()?.destinations.find((d) => d.id === 'calendar')?.route)
      await waitFor(() => active() === 'calendar', 'same Calendar selected')
      await switchTo('w2')
      await waitFor(() => !lastCounts()?.bar && !active() && sidebar()?.groups[0]?.title === 'Workspace: Family', 'back to personal bar')
      expect(sidebar()?.destinations[0]?.id).toBe('inbox')
    } finally { await r.unmount() }
  })

  it('carries no title on an encrypted account and nothing while it is locked', async () => {
    publishEncryption({ enabled: true, unlocked: true })
    asShell()
    await createTask({ title: 'Secret', due: { date: DAY, time: '18:00' } })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
    await waitFor(() => lastCounts()?.nextTimedToday !== undefined, 'the next task')
    expect(lastCounts()!.nextTimedToday!.title).toBeUndefined()

    document.title = 'Secret – OpenTodo'
    navigate({ view: 'upcoming' } as never)
    await waitFor(() => sent.some((m) => m.name === 'navigated' && (m.data as { route: string }).route === '/upcoming'), 'navigated')
    expect(sent.filter((m) => m.name === 'navigated').every((m) => !('title' in m.data!))).toBe(true)

    publishEncryption({ enabled: true, unlocked: false })
    await waitFor(() => lastCounts()?.locked === true, 'locked counts')
    expect(lastCounts()).toEqual({ inbox: 0, today: 0, locked: true, tabs: ['inbox', 'today', 'upcoming'], encrypted: true })
    expect(events()).toContain('locked')
    publishEncryption({ enabled: true, unlocked: true })
    await waitFor(() => events().includes('unlocked'), 'unlocked')
    await r.unmount()
  })

  it('prepares a pinned shortcut for the native parser without saving or exposing a locked draft', async () => {
    const { createProject } = await import('../lib/ops')
    const { createLabel } = await import('../lib/labels')
    const project = await createProject({ name: 'Deep Work' })
    const label = await createLabel({ name: 'Next action' })
    const path = `/?add=&project=${project}&label=${label}&priority=1&due=tomorrow`
    asShell(['surfaces'], CONTRACT_VERSION)
    const r = await render(<ShellChannelGate />)
    try {
      await waitFor(() => events().includes('ready'), 'ready')
      const intent = async (id: string, address: string) => {
        fromShell({ id, kind: 'intent', name: 'quick-add-preset', args: { path: address } })
        await waitFor(() => sent.some((m) => m.id === id), 'the preset reply')
        return sent.find((m) => m.id === id)!
      }
      expect((await intent('preset', path)).data).toEqual({ status: 'applied', text: '#DeepWork @Next-action p1 tomorrow ' })
      expect((await intent('stale', '/?add=Draft&project=deleted')).error?.code).toBe('not-found')
      publishEncryption({ enabled: true, unlocked: false })
      expect(await intent('locked', path)).toMatchObject({ error: { code: 'locked' } })
      expect(sent.find((m) => m.id === 'locked')?.data).toBeUndefined()
      expect(await db.tasks.count()).toBe(0)
    } finally { await r.unmount() }
  })

  it('serves a list view per route, and says which routes are native lists (native-lists-android 1.2, 1.5)', async () => {
    asShell()
    const { createProject } = await import('../lib/ops')
    const { saveViewMode } = await import('../lib/sections')
    const list = await createProject({ name: 'Garden' })
    const board = await createProject({ name: 'Move house' })
    await saveViewMode(board, 'board')
    await createTask({ title: 'Buy stamps' })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    const views = (id: string) => sent.filter((m) => m.id === id && m.data).map((m) => m.data as unknown as ShellListView)
    fromShell({ id: 'a', kind: 'subscribe', name: 'list', args: { route: '/' } })
    fromShell({ id: 'b', kind: 'subscribe', name: 'list', args: { route: `/project/${list}` } })
    await waitFor(() => views('a').length > 0 && views('b').length > 0, 'both views')
    expect(views('a').at(-1)).toMatchObject({ title: 'Inbox', native: true })
    expect(views('a').at(-1)!.sections.flatMap((s) => s.rows.map((x) => x.title))).toEqual(['Buy stamps'])
    expect(views('b').at(-1)).toMatchObject({ title: 'Garden', native: true })
    fromShell({ id: 'a', kind: 'unsubscribe' })
    fromShell({ id: 'b', kind: 'unsubscribe' })

    const { parseRoute } = await import('./router')
    for (const [path, native] of [['/', true], ['/upcoming', true], [`/project/${list}`, true], [`/project/${board}`, false], ['/anytime', false]] as const) {
      navigate(parseRoute(path) as never)
      await waitFor(() => sent.some((m) => m.name === 'navigated' && (m.data as { route: string; painted?: boolean }).route === path && (m.data as { painted?: boolean }).painted), `navigated ${path}`)
      const last = [...sent].reverse().find((m) => m.name === 'navigated' && (m.data as { route: string }).route === path)!.data as { list?: boolean }
      expect([path, !!last.list]).toEqual([path, native])
    }
    await r.unmount()
  })

  it('sends the theme after ready, and again only when the appearance changes it (native-kit D2)', async () => {
    applyAppearance(readAppearance(null))
    asShell()
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('theme'), 'the theme')
    expect(events().indexOf('ready')).toBeLessThan(events().indexOf('theme'))
    const themes = () => sent.filter((m) => m.name === 'theme').map((m) => m.data as unknown as ShellTheme)
    expect(themes()[0]).toMatchObject({ density: 'comfortable', typeface: 'inter', radius: { card: 8, phoneCard: 16 } })
    expect(themes()[0]).not.toHaveProperty('side')

    applyAppearance({ ...readAppearance(null), density: 'compact', mode: 'dark' })
    expect(themes()).toHaveLength(2)
    expect(themes()[1]).toMatchObject({ density: 'compact', side: 'dark' })
    expect(themes()[1].id).not.toBe(themes()[0].id)
    // The same appearance again (the system switched sides): nothing new to send.
    applyAppearance({ ...readAppearance(null), density: 'compact', mode: 'dark' })
    expect(themes()).toHaveLength(2)
    applyAppearance(readAppearance(null))
    await r.unmount()
  })

  it("sends this device's text size with the theme, so the native screens follow it, and drops it at Default", async () => {
    applyAppearance(readAppearance(null))
    asShell()
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('theme'), 'the theme')
    const themes = () => sent.filter((m) => m.name === 'theme').map((m) => m.data as unknown as ShellTheme)
    expect(themes()[0]).not.toHaveProperty('textScale')
    await act(async () => { setTextSize('largest') })
    expect(themes().at(-1)).toMatchObject({ textScale: 1.5 })
    await act(async () => { setTextSize('default') })
    expect(themes().at(-1)).not.toHaveProperty('textScale')
    await r.unmount()
  })

  it('says ready to the native frame only once the list it opened on has drawn its rows (native-chrome-android D5)', async () => {
    navigate({ view: 'today' } as never)
    performance.clearMarks('ot:list-ready')
    asShell(['surfaces', 'frame'])
    const r = await render(<ShellChannelGate />)
    fromShell({ id: 's', kind: 'subscribe', name: 'counts' })
    await waitFor(() => lastCounts() !== undefined, 'the counts')
    // The counts are in, the rows not yet: the cold start's picture stays.
    expect(events()).not.toContain('ready')
    performance.mark('ot:list-ready')
    await waitFor(() => events().includes('ready'), 'ready')
    await r.unmount()
  })

  it('hosts the page in the native frame: state, navigation steps, intents and its reports (native-chrome-android)', async () => {
    asShell(['surfaces', 'frame'])
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    expect(frameState()).toMatchObject({ available: true, hosted: false })
    reportChrome({ shown: true, minimised: true, add: true })
    expect(events()).not.toContain('chrome')

    fromShell({ id: 'f1', kind: 'event', name: 'frame', data: { setting: true, hosted: true, insetBottom: 64 } })
    expect(isFramed()).toBe(true)
    expect(frameState()).toEqual({ available: true, setting: true, hosted: true, insetBottom: 64 })

    const navs = () => sent.filter((m) => m.name === 'navigated').map((m) => m.data as { route: string; title?: string; depth: number; step: string; painted: boolean })
    navigate({ view: 'inbox' } as never)
    await waitFor(() => navs().some((n) => n.route === '/' && n.painted), 'inbox painted')
    const today = navs().filter((n) => n.route === '/')
    expect(today.map((n) => n.painted)).toEqual([false, true])
    expect(today[0]).toMatchObject({ depth: 0, step: 'push' })

    // A link into a task, then the frame's Back: a push to depth 2, then a pop to the list's 0.
    navigate({ view: 'task', id: 't-1' } as never)
    await waitFor(() => navs().some((n) => n.route === '/task/t-1' && n.painted), 'the task painted')
    expect(navs().find((n) => n.route === '/task/t-1')).toMatchObject({ depth: 2, step: 'push' })
    const before = navs().length
    fromShell({ id: 'b1', kind: 'intent', name: 'back' })
    await waitFor(() => navs().slice(before).some((n) => n.painted), 'back painted')
    expect(navs().slice(before)[0]).toMatchObject({ depth: 0, step: 'pop' })
    expect(navs().every((n) => typeof n.title === 'string' || n.title === undefined)).toBe(true)

    const answer = (id: string) => sent.find((m) => m.id === id && m.kind === 'answer')
    fromShell({ id: 'n1', kind: 'intent', name: 'navigate', args: { route: '/settings' } })
    await waitFor(() => answer('n1') !== undefined, 'navigate answered')
    await waitFor(() => navs().some((n) => n.route.startsWith('/settings')), 'settings navigated')
    expect(navs().find((n) => n.route.startsWith('/settings'))).toMatchObject({ step: 'push' })
    expect(navs().find((n) => n.route.startsWith('/settings'))!.depth).toBeGreaterThan(0)

    fromShell({ id: 't1', kind: 'intent', name: 'tab', args: { tab: 'today' } })
    await waitFor(() => answer('t1') !== undefined, 'tab answered')
    expect(answer('t1')!.error?.code).toBe('not-found')
    const tab = vi.fn()
    const off = setFrameActions({ tab, openDrawer: vi.fn(), openQuickAdd: vi.fn() })
    fromShell({ id: 't2', kind: 'intent', name: 'tab', args: { tab: 'inbox', hold: true } })
    await waitFor(() => answer('t2') !== undefined, 'tab answered')
    expect(answer('t2')!.error).toBeUndefined()
    expect(tab).toHaveBeenCalledWith('inbox', true, undefined)
    off()

    // addTask: the add button adds a task on this page, so the frame may open its own sheet (native-quick-add D4).
    reportChrome({ shown: true, minimised: true, add: false, addTask: true })
    requestFrameSetting(false)
    expect(sent.filter((m) => m.name === 'chrome').map((m) => m.data)).toEqual([{ shown: true, minimised: true, add: false, addTask: true }])
    expect(sent.filter((m) => m.name === 'frame-setting').map((m) => m.data)).toEqual([{ on: false }])

    await r.unmount()
    expect(frameState().hosted).toBe(false)
  })

  it('serves the sidebar view, folds its groups, and takes the tablet frame\'s sidebar and a replacing navigate (native-tablet-android 1.2 to 1.4)', async () => {
    asShell(['surfaces', 'frame'])
    await createTask({ title: 'Inbox task' })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'sb', kind: 'subscribe', name: 'sidebar' })
    const sidebar = () => [...sent].reverse().find((m) => m.id === 'sb' && m.data)?.data as ShellSidebarView | undefined
    await waitFor(() => sidebar() !== undefined, 'sidebar view')
    expect(sidebar()!.destinations.map((d) => d.id).slice(0, 3)).toEqual(['inbox', 'today', 'upcoming'])
    expect(sidebar()!.destinations[0].count).toBe(1)
    const projects = () => sidebar()!.groups.find((g) => g.id === 'projects')!
    expect(projects().folded).toBe(false)
    fromShell({ id: 'f', kind: 'intent', name: 'task', args: { action: 'fold', ids: [], section: 'projects', open: false, route: 'sidebar' } })
    await waitFor(() => projects().folded === true, 'projects folded')

    fromShell({ id: 'fr', kind: 'event', name: 'frame', data: { setting: true, hosted: true, sidebar: true } })
    expect(frameState().sidebar).toBe(true)

    const navs = () => sent.filter((m) => m.name === 'navigated').map((m) => m.data as { route: string; step: string })
    fromShell({ id: 'n1', kind: 'intent', name: 'navigate', args: { route: '/task/a' } })
    await waitFor(() => navs().some((n) => n.route === '/task/a'), 'task a')
    fromShell({ id: 'n2', kind: 'intent', name: 'navigate', args: { route: '/task/b', replace: true } })
    await waitFor(() => navs().some((n) => n.route === '/task/b'), 'task b')
    expect(navs().find((n) => n.route === '/task/b')).toMatchObject({ step: 'replace' })
    fromShell({ id: 'sb', kind: 'unsubscribe' })
    await r.unmount()
  })

  it('retires the unanswered question when a second task opens in the running page', async () => {
    asShell(['surfaces', 'frame'])
    navigate({ view: 'task', id: 'first' })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    pendingCompleteLink.set('first')
    fromShell({ id: 'next', kind: 'intent', name: 'navigate', args: { route: '/task/second' } })
    await waitFor(() => location.pathname === '/task/second', 'second task')
    expect(pendingCompleteLink.get()).toBeNull()
    await r.unmount()
  })

  it('switches workspace from the sidebar view and keeps the page clear of the rail (#3537, #3622)', async () => {
    asShell(['surfaces', 'frame'])
    await storeWorkspaces([{ id: 'w1', name: 'Personal', default: true, role: 'owner', ownerId: 'me' }, { id: 'w2', name: 'Family', role: 'owner', ownerId: 'me' }] as WorkspaceEntry[])
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'fr', kind: 'event', name: 'frame', data: { setting: true, hosted: true, sidebar: true, insetStart: 96, insetEnd: 5000 } })
    expect(frameState()).toMatchObject({ insetStart: 96, insetEnd: 400 })
    fromShell({ id: 'sb', kind: 'subscribe', name: 'sidebar' })
    const group = () => ([...sent].reverse().find((m) => m.id === 'sb' && m.data)?.data as ShellSidebarView | undefined)?.groups.find((g) => g.id === 'workspaces')
    await waitFor(() => group() !== undefined, 'workspaces group')
    expect(group()!.entries.map((e) => e.route)).toEqual(['/workspaces/*', '/workspaces/w2', '/settings/workspaces'])
    fromShell({ id: 'w', kind: 'intent', name: 'navigate', args: { route: '/workspaces/w2' } })
    await waitFor(async () => (await readWorkspaceState()).current === 'w2', 'switched')
    await waitFor(() => group()?.title === 'Workspace: Family', 'the view follows')
    fromShell({ id: 'sb', kind: 'unsubscribe' })
    await r.unmount()
  })

  it('a task a native list opens remembers the list, so its Back returns there and not to the project (task-back-returns)', async () => {
    asShell(['surfaces', 'frame'])
    navigate({ view: 'today' } as never)
    const list = location.pathname
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'n1', kind: 'intent', name: 'navigate', args: { route: '/task/a' } })
    await waitFor(() => location.pathname === '/task/a', 'task a')
    expect(taskTrail()?.from).toBe(list)
    // The tablet's detail pane: the next task takes the first one's place over the same list.
    fromShell({ id: 'n2', kind: 'intent', name: 'navigate', args: { route: '/task/b', replace: true } })
    await waitFor(() => location.pathname === '/task/b', 'task b')
    expect(taskTrail()?.from).toBe(list)
    leaveTaskPage('b', () => { throw new Error('the list was forgotten') })
    await waitFor(() => location.pathname === list, 'back on the list')
    await r.unmount()
  })

  it('serves the today view and applies a task intent once, even sent twice (native-today-android)', async () => {
    asShell()
    const id = await createTask({ title: 'Call Ada', due: { date: DAY, time: '09:30' } })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'v', kind: 'subscribe', name: 'today' })
    const lastView = () => [...sent].reverse().find((m) => m.id === 'v' && m.data)?.data as ShellListView | undefined
    await waitFor(() => !!lastView()?.sections.some((s) => s.rows.some((x) => x.id === id)), 'the today view')
    const row = lastView()!.sections.flatMap((s) => s.rows).find((x) => x.id === id)!
    expect(row.title).toBe('Call Ada')

    const complete = row.actions.find((a) => a.id === 'complete')!.task
    fromShell({ id: 'c1', kind: 'intent', name: 'task', args: complete })
    fromShell({ id: 'c1', kind: 'intent', name: 'task', args: complete })
    const answers = () => sent.filter((m) => m.id === 'c1' && m.kind === 'answer')
    await waitFor(() => answers().length === 2, 'both answered')
    expect(answers()[1].data).toEqual(answers()[0].data)
    expect(answers()[0].data).toMatchObject({ status: 'applied', undo: expect.any(String) })
    const completions = (await db.outbox.toArray()).filter((o) => o.entity === 'task' && o.entityId === id && o.field === 'completed_at' && o.value)
    expect(completions).toHaveLength(1)
    await waitFor(() => !lastView()!.sections.some((s) => s.rows.some((x) => x.id === id)), 'the row gone from the view')

    fromShell({ id: 'u1', kind: 'intent', name: 'undo', args: { token: (answers()[0].data as { undo: string }).undo } })
    await waitFor(() => !!lastView()!.sections.some((s) => s.rows.some((x) => x.id === id)), 'the row back')
    await r.unmount()
  })

  it('serves a task\'s quick sheet that follows its changes, and refuses a gone task (native-task-sheet)', async () => {
    // A shell of contract 3, the first that knows the sheet; an older one is refused the view.
    asShell(['surfaces'], 3)
    const id = await createTask({ title: 'Call Ada', due: { date: DAY } })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'ts', kind: 'subscribe', name: 'task-sheet', args: { id } })
    const lastSheet = () => [...sent].reverse().find((m) => m.id === 'ts' && m.data)?.data as ShellTaskSheet | undefined
    await waitFor(() => lastSheet()?.title === 'Call Ada', 'the sheet')
    expect(lastSheet()!.picks.find((p) => p.selected)?.id).toBe('today')
    const tomorrow = lastSheet()!.picks.find((p) => p.id === 'tomorrow')!.task
    fromShell({ id: 'p1', kind: 'intent', name: 'task', args: tomorrow })
    await waitFor(() => lastSheet()?.picks.find((p) => p.selected)?.id === 'tomorrow', 'the sheet follows the pick')
    fromShell({ id: 'n1', kind: 'intent', name: 'task', args: { action: 'rename', ids: [id], title: 'Call Ada at 5' } })
    await waitFor(() => lastSheet()?.title === 'Call Ada at 5', 'the sheet follows the rename')
    fromShell({ id: 'ts', kind: 'unsubscribe' })
    fromShell({ id: 'gone', kind: 'subscribe', name: 'task-sheet', args: { id: 'nope' } })
    await waitFor(() => sent.some((m) => m.id === 'gone' && m.error?.code === 'not-found'), 'not-found')
    await r.unmount()
  })

  it('runs a shell key command as the page shortcut of that id (tablet-shells D1)', async () => {
    asShell()
    const ran: string[] = []
    const off = registerShortcutScope({ scope: 'global', handlers: { 'go.today': () => { ran.push('today') } } })
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    fromShell({ id: 'k1', kind: 'intent', name: 'shortcut', args: { id: 'go.today' } })
    fromShell({ id: 'k2', kind: 'intent', name: 'shortcut', args: { id: 'go.nowhere' } })
    const answer = (id: string) => sent.find((m) => m.id === id && m.kind === 'answer')
    await waitFor(() => !!answer('k1') && !!answer('k2'), 'both answered')
    expect(ran).toEqual(['today'])
    expect(answer('k1')!.data).toMatchObject({ status: 'applied' })
    expect(answer('k2')!.error).toMatchObject({ code: 'not-found' })
    off()
    await r.unmount()
  })

  it('says the phone drawer alone covers the list, and draws only the drawer meanwhile (#3642)', async () => {
    asShell(['surfaces', 'frame-drawer'], 6)
    window.opentodoShell!.platform = 'ios'
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    const reports = () => sent.filter((m) => m.name === 'covered').map((m) => m.data as { covered: boolean; drawer?: boolean })
    const root = document.documentElement
    let drawer: { pop: () => void } | undefined
    await act(async () => { reportFrameDrawer(true); drawer = pushOverlay(() => {}) })
    await waitFor(() => reports().length === 1, 'covered by the drawer')
    expect(reports()[0]).toEqual({ covered: true, drawer: true })
    expect(root.hasAttribute('data-frame-drawer')).toBe(true)
    // A dialog from the drawer: the page is covered as before.
    let dialog: { pop: () => void } | undefined
    await act(async () => { dialog = pushOverlay(() => {}) })
    await waitFor(() => reports().length === 2, 'a dialog over the drawer')
    expect(reports()[1]).toEqual({ covered: true })
    await act(async () => { dialog!.pop(); drawer!.pop(); reportFrameDrawer(false) })
    await waitFor(() => reports().length === 3, 'uncovered')
    expect(reports()[2]).toEqual({ covered: false })
    await waitFor(() => !root.hasAttribute('data-frame-drawer'), 'the page draws itself again')
    await r.unmount()
  })

  it('keeps its content and its drawer back until the Android app answers (drawer-over-native)', async () => {
    asShell(['surfaces', 'frame', 'frame-drawer'], 6)
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    const root = document.documentElement
    const reports = () => sent.filter((m) => m.name === 'covered').length
    const frame = () => act(async () => fromShell({ id: 'f', kind: 'event', name: 'frame', data: { setting: true, hosted: true, insetBottom: 64 } }))
    let drawer: { pop: () => void } | undefined
    let ended: (() => void) | undefined
    const open = () => act(async () => { reportFrameDrawer(true); drawer = pushOverlay(() => {}); ended = drawerWaits() })
    const close = () => act(async () => { ended?.(); drawer!.pop(); reportFrameDrawer(false) })

    await frame()
    // With nothing over the list the app's word changes nothing.
    expect(root.hasAttribute('data-frame-drawer')).toBe(false)
    await open()
    await waitFor(() => reports() === 1, 'covered by the drawer')
    expect(root.hasAttribute('data-drawer-waits')).toBe(true)
    expect(root.hasAttribute('data-frame-drawer')).toBe(false)
    await frame()
    expect(root.hasAttribute('data-drawer-waits')).toBe(false)
    expect(root.hasAttribute('data-frame-drawer')).toBe(true)

    // The phone turned: the app's picture no longer fits.
    const width = window.innerWidth
    await act(async () => { window.innerWidth = width + 100; window.dispatchEvent(new Event('resize')) })
    await waitFor(() => !root.hasAttribute('data-frame-drawer'), 'the page draws itself again')
    // The app's next word comes before the page has drawn itself again: it holds.
    await frame()
    await act(async () => { window.innerWidth = width; window.dispatchEvent(new Event('resize')) })
    await frame()
    await act(async () => { for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done)) })
    expect(root.hasAttribute('data-frame-drawer')).toBe(true)
    await close()
    await waitFor(() => reports() === 2, 'uncovered')
    await waitFor(() => !root.hasAttribute('data-frame-drawer'), 'the page draws itself again')

    // An app that does not answer: the drawer comes in over the page as it is.
    await open()
    expect(root.hasAttribute('data-drawer-waits')).toBe(true)
    await waitFor(() => !root.hasAttribute('data-drawer-waits'), 'the drawer gives up waiting')
    expect(root.hasAttribute('data-frame-drawer')).toBe(false)
    await close()
    await r.unmount()

    // The iPhone's app and one without `frame-drawer` are never waited for.
    window.opentodoShell!.platform = 'ios'
    expect(drawerWaits()).toBeUndefined()
    expect(root.hasAttribute('data-drawer-waits')).toBe(false)
  })

  it('says when the page covers its list: an overlay or selection (native-today-android D5)', async () => {
    asShell()
    const r = await render(<ShellChannelGate />)
    await waitFor(() => events().includes('ready'), 'ready')
    const covered = () => sent.filter((m) => m.name === 'covered').map((m) => (m.data as { covered: boolean }).covered)
    expect(covered()).toEqual([])
    let sheet: { pop: () => void } | undefined
    await act(async () => { sheet = pushOverlay(() => {}) })
    await waitFor(() => covered().length === 1, 'covered')
    await act(async () => { sheet!.pop() })
    await waitFor(() => covered().length === 2, 'uncovered')
    await act(async () => { reportListCovered(true) })
    await act(async () => { reportListCovered(false) })
    await waitFor(() => covered().length === 4, 'selection')
    expect(covered()).toEqual([true, false, true, false])
    // A field of the list page the person types in (a Rename, a new section): covered while it has focus (native-list-menus D3).
    const page = document.createElement('div')
    page.setAttribute('data-page-body', 'list')
    const field = document.createElement('input')
    page.append(field)
    document.body.append(page)
    await act(async () => { field.focus() })
    await waitFor(() => covered().length === 5, 'typing')
    await act(async () => { field.blur() })
    await waitFor(() => covered().length === 6, 'done typing')
    expect(covered()).toEqual([true, false, true, false, true, false])
    page.remove()
    await r.unmount()
  })
})
