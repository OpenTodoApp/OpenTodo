// @vitest-environment happy-dom
// Dropping a task on the sidebar (OpenSpec change ux-feedback-2, tasks 3.1–3.4;
// project-organization "Drop a task on a project", labels "Drop a task on a label"):
// the ring on the target and no list drop line, Escape, the move and the label as
// one batch with Undo, the bulk selection, viewers' projects, and board cards.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setFavourite } from '../lib/favourites'
import { createLabel } from '../lib/labels'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { toggleCollapsedProject } from '../lib/projects'
import { saveViewMode } from '../lib/sections'
import type { Task, User } from '../lib/types'
import { addLabelUndoable, anytimeDropUndoable, moveManyUndoable, todayDropUndoable } from '../lib/undoActions'
import { undoBatch } from '../lib/undo'
import { render, waitFor } from '../ui/test-utils'
import { hideBulkToast } from './bulk/toastStore'
import { resetPanel } from './panel'
import { navigate } from './router'
import { Shell } from './Shell'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', createdAt: 0 } as User

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 21, 10, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  hideBulkToast()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

const shell = async (route: Parameters<typeof navigate>[0]) => { navigate(route); return render(<Shell user={user} onLogout={() => {}} />) }
const row = (id: string) => document.querySelector<HTMLElement>(`[data-task-id="${id}"]`)!
const target = (value: string) => document.querySelector<HTMLElement>(`[data-task-drop="${value}"]`)!
const toast = () => document.querySelector('[data-bulk-toast]')?.textContent ?? ''
const task = async (id: string) => (await db.tasks.get(id)) as Task

/** Press on `el`, move over `over`, then release there (or press Escape first). */
async function drag(el: Element, over: Element, opts: { escape?: boolean } = {}) {
  document.elementFromPoint = () => over
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 }))
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 120 }))
  })
  const active = over.closest('[data-task-drop]')?.hasAttribute('data-drop-active') ?? false
  const line = !!document.querySelector('[data-drop-indicator]')
  await act(async () => {
    if (opts.escape) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 120 }))
  })
  return { active, line }
}

describe('drop a task on a project', () => {
  it('Drop on a project: the project rings, the list shows no drop line, and the task moves with an Undo toast', async () => {
    const home = await createProject({ name: 'Home renovation' })
    const id = await createTask({ title: 'Buy paint' })
    const r = await shell({ view: 'inbox' })
    await waitFor(() => !!row(id) && !!target(`project:${home}`))
    const { active, line } = await drag(row(id), target(`project:${home}`))
    expect([active, line]).toEqual([true, false])
    await waitFor(() => toast().includes('Moved to Home renovation'))
    expect(toast()).toContain('Undo')
    expect((await task(id)).project_id).toBe(home)
    await r.unmount()
  })

  it('Escape cancels the drag and nothing moves', async () => {
    const home = await createProject({ name: 'Home' })
    const id = await createTask({ title: 'Stay put' })
    const r = await shell({ view: 'inbox' })
    await waitFor(() => !!row(id) && !!target(`project:${home}`))
    await drag(row(id), target(`project:${home}`), { escape: true })
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag ended')
    expect((await task(id)).project_id ?? null).toBeNull()
    await r.unmount()
  })

  it('works from a list that is not ordered by hand (Today), and onto the Inbox', async () => {
    const work = await createProject({ name: 'Work' })
    const id = await createTask({ title: 'Report', project_id: work, due: { date: '2026-10-21' } })
    const r = await shell({ view: 'today' })
    await waitFor(() => !!row(id) && !!target('inbox'))
    const { active } = await drag(row(id), target('inbox'))
    expect(active).toBe(true)
    await waitFor(() => toast().includes('Moved to Inbox'))
    expect((await task(id)).project_id ?? null).toBeNull()
    await r.unmount()
  })

  it('Viewer of a shared project: no drop ring and releasing there changes nothing', async () => {
    const shared = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: shared, role: 'viewer', ownerId: 'someone', members: [] })
    const mine = await createProject({ name: 'Mine' })
    const id = await createTask({ title: 'Keep me' })
    const r = await shell({ view: 'inbox' })
    // The task row too: under load it can render after the sidebar.
    await waitFor(() => !!document.querySelector(`[data-project-row="${shared}"]`) && !!target(`project:${mine}`) && !!row(id))
    const viewerRow = document.querySelector(`[data-project-row="${shared}"]`)!
    expect(viewerRow.hasAttribute('data-task-drop')).toBe(false)
    const { active } = await drag(row(id), viewerRow)
    expect(active).toBe(false)
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag ended')
    expect((await task(id)).project_id ?? null).toBeNull()
    await r.unmount()
  })

  it('Several selected tasks move as one batch and one Undo moves all three back', async () => {
    const work = await createProject({ name: 'Work' })
    const ids = await Promise.all(['One', 'Two', 'Three'].map((title) => createTask({ title })))
    const r = await moveManyUndoable(ids, work, 'Work')
    for (const id of ids) expect((await task(id)).project_id).toBe(work)
    expect(r.label).toBe('Moved to Work')
    const u = await undoBatch(r.entry!.id)
    expect(u.restored).toBe(3)
    for (const id of ids) expect((await task(id)).project_id ?? null).toBeNull()
  })

  it('Board cards drop on a sidebar project too', async () => {
    const q4 = await createProject({ name: 'Q4' })
    const other = await createProject({ name: 'Other' })
    await saveViewMode(q4, 'board')
    const id = await createTask({ title: 'Card', project_id: q4 })
    const r = await shell({ view: 'project', id: q4 })
    await waitFor(() => !!document.querySelector(`[data-task-id="${id}"]`) && !!target(`project:${other}`))
    await drag(row(id), target(`project:${other}`))
    await waitFor(() => toast().includes('Moved to Other'))
    expect((await task(id)).project_id).toBe(other)
    await r.unmount()
  })
})

