// @vitest-environment happy-dom
// The notes home and collections (OpenSpec change notes-atlas): "Notes home", "Previews leave
// out formulas and diagrams" and the Projects group's way into the list.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { dailyNoteId } from '../../lib/dailyNotes'
import { logicalToday, setDateTime } from '../../lib/dates'
import { db, useDatabase } from '../../lib/db'
import { createNote } from '../../lib/noteOps'
import { noteText } from '../../lib/noteList'
import { createProject, createTask, mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { flush, minWidthPx, render, type, waitFor } from '../../ui/test-utils'
import { navigate } from '../router'
import { openCollection } from './noteCollections'
import { noteHolds } from './NotesHome'
import { loadNoteFormChunks } from './noteEditorChunks'
import { NotesPage } from './NotesPage'

const original = window.matchMedia
let run = 0

// The Notes page starts loading the editor's chunks when it opens and does not wait for them:
// load them first, so no import is still in flight when the test environment is torn down.
beforeAll(async () => { await loadNoteFormChunks() })

beforeEach(async () => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`notes-home-${run++}`)
  resetDeviceId()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' })
  await setCurrentUserId('u1')
  localStorage.clear()
  navigate({ view: 'notes' })
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

const titlesOf = (c: ParentNode) => [...c.querySelectorAll('[data-note-open]')].map((b) => b.querySelector('.title-phone, [data-note-title]')?.textContent ?? b.textContent)

describe('noteHolds', () => {
  it('counts the checklist and names the drawn blocks', () => {
    const md = '- [x] Passport\n- [ ] Camera\n* [X] Charger\n\n```math\nx^2\n```\n\n> [!TIP]\n> Pack light\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```mermaid\ngraph TD\n```'
    expect(noteHolds(md)).toEqual({ checked: 2, boxes: 3, kinds: ['formula', 'diagram', 'table', 'callout'] })
  })
  it('holds nothing in plain words', () => {
    expect(noteHolds('Books for the winter.')).toEqual({ checked: 0, boxes: 0, kinds: [] })
  })
})

describe('the notes home', () => {
  it('"Add to today" writes a line at the end of today\'s daily note, creating it', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { daily_notes: true, daily_notes_template: 'none' })
    await createNote({ title: 'Wi-Fi' })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!container.querySelector('[data-notes-today-add]'), 'the Today card')
    const field = container.querySelector<HTMLInputElement>('[data-notes-today-add]')!
    await type(field, 'Call the fitters')
    await act(async () => { field.form!.requestSubmit() })
    const id = dailyNoteId('u1', logicalToday())
    await waitFor(async () => noteText((await db.notes.get(id)) ?? {}).endsWith('Call the fitters'), 'the line in today\'s note')
    expect(field.value).toBe('')
  })

  it('Today is not shown while daily notes are off', async () => {
    await createNote({ title: 'Wi-Fi' })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!container.querySelector('[data-notes-home]'), 'the home')
    expect(container.querySelector('[data-notes-today]')).toBeNull()
  })

  it('"From your notes" lists the open tasks made from notes, with the note\'s title', async () => {
    const note = await createNote({ title: 'Kitchen planning call' })
    await createTask({ title: 'Order the worktop' }).then((id) => mutate('task', id, { origin: { kind: 'note', id: note } }))
    await createTask({ title: 'Not from a note' })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!container.querySelector('[data-notes-home-tasks]'), 'the tasks')
    const text = container.querySelector('[data-notes-home-tasks]')!.textContent!
    expect(text).toContain('Order the worktop')
    expect(text).toContain('Kitchen planning call')
    expect(text).not.toContain('Not from a note')
  })

  it('a project from the sidebar opens the list with its chip, without the home', async () => {
    const home = await createProject({ name: 'Home' })
    await createNote({ title: 'Budget 2027', project_id: home })
    await createNote({ title: 'Reading list' })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => container.querySelectorAll('[data-note-open]').length === 2, 'two rows')
    await act(async () => openCollection(home, 'Home'))
    await waitFor(() => container.querySelectorAll('[data-note-open]').length === 1, 'one row')
    expect(titlesOf(container).join()).toContain('Budget 2027')
    expect(container.querySelector('[data-notes-home]')).toBeNull()
  })
})
