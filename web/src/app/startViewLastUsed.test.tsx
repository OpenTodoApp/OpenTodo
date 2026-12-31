// @vitest-environment happy-dom
// The Last used start view on launch (OpenSpec change start-view-last-used): the shell
// remembers each list it shows while Last used is the start view, reopens it when the app
// opens at its root, keeps the list under a task page, and leaves a deep link alone.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { LAST_LIST_KEY, lastList, rememberList } from '../lib/lastList'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import type { User, Workspace } from '../lib/types'
import { resolveStartView, setStartView } from '../lib/views'
import { currentWorkspaceId, storeWorkspaces, switchTo } from '../lib/workspaces'
import { click, render, minWidthPx, type, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { openStartView, openedByLaunch, recordList } from './startView'
import { openTaskPage, resetTaskTrail } from './taskTrail'

// Spies over the real functions: a launch can be held mid-resolve, and the lists recorded are seen.
vi.mock('../lib/views', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/views')>()
  return { ...actual, resolveStartView: vi.fn(actual.resolveStartView) }
})
vi.mock('./startView', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./startView')>()
  return { ...actual, recordList: vi.fn(actual.recordList), openStartView: vi.fn(actual.openStartView) }
})
/** The launch's start view, once it has opened. */
const opened = async () => {
  await waitFor(() => vi.mocked(openStartView).mock.results.length === 1, 'the launch opens its start view')
  await vi.mocked(openStartView).mock.results[0].value
}
const recorded = () => vi.mocked(recordList).mock.calls.map(([r]) => r.view)

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  resetTaskTrail()
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  vi.mocked(recordList).mockClear()
  vi.mocked(openStartView).mockClear()
  navigate({ view: 'inbox' })
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

const launch = () => render(<Shell user={user} onLogout={() => {}} />)

