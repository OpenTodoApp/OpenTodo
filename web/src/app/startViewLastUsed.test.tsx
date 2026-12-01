// @vitest-environment happy-dom
// The Last used start view on launch (OpenSpec change start-view-last-used): the shell
// remembers each list it shows, reopens it when the app opens at its root, keeps the
// list under a task page, and leaves a deep link alone.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { lastList, lastListSettled, rememberList } from '../lib/lastList'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { setStartView } from '../lib/views'
import { render, minWidthPx, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'
import { openTaskPage, resetTaskTrail } from './taskTrail'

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
    // The root shown meanwhile is not remembered over it.
    await lastListSettled()
    expect(await lastList()).toEqual({ view: 'project', id: pid })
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
    await waitFor(async () => (await lastList())?.view === 'inbox', 'the Inbox is the last list now')
    expect(location.pathname).toBe('/')
    expect(document.body.textContent).not.toContain('start view was deleted')
    await r.unmount()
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
