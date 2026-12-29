// @vitest-environment happy-dom
// Shelve (notes-shelve): `e` on a focused note shelves it out of the List; words find
// it with "Shelved"; the shelved chip lists the shelf; Undo and Unshelve bring it back.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { shelveNotes } from '../../lib/noteBulk'
import { createNote } from '../../lib/noteOps'
import { onShelf, tokenOf } from '../../lib/noteQuery'
import type { NoteEntry } from '../../lib/noteList'
import { resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { undoBatch } from '../../lib/undo'
import { flush, key, minWidthPx, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { navigate } from '../router'
import { NotesPage } from './NotesPage'

const original = window.matchMedia
let run = 0

beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`notes-shelve-${run++}`)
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

const rows = (root: ParentNode) => [...root.querySelectorAll<HTMLButtonElement>('[data-notes-list] [data-note-open]')]

describe('the shelf rule', () => {
  const e = (id: string, shelved = false) => ({ key: `note:${id}`, source: 'note', id, title: id, text: '', projectId: null, labels: [], updated: 1, ...(shelved ? { shelved: true } : {}) }) as NoteEntry
  const list = [e('a'), e('b', true)]
  it('leaves shelved notes out without words or the chip', () => {
    expect(onShelf(list, [], '').map((x) => x.id)).toEqual(['a'])
    expect(onShelf(list, [], 'lyon').map((x) => x.id)).toEqual(['a', 'b'])
    expect(onShelf(list, [{ key: 'shelved' }], '').map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('reads the word shelved as a chip', () => {
    expect(tokenOf('shelved', { projects: [], labels: [], notes: [] })).toEqual({ key: 'shelved' })
  })
})

describe('Shelve', () => {
  it('e shelves the focused note off the wall; a search finds it marked Shelved', async () => {
    const id = await createNote({ title: 'Trip to Lyon' })
    await createNote({ title: 'Groceries' })
    navigate({ view: 'notes' })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => rows(container).length === 2, 'two rows')
    const row = rows(container).find((b) => b.closest('li')!.textContent?.includes('Trip to Lyon'))!
    row.focus()
    await key(row, 'e')
    await waitFor(async () => !!(await db.notes.get(id))?.shelved_at, 'shelved')
    await waitFor(() => rows(container).length === 1, 'one row left')
    await type(container.querySelector<HTMLInputElement>('input[type="search"], [data-note-search] input, input')!, 'Lyon')
    await waitFor(() => container.querySelector('[data-note-state]')?.textContent === 'Shelved', 'the Shelved word')
  })

  it('shelves several in one batch, and Undo brings them all back', async () => {
    const a = await createNote({ title: 'A' })
    const b = await createNote({ title: 'B' })
    const r = await shelveNotes([a, b], true)
    expect((await db.notes.get(a))!.shelved_at).toBeTruthy()
    expect((await db.notes.get(b))!.shelved_at).toBeTruthy()
    await undoBatch(r.undoId!)
    expect((await db.notes.get(a))!.shelved_at ?? null).toBeNull()
    expect((await db.notes.get(b))!.shelved_at ?? null).toBeNull()
    await shelveNotes([a], true)
    await shelveNotes([a], false)
    expect((await db.notes.get(a))!.shelved_at ?? null).toBeNull()
  })
})