describe('the Last used start view on launch', () => {
  it('reopens the last list when the app opens at its root', async () => {
    const pid = await createProject({ name: 'Groceries' })
    await setStartView('last')
    await rememberList({ view: 'project', id: pid })
    const r = await launch()
    await waitFor(() => document.querySelector('[data-page-title]')?.textContent === 'Groceries', 'the project opens')
    expect(location.pathname).toBe(`/project/${pid}`)
    expect(await lastList()).toEqual({ view: 'project', id: pid })
    await r.unmount()
  })

  it('does not record the root shown while the start view resolves', async () => {
    const pid = await createProject({ name: 'Groceries' })
    await setStartView('last')
    await rememberList({ view: 'project', id: pid })
    // Hold the launch's answer: the root's Inbox is on screen meanwhile.
    let release = () => {}
    const real = (await vi.importActual<typeof import('../lib/views')>('../lib/views')).resolveStartView
    vi.mocked(resolveStartView).mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(real()) }))
    const r = await launch()
    expect(location.pathname).toBe('/')
    expect(recorded()).toEqual([])
    release()
    await waitFor(() => recorded().includes('project'), 'the project is recorded once open')
    expect(recorded()).not.toContain('inbox')
    expect(await lastList()).toEqual({ view: 'project', id: pid })
    await r.unmount()
  })

  it('records nothing unless the start view is Last used', async () => {
    const pid = await createProject({ name: 'Groceries' })
    navigate({ view: 'project', id: pid })
    const r = await launch()
    navigate({ view: 'today' })
    await waitFor(() => vi.mocked(recordList).mock.results.length === 2, 'both pages asked')
    await Promise.all(vi.mocked(recordList).mock.results.map((x) => x.value))
    expect(await db.meta.get(LAST_LIST_KEY)).toBeUndefined()
    await r.unmount()
  })

  it('remembers the list under a task page, which reopens on the next launch', async () => {
    const pid = await createProject({ name: 'Packing' })
    const tid = await createTask({ title: 'Passport', project_id: pid })
    await setStartView('last')
    navigate({ view: 'project', id: pid })
    const first = await launch()
    await waitFor(async () => (await lastList())?.view === 'project', 'the project is remembered')
    openTaskPage(tid)
    await waitFor(() => location.pathname === `/task/${tid}`, 'the task page')
    navigate({ view: 'settings', section: 'general' })
    await waitFor(() => location.pathname === '/settings/general', 'Settings')
    await first.unmount()
    expect(await lastList()).toEqual({ view: 'project', id: pid })

    navigate({ view: 'inbox' })
    const again = await launch()
    await waitFor(() => location.pathname === `/project/${pid}`, 'the list reopens')
    await again.unmount()
  })

  it('falls back to the Inbox without a notice when the list is gone', async () => {
    await setStartView('last')
    await rememberList({ view: 'project', id: 'deleted-elsewhere' })
    const r = await launch()
    await opened()
    expect(location.pathname).toBe('/')
    expect(document.body.textContent).not.toContain('start view was deleted')
    await r.unmount()
  })

  it('falls back to the Inbox when the list\'s feature is off in the workspace', async () => {
    await db.workspaces.bulkPut([{ id: 'home', name: 'Home', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: { calendar: false } } as Workspace])
    await switchTo('home')
    await setStartView('last')
    await rememberList({ view: 'week' })
    const r = await launch()
    await opened()
    expect(location.pathname).toBe('/')
    await r.unmount()
  })

  it('opens and saves a shortcut draft in its project even when another workspace and start view are active', async () => {
    await storeWorkspaces([
      { id: 'home', name: 'Home', default: true, icon: '', color: '', role: 'owner', ownerId: 'u1', members: [], groups: [] },
      { id: 'work', name: 'Work', default: false, icon: '', color: '', role: 'owner', ownerId: 'u1', members: [], groups: [] },
    ])
    await switchTo('work')
    const pid = await createProject({ name: 'Groceries' })
    await switchTo('home')
    await setStartView('last')
    await rememberList({ view: 'today' })
    history.replaceState(null, '', `/?add=Milk&project=${pid}&priority=1`)
    const r = await launch()
    try {
      await waitFor(() => document.querySelector<HTMLTextAreaElement>('[data-quick-add-sheet] textarea')?.value === '#Groceries p1 Milk', 'the editable preset opens')
      await waitFor(() => !!document.querySelector('[data-sheet-chip="project"]'), 'quick add recognizes the project')
      expect(openStartView).not.toHaveBeenCalled()
      expect(location.pathname).toBe('/')
      expect(await db.tasks.count()).toBe(0)
      await type(document.querySelector<HTMLTextAreaElement>('[data-quick-add-sheet] textarea')!, '#Groceries p2 Oat milk')
      await click(document.querySelector('[data-sheet-send]')!)
      await waitFor(async () => (await db.tasks.count()) === 1, 'the draft is saved locally')
      expect(await currentWorkspaceId()).toBe('work')
      expect(await db.tasks.toArray()).toMatchObject([{ title: 'Oat milk', priority: 2, project_id: pid }])
    } finally { await r.unmount() }
  })

  it('leaves a deep link or a notification tap alone', async () => {
    const pid = await createProject({ name: 'Groceries' })
    const tid = await createTask({ title: 'Milk' })
    await setStartView('last')
    await rememberList({ view: 'project', id: pid })

    // A notification tap: /?task=<id>.
    history.replaceState(null, '', `/?task=${tid}`)
    const tap = await launch()
    await waitFor(() => location.pathname === `/task/${tid}`, 'the task opens')
    await tap.unmount()

    // A link to another page keeps its page.
    navigate({ view: 'today' })
    const link = await launch()
    await waitFor(async () => (await lastList())?.view === 'today', 'Today is remembered')
    expect(location.pathname).toBe('/today')
    await link.unmount()
  })
})

