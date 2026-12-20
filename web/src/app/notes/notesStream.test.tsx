// @vitest-environment happy-dom
// The Stream (notes-stream): the composer saves a note with its project and labels and
// keeps the field; entries are grouped by day; a phone opens in the Stream.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createNote } from '../../lib/noteOps'
import { createProject, mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { flush, key, minWidthPx, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate, NOTES_VIEW_KEY } from '../router'
import { NotesPage, showNotesAs } from './NotesPage'
import { streamGroups, STREAM_DRAFT_KEY } from './NotesStream'

const original = window.matchMedia
let width = 1280
let run = 0

beforeEach(() => {
  width = 1280
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`notes-stream-${run++}`)
  resetDeviceId()
  setCurrentUserId('u-me')
  localStorage.clear()
  resetPanel()
  history.replaceState(null, '', '/notes')
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

const field = (root: ParentNode) => root.querySelector<HTMLTextAreaElement>('[data-stream-field]')
const entries = (root: ParentNode) => [...root.querySelectorAll('[data-stream-entry]')]

describe('the Stream', () => {
  it('a phone opens Notes in the Stream; a computer keeps the List', async () => {
    width = 390
    navigate({ view: 'notes' })
    const phone = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!field(phone.container), 'the composer')
    expect(localStorage.getItem(NOTES_VIEW_KEY)).toBe('stream')
    await phone.unmount()
    localStorage.clear()
    width = 1280
    navigate({ view: 'notes' })
    const computer = await render(<NotesPage />)
    await flush()
    expect(field(computer.container)).toBeNull()
  })

  it('a phone shown as List stays on the List (#3235)', async () => {
    width = 390
    navigate({ view: 'notes' })
    const phone = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!field(phone.container), 'the composer')
    await act(async () => { showNotesAs('list') })
    // The page re-renders from the stored choice; on a loaded runner that can take more than one flush.
    await waitFor(() => !field(phone.container), 'the composer gone')
    expect(phone.container.querySelector('[data-page="notes"]')?.getAttribute('data-notes-mode')).toBe('list')
    expect(localStorage.getItem(NOTES_VIEW_KEY)).toBe('list')
  })

  it('Cmd/Ctrl+Enter saves with the project and label, keeps the field, and the entry shows under Today', async () => {
    const home = await createProject({ name: 'Home' })
    await mutate('label', 'l-idea', { name: 'idea', color: 'blue', position: 1 })
    navigate({ view: 'notes', stream: true })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!field(container), 'the composer')
    await type(field(container)!, 'Paint the hall #home @idea')
    await waitFor(() => container.querySelectorAll('[data-stream-chip]').length === 2, 'two chips')
    await key(field(container)!, 'Enter', { ctrlKey: true })
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    const note = (await db.notes.toArray())[0]
    expect(note.description).toBe('Paint the hall')
    expect(note.project_id).toBe(home)
    expect(note.labels).toEqual(['l-idea'])
    expect(note.title).toBe('')
    await waitFor(() => field(container)!.value === '', 'the field emptied')
    expect(localStorage.getItem(STREAM_DRAFT_KEY)).toBeNull()
    await waitFor(() => entries(container).length === 1, 'the entry')
    expect(container.querySelector('[data-stream-day]')!.textContent).toContain('Today')
    expect(entries(container)[0].querySelector('[data-note-open]')!.getAttribute('aria-label')).toBe('Paint the hall')
  })

  it('Esc keeps the draft on the device', async () => {
    navigate({ view: 'notes', stream: true })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!field(container), 'the composer')
    await type(field(container)!, 'half a thought')
    await key(field(container)!, 'Escape')
    expect(localStorage.getItem(STREAM_DRAFT_KEY)).toBe('half a thought')
  })

  it('groups by the day a note was written, newest first', async () => {
    await createNote({ description: 'one' })
    const day = 86_400_000
    const now = Date.now()
    const e = (id: string, created: number) => ({ key: `note:${id}`, source: 'note' as const, id, title: '', text: id, projectId: null, labels: [], updated: created, created })
    const groups = streamGroups([e('a', now - 2 * day), e('b', now), e('c', now - 2 * day + 1000)])
    expect(groups.map((g) => g.entries.map((x) => x.id))).toEqual([['b'], ['c', 'a']])
  })

  it('mounts the first entries at once and the rest a batch a frame, up to 50', async () => {
    for (let i = 0; i < 60; i++) await createNote({ description: `note ${i}` })
    navigate({ view: 'notes', stream: true })
    // The number of entries each time it changes, as the DOM changes.
    const counts: number[] = []
    const watch = new MutationObserver(() => {
      const n = document.querySelectorAll('[data-stream-entry]').length
      if (n !== counts.at(-1)) counts.push(n)
    })
    watch.observe(document.body, { childList: true, subtree: true })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => entries(container).length === 50, 'all 50 entries')
    watch.disconnect()
    expect(counts.filter((n) => n > 0)[0]).toBe(4)
    expect(container.querySelector('[data-notes-count]')?.textContent).toBe('50 of 60')
  })
})
