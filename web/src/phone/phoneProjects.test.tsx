// @vitest-environment happy-dom
// The Projects tab on a phone (OpenSpec change calm-mobile, task 2.4): top-level projects
// as cards with their counts, sub-projects included, and their next task; feature tiles
// only while their feature is on; the desktop table from 768 px.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId, setTaskCompleted, updateProject } from '../lib/ops'
import type { User, WorkspaceEntry } from '../lib/types'
import { storeWorkspaces } from '../lib/workspaces'
import { minWidthPx, render, waitFor } from '../ui/test-utils'
import { resetPanel } from '../app/panel'
import { navigate } from '../app/router'
import { Shell } from '../app/Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const workspace = (features: Record<string, boolean>): WorkspaceEntry =>
  ({ id: 'w-p', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u1', features, members: [], groups: [] })
let width = 390
const original = window.matchMedia

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  width = 390
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width') ? minWidthPx(q) <= width : false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { window.matchMedia = original; vi.unstubAllGlobals() })

const card = (id: string) => document.querySelector<HTMLElement>(`[data-project-card="${id}"]`)

async function open() {
  navigate({ view: 'projects' })
  const r = await render(<Shell user={user} onLogout={() => {}} />)
  await waitFor(() => !!document.querySelector('[data-phone-projects]'), 'the phone Projects tab')
  return r
}

describe('Projects on a phone', () => {
  it('opened at /projects#archived, as a reload or a link from Settings does, shows the archived projects', async () => {
    // The address keeps no fragment (router addressOf): only the page's own hash says archived.
    navigate({ view: 'projects' })
    history.replaceState(null, '', '/projects#archived')
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => document.body.textContent!.includes('No archived projects'), 'the archived projects')
    expect(document.querySelector('[data-phone-projects]')).toBeNull()
    history.replaceState(null, '', '/')
    await r.unmount()
  })

  it('shows each top-level project as a card with its counts, sub-projects included, and its next task', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    const done = await createTask({ title: 'Buy paint', project_id: home })
    await setTaskCompleted(done, true)
    await createTask({ title: 'Paint the fence', project_id: home, due: { date: '2030-05-02' } })
    await createTask({ title: 'Plant the roses', project_id: garden, due: { date: '2030-05-01' } })
    const r = await open()
    await waitFor(() => card(home)?.querySelector('[data-project-count]')?.textContent === '1 of 3', 'the counts')
    expect(card(garden)).toBeNull()
    expect(card(home)!.querySelector('[data-project-next]')!.textContent).toBe('Plant the roses')
    expect(card(home)!.querySelectorAll('[data-project-progress] > span')).toHaveLength(3)
    await r.unmount()
  })

  it('shows an area\'s open tasks, sub-projects included, and no progress bar (#3181)', async () => {
    const home = await createProject({ name: 'Home' })
    await updateProject(home, { flow_mode: 'area' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    await setTaskCompleted(await createTask({ title: 'Buy paint', project_id: home }), true)
    await createTask({ title: 'Paint the fence', project_id: home })
    await createTask({ title: 'Plant the roses', project_id: garden })
    // A deferred task is not open yet, as in the sidebar.
    await createTask({ title: 'Prune', project_id: home, start: '2099-01-01' })
    const r = await open()
    await waitFor(() => card(home)?.querySelector('[data-project-count]')?.textContent === '2 open tasks', 'the open count')
    expect(card(home)!.querySelector('[data-project-progress]')).toBeNull()
    await r.unmount()
  })

  it('shows a reusable list\'s open tasks and no progress bar', async () => {
    const list = await createProject({ name: 'Groceries' })
    await updateProject(list, { reusable: true })
    await setTaskCompleted(await createTask({ title: 'Milk', project_id: list }), true)
    await createTask({ title: 'Bread', project_id: list })
    const r = await open()
    await waitFor(() => card(list)?.querySelector('[data-project-count]')?.textContent === '1 open task', 'the open count')
    expect(card(list)!.querySelector('[data-project-progress]')).toBeNull()
    await r.unmount()
  })

  it('shows a feature tile only while its feature is on', async () => {
    await storeWorkspaces([workspace({ notes: false, habits: false })])
    await createProject({ name: 'Home' })
    const r = await open()
    // Until the workspace row is read every feature counts as on; then Notes goes and Calendar stays.
    await waitFor(() => !document.querySelector('[data-feature-tile="notes"]'), 'no Notes tile')
    expect(document.querySelector('[data-feature-tile="calendar"]')).not.toBeNull()
    expect(document.querySelector('[data-new-project]')).not.toBeNull()
    await r.unmount()
  })

  it('puts the feature tiles first, whatever the number of projects', async () => {
    const home = await createProject({ name: 'Home' })
    await createProject({ name: 'Work' })
    const r = await open()
    await waitFor(() => !!card(home) && !!document.querySelector('[data-feature-tiles]'), 'the cards and the tiles')
    const tiles = document.querySelector('[data-feature-tiles]')!
    expect(tiles.compareDocumentPosition(card(home)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await r.unmount()
  })

  it('keeps the table from 768 px', async () => {
    width = 1024
    navigate({ view: 'projects' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-testid="projects-page"]'), 'the projects page')
    expect(document.querySelector('[data-phone-projects]')).toBeNull()
    await r.unmount()
  })
})
