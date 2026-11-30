// @vitest-environment happy-dom
// Copying a published page's link (OpenSpec task-pages and note-public-links): an
// encrypted page's link carries its key after #. "Link copied" shows only once that exact
// link is on the clipboard; a refused copy says nothing and the link stays to select.
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from '../lib/clipboard'
import type { Note, Task } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import NotePageDialog from './notes/NotePageDialog'
import { TaskPageDialog } from './task-detail/TaskPageDialog'

const LINK = 'https://todo.example.com/t/abcdefghijklmnopqrstuv#AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8'

vi.mock('../lib/clipboard', () => ({ copyText: vi.fn(async () => undefined) }))
vi.mock('../lib/notePages', () => ({
  notePageEncrypted: async () => true,
  publishNotePage: async () => ({ id: 'p1', noteId: 'n1', label: '', encrypted: true, publishedAt: 1, expiresAt: null, link: LINK }),
  revokeNotePage: async () => undefined,
}))
vi.mock('../lib/taskPages', () => ({
  labelFromTitle: () => '',
  taskPageEncrypted: async () => true,
  publishTaskPage: async () => ({ id: 'p1', taskId: 't1', label: '', encrypted: true, publishedAt: 1, expiresAt: null, link: LINK }),
}))
vi.mock('../lib/api', async (orig) => {
  const real = await orig<typeof import('../lib/api')>()
  return { ...real, api: { ...real.api, me: async () => ({ user: { id: 'u1', name: 'Marco' } }), taskPageStatus: async () => null } }
})
const clipboard = vi.mocked(copyText)

const note = { id: 'n1', title: 'Secret note', description: '' } as unknown as Note
const task = { id: 't1', title: 'Secret task', project_id: null, parent_id: null } as unknown as Task

beforeEach(() => {
  clipboard.mockReset()
  clipboard.mockResolvedValue(undefined)
})
afterEach(() => { document.body.innerHTML = '' })

const status = () => document.querySelector('[data-page-copy]')?.parentElement?.querySelector('span[role="status"]')?.textContent ?? null

async function published(ui: ReactElement) {
  await render(ui)
  await waitFor(() => !!document.querySelector('[data-page-publish]:not([disabled])'), 'the publish dialog, ready')
  await click(document.querySelector('[data-page-publish]')!)
  await waitFor(() => !!document.querySelector('[data-page-copy]'), 'the copy button')
  return document.querySelector<HTMLButtonElement>('[data-page-copy]')!
}

describe.each([
  ['note page', () => <NotePageDialog note={note} status={null} onClose={() => {}} />],
  ['task page', () => <TaskPageDialog task={task} status={null} onClose={() => {}} />],
])('copying the %s link', (_, dialog) => {
  it('says Link copied once the link with its key is on the clipboard', async () => {
    const copy = await published(dialog())
    expect(status()).toBeNull()
    await click(copy)
    await waitFor(() => status() === 'Link copied', 'Link copied')
    expect(clipboard).toHaveBeenCalledWith(LINK)
    expect(copy.textContent).toBe('Copy link')
    expect(copy.getAttribute('aria-busy')).toBeNull()
  })

  it('says nothing when the clipboard refuses; the link stays in the field', async () => {
    clipboard.mockRejectedValue(new Error('refused'))
    const copy = await published(dialog())
    await click(copy)
    await waitFor(() => clipboard.mock.calls.length === 1, 'the copy')
    expect(status()).toBeNull()
    expect(document.querySelector<HTMLInputElement>('[data-page-link]')!.value).toBe(LINK)
  })
})
