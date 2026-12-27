// @vitest-environment happy-dom
// Completed tasks in every list (OpenSpec change completed-everywhere): each list ends
// with a closed Completed group of the tasks it would hold if they were open, until
// hidden in its Display options; reopening one there brings it back; the incremental
// list equals the one worked out in full.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { completedForView, patchCompletedForView, type ListScope } from '../lib/listGroups'
import { createProject, createTask, resetDeviceId, setTaskCompleted } from '../lib/ops'
import { createLabel } from '../lib/labels'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'
import type { ListRoute } from './task-list/useListModel'
import type { Task } from '../lib/types'

const TODAY = '2026-10-30'
let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 12, 0))
  useDatabase(`completed-everywhere-${n++}`)
  resetDeviceId()
  mockFetch(noPublicLinks)
  try { localStorage.clear() } catch { /* ignore */ }
})
afterEach(() => { vi.useRealTimers(); resetPanel() })

const group = () => document.querySelector<HTMLElement>('[data-completed-group]')
const titles = () => [...(group()?.querySelectorAll('[data-task-id] [data-row-title]') ?? [])].map((e) => e.textContent?.trim())
const done = async (task: Parameters<typeof createTask>[0]) => {
  const id = await createTask(task)
  vi.setSystemTime(Date.now() + 1000)
  await setTaskCompleted(id, true)
  return id
}

async function seed() {
  const work = await createProject({ name: 'Work' })
  const errand = await createLabel({ name: 'errand' })
  await done({ title: 'In the inbox' })
  await done({ title: 'Undated', project_id: work })
  await done({ title: 'Next week', project_id: work, due: { date: '2026-11-06' } })
  await done({ title: 'Last week', project_id: work, due: { date: '2026-10-23' } })
  await done({ title: 'Labelled', project_id: work, due: { date: '2026-10-23' }, labels: [errand] })
  await done({ title: 'Mine', project_id: work, due: { date: '2026-10-23' }, assignee_id: 'u1' })
  await createTask({ title: 'Still open' })
  return { work, errand }
}

describe('the Completed group of each list', () => {
  it.each<[string, (s: { errand: string }) => ListRoute, string[]]>([
    ['Inbox', () => ({ view: 'inbox' }), ['In the inbox']],
    ['Upcoming', () => ({ view: 'upcoming' }), ['Next week']],
    ['Anytime', () => ({ view: 'anytime' }), ['Undated', 'In the inbox']],
    ['Assigned to me', () => ({ view: 'assigned' }), ['Mine']],
    ['a label', (s) => ({ view: 'label', id: s.errand }), ['Labelled']],
  ])('%s: closed at the end, holding the tasks the list would hold', async (_name, route, expected) => {
    const r = await render(<TaskListView route={route(await seed())} userId="u1" />)
    await waitFor(() => group() !== null, 'the Completed group')
    const toggle = group()!.querySelector<HTMLElement>('[data-group-toggle]')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(titles()).toEqual([])
    await click(toggle)
    await waitFor(() => titles().length > 0, 'opened')
    expect(titles()).toEqual(expected)
    await r.unmount()
  })

  it('Hide in Display options removes it; reopening a task there brings it back to the list', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'inbox' }} userId="u1" />)
    await waitFor(() => group() !== null, 'the Completed group')
    await click(group()!.querySelector('[data-group-toggle]')!)
    await waitFor(() => titles().length === 1, 'opened')
    await click(group()!.querySelector('[data-task-id] [role="checkbox"], [data-task-id] button[aria-label^="Reopen"]')!)
    await waitFor(async () => (await db.tasks.toArray()).some((x) => x.title === 'In the inbox' && !x.completed_at), 'reopened')
    await waitFor(() => group() === null, 'nothing completed is left')
    await done({ title: 'Another' })
    await waitFor(() => group() !== null, 'the group returns')
    await click(r.container.querySelector('[data-display-trigger]')!)
    const select = () => document.querySelector<HTMLSelectElement>('select[aria-label="Completed tasks"]')
    await waitFor(() => select() !== null, 'the panel')
    expect(select()!.value).toBe('show')
    await act(async () => { select()!.value = 'hide'; select()!.dispatchEvent(new Event('change', { bubbles: true })) })
    await waitFor(() => group() === null, 'hidden')
    expect((await db.userPrefs.get('me'))!.inbox_done).toBe('hidden')
    await r.unmount()
  })
})

describe('completedForView', () => {
  it('leaves out deleted tasks, skipped occurrences, archived projects and older occurrences, and follows changes', async () => {
    const { work, errand } = await seed()
    const all = (await db.tasks.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1))
    const projects = await db.projects.toArray()
    const scopes: ListScope[] = [{ view: 'inbox' }, { view: 'upcoming' }, { view: 'anytime' }, { view: 'someday' }, { view: 'assigned' }, { view: 'label', id: errand }, { view: 'today' }, { view: 'project', id: work }]
    const ids = (tasks: Task[]) => tasks.map((x) => x.title)
    const target = all.find((x) => x.title === 'Undated')!
    const variants: Partial<Task>[] = [{ completed_at: null }, { deleted_at: 1 }, { skipped: true }, { due: { date: '2026-11-08' } }, { project_id: null }]
    for (const scope of scopes) {
      const before = completedForView(all, scope, projects, TODAY, 'u1', false)
      if (scope.view === 'today' || scope.view === 'project') expect(before).toEqual([])
      for (const v of variants) {
        const after = { ...target, ...v }
        const next = all.map((x) => (x === target ? after : x))
        expect(ids(patchCompletedForView(before, [{ id: target.id, before: target, after }], next, scope, projects, TODAY, 'u1', false)!), `${scope.view} ${JSON.stringify(v)}`)
          .toEqual(ids(completedForView(next, scope, projects, TODAY, 'u1', false)))
      }
    }
    expect(ids(completedForView(all, { view: 'anytime' }, projects.map((p) => ({ ...p, archived: true })), TODAY, 'u1', false))).toEqual(['In the inbox'])
    const twice = [1, 2].map((i) => ({ ...target, id: `z${i}`, title: `Occurrence ${i}`, series_id: 's', completed_at: i }))
    expect(ids(completedForView(twice, { view: 'anytime' }, projects, TODAY, 'u1', false))).toEqual(['Occurrence 2'])
  })
})