// OpenSpec start-view-all-projects, task 2.2: a built-in start view, through the same launch.
describe('the All projects start view on launch', () => {
  it('opens the Projects page when the app opens at its root', async () => {
    await createProject({ name: 'Groceries' })
    await setStartView('projects')
    const r = await launch()
    await waitFor(() => location.pathname === '/projects', 'the Projects page opens')
    await waitFor(() => document.body.textContent?.includes('Groceries') ?? false, 'the project is listed')
    expect(document.body.textContent).not.toContain('start view was deleted')
    await r.unmount()
  })

  it('opens the Projects page on a phone too, through the shared shell', async () => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes('min-width') ? minWidthPx(q) <= 390 : false, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    await createProject({ name: 'Groceries' })
    await setStartView('projects')
    const r = await launch()
    await waitFor(() => location.pathname === '/projects', 'the Projects page opens')
    await waitFor(() => document.querySelector('[data-phone-head] [data-page-title]')?.textContent === 'Projects', 'the phone header names it')
    await waitFor(() => document.body.textContent?.includes('Groceries') ?? false, 'the project is listed')
    await r.unmount()
  })

  it('leaves a notification tap alone', async () => {
    const tid = await createTask({ title: 'Milk' })
    await setStartView('projects')
    history.replaceState(null, '', `/?task=${tid}`)
    const push = vi.spyOn(history, 'pushState')
    const replace = vi.spyOn(history, 'replaceState')
    const r = await launch()
    await waitFor(() => location.pathname === `/task/${tid}`, 'the task opens')
    const paths = [...push.mock.calls, ...replace.mock.calls].map((c) => String(c[2] ?? ''))
    expect(paths.some((p) => p.startsWith('/projects'))).toBe(false)
    expect(vi.mocked(openStartView)).not.toHaveBeenCalled()
    push.mockRestore(); replace.mockRestore()
    await r.unmount()
  })

  // start-view-all-projects D7: the launch keeps focus where the browser put it, so a shortcut typed at once works.
  it('does not focus the find field when the launch opens it, but does when Projects is opened', async () => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes('pointer: fine') || (q.includes('min-width') && minWidthPx(q) <= 1280), media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia
    await createProject({ name: 'Groceries' })
    await setStartView('projects')
    const r = await launch()
    await waitFor(() => !!document.querySelector('[data-projects-find]'), 'the find field is shown')
    expect(openedByLaunch()).toBe(true)
    expect(document.activeElement?.hasAttribute('data-projects-find')).toBe(false)
    navigate({ view: 'today' })
    await waitFor(() => !document.querySelector('[data-projects-find]'), 'Today is shown')
    navigate({ view: 'projects' })
    await waitFor(() => document.activeElement?.hasAttribute('data-projects-find') ?? false, 'opened normally, the find field takes focus')
    expect(openedByLaunch()).toBe(false)
    await r.unmount()
  })

  it('opens the Inbox for a start view this version does not know', async () => {
    await db.meta.put({ key: 'startView', value: 'from-a-later-version' })
    const r = await launch()
    await opened()
    expect(location.pathname).toBe('/')
    expect(document.body.textContent).not.toContain('start view was deleted')
    await r.unmount()
  })
})

describe('a calendar page as the start view (#3690)', () => {
  it('opens the Week when the app opens at its root, and the Inbox when the workspace has no calendar', async () => {
    await setStartView('calendar:week')
    expect(await resolveStartView()).toEqual({ kind: 'last', list: { view: 'week' } })
    const r = await launch()
    await opened()
    expect(location.pathname).toBe('/week')
    await r.unmount()
    vi.mocked(openStartView).mockClear()
    navigate({ view: 'inbox' })
    await db.workspaces.bulkPut([{ id: 'home', name: 'Home', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features: { calendar: false } } as Workspace])
    await switchTo('home')
    const again = await launch()
    await opened()
    expect(location.pathname).toBe('/')
    await again.unmount()
  })
})
