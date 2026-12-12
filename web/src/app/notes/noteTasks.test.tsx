// @vitest-environment happy-dom
// Make task (note-tasks): `t` on a Stream entry makes a task and keeps the note; the
// entry counts the open tasks; the open note lists them; the task's chip opens the note.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createNote } from '../../lib/noteOps'
import { mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { flush, key, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { OriginChip } from '../OriginChip'
import { resetPanel } from '../panel'
import { navigate, useRoute } from '../router'
import { NotesPage } from './NotesPage'
import { NoteTasks } from './NoteTasks'

const original = window.matchMedia
let run = 0

beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`note-tasks-${run++}`)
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

describe('Make task', () => {
  it('t on a Stream entry makes a task from the note, keeps the note, and the entry counts it', async () => {
    const id = await createNote({ title: 'Kitchen plan' })
    navigate({ view: 'notes', stream: true })
    const { container } = await render(<NotesPage />)
    await flush()
    await waitFor(() => !!container.querySelector('[data-stream-entry] [data-note-open]'), 'the entry')
    const open = container.querySelector<HTMLButtonElement>('[data-stream-entry] [data-note-open]')!
    open.focus()
    await key(open, 't')
    await waitFor(async () => (await db.tasks.count()) === 1, 'the task')
    const task = (await db.tasks.toArray())[0]
    expect(task.title).toBe('Kitchen plan')
    expect(task.origin).toEqual({ kind: 'note', id, title: 'Kitchen plan' })
    expect((await db.notes.get(id))!.deleted_at).toBeNull()
    await waitFor(() => container.querySelector('[data-stream-tasks]')?.textContent === '1 task', 'the count')
    // A done task is not counted.
    await mutate('task', task.id, { completed_at: Date.now() })
    await waitFor(() => !container.querySelector('[data-stream-tasks]'), 'no count')
  })

  it('the open note lists its tasks, open first, and nothing when there are none', async () => {
    const id = await createNote({ title: 'Kitchen plan' })
    const { container } = await render(<NoteTasks noteId={id} readOnly={false} />)
    await flush()
    expect(container.querySelector('[data-note-tasks]')).toBeNull()
    await mutate('task', 't-done', { title: 'Buy tiles', origin: { kind: 'note', id }, completed_at: 1, deleted_at: null, labels: [], position: 1, created_at: 1 })
    await mutate('task', 't-open', { title: 'Measure the wall', origin: { kind: 'note', id }, completed_at: null, deleted_at: null, labels: [], position: 2, created_at: 2 })
    await waitFor(() => container.querySelectorAll('[data-note-task]').length === 2, 'two rows')
    expect([...container.querySelectorAll('[data-note-task]')].map((r) => r.getAttribute('data-note-task'))).toEqual(['t-open', 't-done'])
  })

  it('a note origin\'s chip opens the note in the app', async () => {
    const id = await createNote({ title: 'Kitchen plan' })
    let at = ''
    function Where() { const r = useRoute(); at = r.view === 'notes' ? r.id ?? '' : ''; return null }
    navigate({ view: 'today' })
    const { container } = await render(<><OriginChip origin={{ kind: 'note', id, title: 'Kitchen plan' }} /><Where /></>)
    const chip = container.querySelector<HTMLButtonElement>('[data-origin="note"]')!
    expect(chip.textContent).toBe('Kitchen plan')
    chip.click()
    await waitFor(() => at === id, 'the note opened')
  })
})
