// @vitest-environment happy-dom
// Updates by touch (OpenSpec change touch-open-and-controls, "A tap opens a feed row
// by touch"): with a coarse pointer a tap on a row opens its task, or its project when
// the entry has no task, and a control inside the row does only its own thing; with a
// fine pointer a click selects and a double click opens, as before.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { applyOps, resetDeviceId } from '../lib/ops'
import { setCurrentUserId } from '../lib/sharing'
import type { Op } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { FeedView } from './FeedView'
import { navigate } from './router'

const original = window.matchMedia
let coarse = false
let n = 0
let seq = 0
beforeEach(async () => {
  useDatabase(`feed-view-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('alice')
  coarse = false
  window.matchMedia = ((q: string) => ({
    matches: /pointer:\s*coarse/.test(q) ? coarse : /pointer:\s*fine/.test(q) ? !coarse : false, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
  navigate({ view: 'feed' })
})
afterEach(() => {
  window.matchMedia = original
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const op = (entity: Op['entity'], entityId: string, field: string, value: unknown, ts: number): Op =>
  ({ id: `o-${seq++}`, entity, entityId, field, value, ts, device: 'd', actor: 'bob' })

/** A shared project Bob created, and a task he added to it: one entry without a task, one with. */
async function seed() {
  const now = Date.now()
  await db.memberships.put({ projectId: 'house', role: 'editor', ownerId: 'bob', members: [] })
  await applyOps([
    op('project', 'house', 'name', 'House', now - 40_000), op('project', 'house', 'created_at', now - 40_000, now - 40_000),
    op('task', 'quotes', 'title', 'Get three quotes', now - 30_000), op('task', 'quotes', 'project_id', 'house', now - 30_000),
    op('task', 'quotes', 'created_at', now - 30_000, now - 30_000),
  ])
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-feed-id]')]
const taskRow = () => rows().find((li) => li.textContent?.includes('Get three quotes'))!
const projectRow = () => rows().find((li) => !li.textContent?.includes('Get three quotes'))!
const selected = (li: HTMLElement) => li.className.includes('bg-selected-row')

async function feed() {
  await seed()
  const r = await render(<FeedView />)
  await waitFor(() => rows().length === 2, 'the two entries')
  return r
}

describe('Updates by touch', () => {
  it('a tap on a row\'s text opens the entry\'s task', async () => {
    coarse = true
    const r = await feed()
    expect(location.pathname).toBe('/updates')
    // The words of the entry, not a control inside it.
    await click(taskRow().querySelector('strong')!)
    expect(location.pathname).toBe('/task/quotes')
    await r.unmount()
  })

  it('a tap on the project inside the row opens the project and not the task', async () => {
    coarse = true
    const r = await feed()
    const project = [...taskRow().querySelectorAll('button')].find((b) => b.textContent === 'House')!
    await click(project)
    expect(location.pathname).toBe('/project/house')
    await r.unmount()
  })

  it('a tap on a word that explains itself in a tooltip opens nothing: the tap is the tooltip\'s (tooltip-tap)', async () => {
    coarse = true
    const r = await feed()
    // The tooltip marks its trigger with data-tip; "(pending)" beside an entry not yet synced is one.
    const word = document.createElement('span')
    word.setAttribute('data-tip', 'Not yet synced')
    taskRow().append(word)
    const before = location.pathname
    await click(word)
    expect(location.pathname).toBe(before)
    word.remove()
    await r.unmount()
  })

  it('a tap on the task\'s name inside the row opens the task once', async () => {
    coarse = true
    const r = await feed()
    const before = history.length
    // The name is an inline link (header-diet), so it wraps with its sentence on a phone.
    await click([...taskRow().querySelectorAll('a')].find((b) => b.textContent === 'Get three quotes')!)
    expect(location.pathname).toBe('/task/quotes')
    expect(history.length).toBe(before + 1)
    await r.unmount()
  })

  it('an entry with no task opens its project', async () => {
    coarse = true
    const r = await feed()
    expect(projectRow().textContent).toContain('created the project')
    await click(projectRow().querySelector('strong')!)
    expect(location.pathname).toBe('/project/house')
    await r.unmount()
  })
})

describe('Updates with a mouse', () => {
  it('one click selects the row and opens nothing, and a double click opens', async () => {
    const r = await feed()
    expect(selected(taskRow())).toBe(false)
    await click(taskRow().querySelector('strong')!)
    expect(selected(taskRow())).toBe(true)
    expect(selected(projectRow())).toBe(false)
    expect(location.pathname).toBe('/updates')
    await act(async () => { taskRow().querySelector('strong')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
    expect(location.pathname).toBe('/task/quotes')
    await r.unmount()
  })
})

// Entries name the task as it was then (activity-title-then).
describe('Updates name the task as it was then', () => {
  const texts = () => rows().map((li) => li.textContent ?? '')

  it('three renames show three titles, from what the device holds (offline too)', async () => {
    const now = Date.now()
    await db.memberships.put({ projectId: 'house', role: 'editor', ownerId: 'bob', members: [] })
    await applyOps([
      op('project', 'house', 'name', 'House', now - 90_000),
      op('task', 'paint', 'title', 'Title 1', now - 60_000), op('task', 'paint', 'project_id', 'house', now - 60_000),
      op('task', 'paint', 'created_at', now - 60_000, now - 60_000),
    ])
    await applyOps([op('task', 'paint', 'title', 'Title 2', now - 40_000)])
    await applyOps([op('task', 'paint', 'title', 'Title 3', now - 20_000)])
    const r = await render(<FeedView />)
    await waitFor(() => rows().length === 4, 'the four entries')
    const task = texts().filter((s) => s.includes('Title'))
    expect(task.map((s) => s.match(/Title \d/g))).toEqual([['Title 3'], ['Title 2'], ['Title 1']])
    await r.unmount()
  })

  it('an older server page keeps its title at the time, and one without it falls back', async () => {
    const now = Date.now()
    await seed()
    const page = {
      events: [
        { id: 's1', kind: 'commented', actor: 'carol', actorName: 'Carol', entity: 'comment', entityId: 'c1', taskId: 'old1', taskTitle: 'Now called this', taskTitleThen: 'Called this then', ts: now - 200_000, opIds: ['s1'], changes: [], projectId: 'house', projectName: 'House' },
        { id: 's2', kind: 'commented', actor: 'carol', actorName: 'Carol', entity: 'comment', entityId: 'c2', taskId: 'old2', taskTitle: 'An older server', ts: now - 300_000, opIds: ['s2'], changes: [], projectId: 'house', projectName: 'House' },
      ],
      more: false,
    }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/v1/activity') ? new Response(JSON.stringify(page), { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response('{}', { status: 404 }))))
    const r = await render(<FeedView />)
    await waitFor(() => rows().length === 2, 'the local entries')
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Load older updates')!)
    await waitFor(() => rows().length === 4, 'the server entries')
    expect(texts().some((s) => s.includes('Called this then') && !s.includes('Now called this'))).toBe(true)
    expect(texts().some((s) => s.includes('An older server'))).toBe(true)
    await r.unmount()
  })
})
