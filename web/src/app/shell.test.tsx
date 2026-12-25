// @vitest-environment happy-dom
// Every view opens a task the same way (OpenSpec change task-full-page, superseding
// ux-overhaul D1's panel slot for tasks): as its page at /task/<id>, with Esc
// returning to the view it was opened from.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTaskOpen } from '../lib/userPrefs'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { createView } from '../lib/views'
import { flush, key, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetPanel()
})

const pageFor = () => document.querySelector('[data-task-page]')?.getAttribute('data-task-page') ?? null
const rowOf = (title: string) => [...document.querySelectorAll<HTMLElement>('[data-task-id]')].find((r) => r.textContent?.includes(title))!

async function openByClick(title: string) {
  const row = rowOf(title)
  const open = row.querySelector<HTMLButtonElement>('button.min-w-0')!
  await flush()
  open.click()
  await waitFor(() => pageFor() !== null)
}

describe('every view opens a task as its page', () => {
  it('opens from the Inbox, a project, the Filter view and a saved view; Esc returns to each', async () => {
    const project = await createProject({ name: 'Home' })
    const inboxTask = await createTask({ title: 'Renew passport', priority: 1 })
    const projectTask = await createTask({ title: 'Paint the fence', project_id: project, priority: 1 })
    const view = await createView({ name: 'Urgent', query: 'p1', pinned: true })
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Renew passport'))

    // Inbox: Enter on the selected row.
    await key(document.body, 'j')
    await key(document.body, 'Enter')
    await waitFor(() => pageFor() === inboxTask)
    expect(location.pathname).toBe(`/task/${inboxTask}`)
    expect(document.querySelectorAll('aside[data-detail-variant="panel"]')).toHaveLength(0)

    // Escape returns to the list.
    await key(document.body, 'Escape')
    await waitFor(() => pageFor() === null && location.pathname === '/')

    // Project view.
    navigate({ view: 'project', id: project })
    await waitFor(() => r.container.textContent!.includes('Paint the fence'))
    await openByClick('Paint the fence')
    expect(pageFor()).toBe(projectTask)
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === `/project/${project}`)

    // The Filter view: its query comes back with it.
    navigate({ view: 'filter', q: 'p1' })
    await waitFor(() => r.container.textContent!.includes('Renew passport') && r.container.textContent!.includes('Paint the fence'))
    await openByClick('Paint the fence')
    await key(document.body, 'Escape')
    await waitFor(() => location.pathname === '/views/new' && new URLSearchParams(location.search).get('q') === 'p1')

    // Saved view.
    navigate({ view: 'view', id: view })
    await waitFor(() => !!document.querySelector(`[data-drop-target^="vrow:"][data-task-id="${inboxTask}"]`), 'the saved view task row')
    await openByClick('Renew passport')
    expect(pageFor()).toBe(inboxTask)
    await r.unmount()
  })

  it('opens the task named in an older ?task= address as its page', async () => {
    const id = await createTask({ title: 'Call the bank', due: { date: '2099-01-05' } })
    navigate({ view: 'upcoming' })
    history.replaceState(null, '', `/upcoming?task=${id}`)
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => pageFor() === id)
    expect(location.pathname).toBe(`/task/${id}`)
    await r.unmount()
  })

  it('opens the note or project named in a ?note= or ?project= address and drops the parameter (note-links D7)', async () => {
    history.replaceState(null, '', '/upcoming?note=n-1&x=1')
    let r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => location.pathname === '/notes/n-1')
    expect(location.search).toBe('')
    await r.unmount()
    history.replaceState(null, '', '/?project=p-1')
    r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => location.pathname === '/project/p-1')
    expect(location.search).toBe('')
    await r.unmount()
  })

  it('loads the calendar, settings and import screens on first visit and renders them', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    navigate({ view: 'week' })
    await waitFor(() => !!document.querySelector('[data-calendar-page="week"]'))
    navigate({ view: 'settings' })
    await waitFor(() => !!document.querySelector('[data-settings-pane]'))
    navigate({ view: 'import' })
    await waitFor(() => r.container.textContent!.includes('Import data'))
    await r.unmount()
  })

  it('the page scrolls with the same thin scrollbar as the sidebar (consistent-scrollbars)', async () => {
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    expect(r.container.querySelector('[data-main-scroller]')!.classList.contains('ui-scroller')).toBe(true)
    await r.unmount()
  })

  it('a task deleted while its page is open says so', async () => {
    // A project: the Inbox keeps its task beside the list from 1024 px instead (inbox-split).
    const pid = await createProject({ name: 'Home' })
    const id = await createTask({ title: 'Old chore', project_id: pid })
    navigate({ view: 'project', id: pid })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => r.container.textContent!.includes('Old chore'))
    await openByClick('Old chore')
    expect(pageFor()).toBe(id)
    const { deleteTask } = await import('../lib/ops')
    await deleteTask(id)
    await waitFor(() => pageFor() === null && r.container.textContent!.includes('This task no longer exists.'))
    await r.unmount()
  })
})

describe('task page order (task-panel-notes-below 2.1, GitHub issue 444)', () => {
  it('reads the title, then the facts, then the notes, so narrow screens show the facts above a long note', async () => {
    const id = await createTask({ title: 'Long plan', description: 'Line one.' })
    navigate({ view: 'task', id })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => pageFor() === id && !!document.querySelector('[data-task-facts]') && !!document.querySelector('[data-task-notes-block] .notes-host, [data-task-notes-block] .notes-editor'))
    const page = document.querySelector('[data-task-page]')!
    const parts = ['[data-task-content]', '[data-task-facts]', '[data-task-notes-block]', '[data-task-rest]'].map((sel) => page.querySelector(sel)!)
    for (let i = 1; i < parts.length; i++) expect(parts[i - 1].compareDocumentPosition(parts[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `block ${i - 1} before block ${i}`).toBeTruthy()
    expect(page.querySelector('[data-task-content] .notes-host')).toBeNull()
    await r.unmount()
  })
})

// These tests open tasks as pages: the side panel became the default with calm-precise-desktop (D6).
beforeEach(async () => { await setTaskOpen('page') })