describe('drop a task on a label', () => {
  it('Add a label by dropping on a pinned label: the task keeps its labels and its place', async () => {
    const errand = await createLabel({ name: 'errand' })
    const call = await createLabel({ name: 'call' })
    await setFavourite('label', errand, true)
    const id = await createTask({ title: 'Call the plumber', labels: [call] })
    const r = await shell({ view: 'inbox' })
    await waitFor(() => !!row(id) && !!target(`label:${errand}`))
    await drag(row(id), target(`label:${errand}`))
    await waitFor(() => toast().includes('Added errand'))
    expect((await task(id)).labels).toEqual([call, errand])
    expect((await task(id)).project_id ?? null).toBeNull()
    await r.unmount()
  })

  it('Already labelled: nothing is written and the toast says so', async () => {
    const errand = await createLabel({ name: 'errand' })
    const id = await createTask({ title: 'Has it', labels: [errand] })
    const before = await db.outbox.count()
    const r = await addLabelUndoable([id], errand, 'errand')
    expect([r.entry, r.label]).toEqual([null, 'Already has errand'])
    expect(await db.outbox.count()).toBe(before)
  })

  it('Two selected tasks get the label as one batch', async () => {
    const waiting = await createLabel({ name: 'waiting' })
    const ids = await Promise.all(['A', 'B'].map((title) => createTask({ title })))
    const r = await addLabelUndoable(ids, waiting, 'waiting')
    for (const id of ids) expect((await task(id)).labels).toEqual([waiting])
    expect(r.entry?.count).toBe(2)
  })
})

describe('drag a project in the sidebar (issue 544)', () => {
  const projectRow = (id: string) => document.querySelector<HTMLElement>(`[data-project-row="${id}"]`)!

  it('shows one indicator: the drop line at the level the project lands on, without the drop-target ring', async () => {
    const clients = await createProject({ name: 'Clients' })
    const acme = await createProject({ name: 'Acme', parent_id: clients })
    await toggleCollapsedProject(clients, false)
    const r = await shell({ view: 'inbox' })
    await waitFor(() => !!projectRow(acme) && !!projectRow(clients))
    // Without layout every row is zero high, so the pointer is in its top quarter: before Clients, at the top level.
    document.elementFromPoint = () => projectRow(clients)
    await act(async () => {
      projectRow(acme).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 }))
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: 60 }))
    })
    await waitFor(() => !!document.querySelector('[data-drop-indicator]'), 'the drop line')
    const lines = document.querySelectorAll<HTMLElement>('[data-drop-indicator]')
    expect(lines).toHaveLength(1)
    expect(lines[0].getAttribute('data-drop-indicator')).toBe('before')
    expect(lines[0].getAttribute('data-drop-level')).toBe('0')
    expect(projectRow(clients).className).not.toContain('data-drop-active:ring')
    expect(projectRow(clients).className).not.toContain('ring-2')
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: 60 })) })
    await waitFor(async () => (await db.projects.get(acme))?.parent_id === null, 'Acme at the top level')
    // A task dragged over a project still rings it.
    await waitFor(() => projectRow(clients).className.includes('data-drop-active:ring-2'), 'the task-drop ring back')
    await r.unmount()
  })
})

