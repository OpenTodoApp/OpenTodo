// @vitest-environment happy-dom
// Picture covers on board cards (OpenSpec change board-covers; GitHub issue #3459): off
// by default, "Show covers on cards" writes the personal project_prefs.card_covers, a
// card shows its task's first image from the app's own route, the attachments list
// chooses another or none, and a removed cover falls back to the next image.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coverId } from '../lib/attachments'
import { db } from '../lib/db'
import { applyOps, createProject, createTask, mutate, resetDeviceId } from '../lib/ops'
import { createSection, saveViewMode } from '../lib/sections'
import type { Attachment, Op } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'
import { AttachmentsRow } from './task-detail/AttachmentsRow'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

let ts = 100
async function file(id: string, taskId: string, opts: { mime?: string; created?: number } = {}) {
  const op = (field: string, value: unknown, device = 'other'): Op => ({ id: `${id}-${field}`, entity: 'attachment', entityId: id, field, value, ts: ts++, device })
  await applyOps([op('task_id', taskId), op('author_id', 'ana'), op('name', `${id}.png`), op('mime', opts.mime ?? 'image/png'), op('size', 2048),
    op('sha256', 'ab'), op('created_at', opts.created ?? 5), op('uploaded_at', 9, 'server')])
}

async function board() {
  const p = await createProject({ name: 'Renovation' })
  const doing = await createSection(p, 'Doing')
  const a = await createTask({ title: 'Kitchen cabinets', project_id: p, section_id: doing })
  const b = await createTask({ title: 'Pick paint colours', project_id: p, section_id: doing })
  await saveViewMode(p, 'board')
  return { p, a, b }
}

const coverOf = (root: ParentNode, task: string) => root.querySelector<HTMLImageElement>(`[data-task-id="${task}"] [data-card-cover]`)

describe('coverId', () => {
  const att = (id: string, extra: Partial<Attachment> = {}) => ({ id, task_id: 't', mime: 'image/png', created_at: 1, deleted_at: null, url: null, comment_id: null, note_id: null, ...extra }) as Attachment
  it('picks the first image by creation, a chosen image, or none', () => {
    const rows = [att('b', { created_at: 2 }), att('pdf', { created_at: 0, mime: 'application/pdf' }), att('a', { created_at: 2 }), att('c', { created_at: 3 })]
    expect(coverId('', rows)).toBe('a')
    expect(coverId(undefined, rows)).toBe('a')
    expect(coverId('c', rows)).toBe('c')
    expect(coverId('none', rows)).toBeNull()
  })
  it('an id that names no candidate reads as the first image', () => {
    const rows = [att('a'), att('gone', { deleted_at: 9 }), att('link', { url: 'https://example.com/x.png' }), att('talk', { comment_id: 'c1' })]
    for (const choice of ['gone', 'link', 'talk', 'pdf', 'unknown']) expect(coverId(choice, rows)).toBe('a')
    expect(coverId('', [att('pdf', { mime: 'application/pdf' })])).toBeNull()
  })
})

describe('covers on board cards', () => {
  it('is off by default; Show covers on cards writes project_prefs.card_covers and shows the first image from the app route', async () => {
    const { p, a, b } = await board()
    await file('att-1', a, { created: 6 })
    await file('att-0', a, { created: 5 })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => r.container.querySelector(`[data-task-id="${a}"]`) !== null, 'the card')
    expect(coverOf(r.container, a)).toBeNull()
    await click(r.container.querySelector('button[aria-label="Project menu"]')!)
    await waitFor(() => !!document.querySelector('[data-menu-label="Show covers on cards"]'), 'the menu item')
    await click(document.querySelector('[data-menu-label="Show covers on cards"]')!)
    await waitFor(() => coverOf(r.container, a) !== null, 'the cover')
    const img = coverOf(r.container, a)!
    expect(img.getAttribute('src')).toBe('/api/v1/attachments/att-0/content')
    expect(img.getAttribute('alt')).toBe('')
    // Above the title, and a card without images shows none.
    const card = r.container.querySelector(`[data-task-id="${a}"]`)!
    expect(card.querySelector('[data-card-cover]')!.compareDocumentPosition(card.querySelector('[data-row-open]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(coverOf(r.container, b)).toBeNull()
    expect((await db.prefs.get(p))?.card_covers).toBe(true)
    const op = await db.outbox.filter((o) => o.entity === 'project_prefs' && o.entityId === p).last()
    expect(op?.field).toBe('card_covers')
    // Another picture, then none, then the chosen one removed falls back to the first.
    await mutate('task', a, { cover: 'att-1' })
    await waitFor(() => coverOf(r.container, a)?.getAttribute('src') === '/api/v1/attachments/att-1/content', 'the chosen cover')
    await mutate('task', a, { cover: 'none' })
    await waitFor(() => coverOf(r.container, a) === null, 'no cover')
    await mutate('task', a, { cover: 'att-1' })
    await waitFor(() => coverOf(r.container, a) !== null, 'the cover again')
    await mutate('attachment', 'att-1', { deleted_at: 10 })
    await waitFor(() => coverOf(r.container, a)?.getAttribute('src') === '/api/v1/attachments/att-0/content', 'the first remaining image')
    await r.unmount()
  })
})

describe('choosing the cover in the attachments list', () => {
  it('offers the choice only while covers are on, and writes task.cover', async () => {
    const { p, a } = await board()
    await file('att-0', a, { created: 5 })
    await file('att-1', a, { created: 6 })
    const r = await render(<AttachmentsRow taskId={a} userId="ana" role="owner" />)
    await waitFor(() => r.container.querySelectorAll('[data-attachment]').length === 2, 'the list')
    expect(r.container.querySelector('[data-attachment-cover]')).toBeNull()
    await mutate('project_prefs', p, { card_covers: true })
    await waitFor(() => r.container.querySelectorAll('[data-attachment-cover]').length === 2, 'the cover buttons')
    const first = r.container.querySelector<HTMLButtonElement>('[data-attachment="att-0"] [data-attachment-cover]')!
    const second = r.container.querySelector<HTMLButtonElement>('[data-attachment="att-1"] [data-attachment-cover]')!
    expect(first.getAttribute('aria-pressed')).toBe('true')
    expect(first.getAttribute('aria-label')).toBe('Stop using att-0.png as cover')
    expect(second.getAttribute('aria-label')).toBe('Use att-1.png as cover')
    await click(second)
    await waitFor(async () => (await db.tasks.get(a))?.cover === 'att-1', 'the chosen cover')
    await waitFor(() => r.container.querySelector('[data-attachment="att-1"] [data-attachment-cover]')?.getAttribute('aria-pressed') === 'true', 'pressed')
    await click(r.container.querySelector<HTMLButtonElement>('[data-attachment="att-1"] [data-attachment-cover]')!)
    await waitFor(async () => (await db.tasks.get(a))?.cover === 'none', 'no cover')
    await r.unmount()
  })

  it('a viewer gets no cover choice', async () => {
    const { p, a } = await board()
    await file('att-0', a)
    await mutate('project_prefs', p, { card_covers: true })
    const r = await render(<AttachmentsRow taskId={a} userId="ana" role="viewer" />)
    await waitFor(() => r.container.querySelectorAll('[data-attachment]').length === 1, 'the list')
    expect(r.container.querySelector('[data-attachment-cover]')).toBeNull()
    await r.unmount()
  })
})
