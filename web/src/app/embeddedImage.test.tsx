// @vitest-environment happy-dom
// Images and task links in Markdown (OpenSpec change editor-everywhere, task 2.4):
// an image shows only an attachment of the same task, from the app's own route
// or this device's bytes; a task link shows the task's live title.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../lib/db'
import { applyOps, createTask, mutate, resetDeviceId } from '../lib/ops'
import type { Op } from '../lib/types'
import { render, waitFor } from '../ui/test-utils'
import { Markdown } from './Markdown'

let n = 0
let task = ''
let other = ''
beforeEach(async () => {
  useDatabase(`embedded-image-${Date.now()}-${n++}`)
  resetDeviceId()
  await setMeta('userId', 'me')
  task = await createTask({ title: 'Paint the wall' })
  other = await createTask({ title: 'Other' })
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.restoreAllMocks()
})


async function file(id: string, taskId: string, opts: { uploaded?: boolean; mime?: string } = {}) {
  let ts = 100
  const op = (field: string, value: unknown, device = 'other'): Op => ({ id: `${id}-${field}`, entity: 'attachment', entityId: id, field, value, ts: ts++, device })
  const ops = [op('task_id', taskId), op('author_id', 'ana'), op('name', 'wall.png'), op('mime', opts.mime ?? 'image/png'), op('size', 2048), op('sha256', 'ab'), op('created_at', 5)]
  if (opts.uploaded !== false) ops.push(op('uploaded_at', 9, 'server'))
  await applyOps(ops)
}

async function mount(source: string, taskId: string | null = task) {
  const r = await render(<Markdown source={source} taskId={taskId} />)
  mounted.push(r)
  return r
}

describe('embedded images', () => {
  it('an uploaded attachment of the task loads from the app route only', async () => {
    await file('att-1', task)
    const v = await mount('![The wall](attachment:att-1)')
    await waitFor(() => !!v.container.querySelector('img'))
    const img = v.container.querySelector('img')!
    expect(img.getAttribute('src')).toBe('/api/v1/attachments/att-1/content')
    expect(img.getAttribute('alt')).toBe('The wall')
  })

  it('keeps its shape: as wide as the text allows, its own height, never a fixed box (GitHub issue 2085)', async () => {
    await file('att-shape', task)
    const v = await mount('![Phone screenshot](attachment:att-shape)')
    await waitFor(() => !!v.container.querySelector('img'))
    const classes = [...v.container.querySelector('img')!.classList]
    expect(classes).toEqual(expect.arrayContaining(['max-w-full', 'h-auto']))
    expect(classes.filter((c) => /^(max-h|h|w|aspect|object)-(?!auto$|full$)/.test(c))).toEqual([])
  })

  it("Reference to another task's file: a placeholder, nothing loaded", async () => {
    await file('att-2', other)
    const v = await mount('![x](attachment:att-2)')
    await waitFor(() => v.container.querySelector('[data-state]')?.getAttribute('data-state') === 'removed')
    expect(v.container.querySelector('img')).toBeNull()
    expect(v.container.textContent).toContain('Removed image')
  })

  it('Embedded attachment while uploading: the file name and Uploading, then the image', async () => {
    await file('att-3', task, { uploaded: false })
    await db.attachmentBlobs.put({ id: 'att-3', blob: new Blob(['png'], { type: 'image/png' }) } as never)
    // fake-indexeddb hands back a plain object for a stored Blob.
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:local-shot')
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
    const v = await mount('![shot](attachment:att-3)')
    // This device holds the bytes: they show at once from a local object URL.
    await waitFor(() => !!v.container.querySelector('img'))
    expect(v.container.querySelector('img')!.getAttribute('src')).toMatch(/^blob:/)
    await db.attachmentBlobs.delete('att-3')
    await waitFor(() => v.container.querySelector('[data-state]')?.getAttribute('data-state') === 'uploading')
    expect(v.container.textContent).toContain('wall.png: uploading')
    await applyOps([{ id: 'up', entity: 'attachment', entityId: 'att-3', field: 'uploaded_at', value: 20, ts: 500, device: 'server' }])
    await waitFor(() => !!v.container.querySelector('img'))
  })

  it('Attachment removed: every embed reads Removed image', async () => {
    await file('att-4', task)
    const v = await mount('![x](attachment:att-4)')
    await waitFor(() => !!v.container.querySelector('img'))
    await mutate('attachment', 'att-4', { deleted_at: 1000 })
    await waitFor(() => v.container.textContent?.includes('Removed image') ?? false)
  })
})

describe('task links', () => {
  it('Subtask retitled: the link shows the current title without a write to the note', async () => {
    const v = await mount(`See [Book hotel](?task=${other})`)
    await waitFor(() => v.container.textContent?.includes('Other') ?? false)
    await mutate('task', other, { title: 'Book the hotel by Friday' })
    await waitFor(() => v.container.textContent?.includes('Book the hotel by Friday') ?? false)
    await mutate('task', other, { completed_at: 5 })
    await waitFor(() => !!v.container.querySelector('.note-ref[data-ref-state="done"]'))
  })

  it('an unknown task shows the stored text, muted and not a link (note-links D4)', async () => {
    // A known task beside it: once its live title shows, the unknown one has been looked up too.
    const v = await mount(`[Book hotel](?task=nope) [x](?task=${other})`)
    await waitFor(() => v.container.querySelectorAll('.note-ref')[1]?.textContent === 'Other', 'the lookups')
    await waitFor(() => v.container.querySelector('.note-ref')?.getAttribute('data-ref-state') === 'muted', 'the muted link')
    expect(v.container.querySelector('.note-ref')!.textContent).toBe('Book hotel')
    expect(v.container.querySelector('.note-ref')!.tagName).toBe('SPAN')
  })

  it('links to notes and projects read as their current names (note-links D2)', async () => {
    await applyOps([
      { id: 'n-title', entity: 'note', entityId: 'n1', field: 'title', value: 'Trip', ts: 50, device: 'other' },
      { id: 'n-created', entity: 'note', entityId: 'n1', field: 'created_at', value: 50, ts: 50, device: 'other' },
      { id: 'p-name', entity: 'project', entityId: 'p1', field: 'name', value: 'Renovation', ts: 50, device: 'other' },
    ])
    const v = await mount('[old](?note=n1) and [older](?project=p1)')
    await waitFor(() => v.container.textContent === 'Trip and Renovation', 'the current names')
    expect([...v.container.querySelectorAll('a.note-ref')].map((a) => a.getAttribute('href'))).toEqual(['?note=n1', '?project=p1'])
  })
})