// drop-on-today (GitHub issue 1328): the sidebar's Today plans a dropped task for today.
describe('drop a task on Today', () => {
  it('Drop on Today: Today rings, the task is planned for today and the toast offers Undo', async () => {
    const work = await createProject({ name: 'Work' })
    const id = await createTask({ title: 'Report', project_id: work })
    const r = await shell({ view: 'project', id: work })
    await waitFor(() => !!row(id) && !!target('today'))
    const { active, line } = await drag(row(id), target('today'))
    expect([active, line]).toEqual([true, false])
    await waitFor(() => toast().includes('Scheduled for today'))
    expect(toast()).toContain('Undo')
    expect((await task(id)).due).toEqual({ date: '2026-10-21' })
    expect((await task(id)).project_id).toBe(work)
    await r.unmount()
  })

  it('keeps a time the task already has, and Escape changes nothing', async () => {
    const work = await createProject({ name: 'Work' })
    const timed = await createTask({ title: 'Call', project_id: work, due: { date: '2026-10-25', time: '09:30' } })
    const still = await createTask({ title: 'Stay', project_id: work })
    const r = await shell({ view: 'project', id: work })
    await waitFor(() => !!row(timed) && !!row(still) && !!target('today'))
    await drag(row(still), target('today'), { escape: true })
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag ended')
    expect((await task(still)).due ?? null).toBeNull()
    await drag(row(timed), target('today'))
    await waitFor(async () => (await task(timed)).due?.date === '2026-10-21')
    expect((await task(timed)).due).toEqual({ date: '2026-10-21', time: '09:30' })
    await r.unmount()
  })

  it('Several selected tasks: one batch, one Undo puts them back; a task already today writes nothing', async () => {
    const ids = await Promise.all(['One', 'Two'].map((title) => createTask({ title })))
    const already = await createTask({ title: 'Done today', due: { date: '2026-10-21' } })
    const r = await todayDropUndoable([...ids, already], '2026-10-21')
    expect(r.label).toBe('2 tasks scheduled for today')
    for (const id of ids) expect((await task(id)).due).toEqual({ date: '2026-10-21' })
    const u = await undoBatch(r.entry!.id)
    expect(u.restored).toBe(2)
    for (const id of ids) expect((await task(id)).due ?? null).toBeNull()
    expect((await todayDropUndoable([already], '2026-10-21')).entry).toBeNull()
  })

  it('Viewer of a shared project: dropping its task on Today changes nothing', async () => {
    const shared = await createProject({ name: 'Family' })
    const id = await createTask({ title: 'Theirs', project_id: shared })
    await db.memberships.put({ projectId: shared, role: 'viewer', ownerId: 'someone', members: [] })
    const r = await shell({ view: 'project', id: shared })
    await waitFor(() => !!row(id) && !!target('today'))
    await drag(row(id), target('today'))
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag ended')
    expect((await task(id)).due ?? null).toBeNull()
    await r.unmount()
  })
})

// anytime-drop (GitHub issue 3104): the sidebar's Anytime clears a dropped task's schedule and keeps its deadline.
describe('drop a task on Anytime', () => {
  it('Drop on Anytime: Anytime rings, the date and start clear, the project and deadline stay, and Undo puts the date back', async () => {
    const work = await createProject({ name: 'Work' })
    const id = await createTask({ title: 'Report', project_id: work, due: { date: '2026-10-21', time: '09:30' }, deadline: '2026-10-30' })
    const r = await shell({ view: 'today' })
    await waitFor(() => !!row(id) && !!target('anytime'))
    const { active, line } = await drag(row(id), target('anytime'))
    expect([active, line]).toEqual([true, false])
    await waitFor(() => toast().includes('Date removed from 1 task'))
    expect(toast()).toContain('Undo')
    const after = await task(id)
    expect([after.due ?? null, after.deadline, after.project_id]).toEqual([null, '2026-10-30', work])
    await r.unmount()
  })

  it('Several selected tasks: one batch and one Undo; an undated task writes nothing; a repeating task keeps its date', async () => {
    const ids = await Promise.all([createTask({ title: 'One', due: { date: '2026-10-21' } }), createTask({ title: 'Two', start: '2026-10-25' })])
    const loose = await createTask({ title: 'Loose' })
    const series = await createTask({ title: 'Water plants', due: { date: '2026-10-21' }, recurrence: 'every day' })
    const r = await anytimeDropUndoable([...ids, loose, series])
    expect(r.label).toBe('Date removed from 2 tasks · “Water plants” repeats, so it stays scheduled')
    for (const id of ids) expect([(await task(id)).due ?? null, (await task(id)).start ?? null]).toEqual([null, null])
    expect((await task(series)).due).toEqual({ date: '2026-10-21' })
    const u = await undoBatch(r.entry!.id)
    expect(u.restored).toBe(2)
    expect((await task(ids[0])).due).toEqual({ date: '2026-10-21' })
    expect((await task(ids[1])).start).toBe('2026-10-25')
    const none = await anytimeDropUndoable([loose])
    expect([none.entry, none.label]).toEqual([null, ''])
  })

  it('Viewer of a shared project: dropping its task on Anytime changes nothing', async () => {
    const shared = await createProject({ name: 'Family' })
    const id = await createTask({ title: 'Theirs', project_id: shared, due: { date: '2026-10-21' } })
    await db.memberships.put({ projectId: shared, role: 'viewer', ownerId: 'someone', members: [] })
    const r = await shell({ view: 'project', id: shared })
    await waitFor(() => !!row(id) && !!target('anytime'))
    await drag(row(id), target('anytime'))
    await waitFor(() => !document.querySelector('[data-drag-ghost]'), 'the drag ended')
    expect((await task(id)).due).toEqual({ date: '2026-10-21' })
    await r.unmount()
  })
})
