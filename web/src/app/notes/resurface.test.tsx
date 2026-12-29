// @vitest-environment happy-dom
// Resurface (notes-resurface): the page walks today's few with Keep, Make task and
// Shelve, each one Undo; the end says "Done for today"; Off says so.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { undoBatch } from '../../lib/undo'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { click, flush, key, minWidthPx, render, type, waitFor } from '../../ui/test-utils'
import { noteViewOf } from '../NotesEditor'
import { ResurfaceView } from './ResurfaceView'

const original = window.matchMedia
let run = 0
const DAY = 86_400_000

beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 1280, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`resurface-${run++}`)
  resetDeviceId()
  setCurrentUserId('u-me')
  localStorage.clear()
  history.replaceState(null, '', '/notes/resurface')
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

/** A note last changed `days` ago (its clock and creation set in the past). */
async function old(id: string, title: string, days: number, projectId: string | null = null) {
  const ts = Date.now() - days * DAY
  await db.notes.put({ id, title, description: `${title} body`, project_id: projectId, labels: [], position: 0, created_at: ts, deleted_at: null,
    _clock: { title: { ts, device: 'd' }, description: { ts, device: 'd' } } } as never)
}
const shown = () => document.querySelector('[data-resurface-card]')?.getAttribute('data-resurface-card') ?? null
const editing = () => !!document.querySelector('[data-resurface-editing]')

/** A real outside tap/click, or a scroll that started on the same element. */
async function tap(target: Element, pointerType = 'mouse', scroll = false) {
  const event = (name: string, y: number) => new PointerEvent(name, { bubbles: true, pointerType, pointerId: 1, isPrimary: true, button: 0, clientY: y })
  await act(async () => {
    target.dispatchEvent(event('pointerdown', 100))
    if (scroll) target.dispatchEvent(event('pointermove', 160))
    target.dispatchEvent(event('pointerup', scroll ? 160 : 100))
    if (!scroll) target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
  })
}

describe('Resurface', () => {
  it('walks the notes: Keep with the key, Shelve with the button, then Done for today', async () => {
    await old('a', 'Kitchen ideas', 1)
    await old('b', 'Trip to Lyon', 40)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    expect(document.body.textContent).toContain('1 of 2')
    await key(document.activeElement ?? document.body, 'ArrowRight')
    await waitFor(() => shown() === 'b')
    const kept = await db.resurface.get('a')
    expect(kept?.step).toBe(0)
    expect(kept?.seen_day).not.toBe('')
    expect((await db.assistantUndo.toArray()).at(-1)?.label).toBe('Back in 3 days')
    await click(document.querySelector('[data-decision="shelve"]')!)
    await waitFor(() => !!document.querySelector('[data-empty-state="resurface"]'))
    expect((await db.notes.get('b'))?.shelved_at).toBeTruthy()
    expect(document.body.textContent).toContain('Done for today')
    await r.unmount()
  })

  it('makes a task that links back and keeps the note; Undo takes both back', async () => {
    await old('a', 'Call the fitters', 3)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    await click(document.querySelector('[data-decision="task"]')!)
    await waitFor(() => !!document.querySelector('[data-empty-state="resurface"]'))
    const task = (await db.tasks.toArray()).find((x) => x.title === 'Call the fitters')
    expect(task?.origin).toMatchObject({ kind: 'note', id: 'a' })
    expect((await db.notes.get('a'))?.deleted_at).toBeNull()
    const entry = (await db.assistantUndo.toArray()).at(-1)!
    await undoBatch(entry.id)
    await flush()
    expect((await db.tasks.get(task!.id))?.deleted_at).toBeTruthy()
    expect((await db.resurface.get('a'))?.seen_day).toBe('')
    await r.unmount()
  })

  it('edits the title and rich text in place, then keeps the same note before advancing', async () => {
    await old('a', 'Kitchen ideas', 1)
    await old('b', 'Trip to Lyon', 40)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    await click(document.querySelector('[data-resurface-open]')!)
    await waitFor(() => !!document.querySelector('[data-resurface-editing] .notes-editor'))
    const title = document.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!
    expect(document.activeElement).toBe(title)
    expect(location.pathname).toBe('/notes/resurface')
    await type(title, 'Kitchen plans')
    const editor = document.querySelector<HTMLElement>('[data-resurface-editing] .notes-editor')!
    const view = noteViewOf(editor)!
    await waitFor(() => view.state.doc.textContent.includes('Kitchen ideas body'))
    await act(async () => { view.dispatch(view.state.tr.insertText(' revised', view.state.doc.content.size - 1)) })
    await waitFor(async () => (await db.notes.get('a'))?.description?.includes('revised') === true)
    expect(shown()).toBe('a')
    expect((await db.notes.get('a'))?.title).toBe('Kitchen plans')
    expect(await db.resurface.get('a')).toBeUndefined()
    const pending = (await db.outbox.toArray()).filter((o) => o.entity === 'note' && o.entityId === 'a')
    expect(pending.some((o) => o.field === 'title' && o.value === 'Kitchen plans')).toBe(true)
    expect(pending.some((o) => o.field === 'notes_doc')).toBe(true)
    expect(document.querySelector<HTMLButtonElement>('[data-decision="keep"]')!.disabled).toBe(true)
    expect(document.querySelector('[data-resurface-close]')).toBeNull()
    await tap(document.body)
    await waitFor(() => document.querySelector('[data-resurface-text]')?.textContent?.includes('revised') === true)
    expect(shown()).toBe('a')
    expect(document.activeElement).toBe(document.querySelector('[data-resurface-card]'))
    expect(document.body.textContent).toContain('1 of 2')
    await key(document.activeElement!, 'ArrowRight')
    await waitFor(() => shown() === 'b')
    expect((await db.resurface.get('a'))?.step).toBe(0)
    expect(location.pathname).toBe('/notes/resurface')
    await r.unmount()
  })

  it('mounts the editor with the legacy note already folded, rather than showing an empty body', async () => {
    await old('a', 'Kitchen ideas', 1)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    expect((await db.notes.get('a'))?.notes_doc).toBeUndefined()
    await click(document.querySelector('[data-resurface-text]')!)
    await waitFor(() => !!document.querySelector('.notes-editor'))
    expect(document.querySelector('.notes-editor')?.textContent).toContain('Kitchen ideas body')
    expect((await db.notes.get('a'))?.notes_doc).toBeTruthy()
    await r.unmount()
  })

  it('opens with Enter, closes with Escape, and offers the full note explicitly', async () => {
    await old('a', 'Kitchen ideas', 1)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    await key(document.activeElement!, 'Enter')
    await waitFor(() => !!document.querySelector('.notes-editor'))
    expect(location.pathname).toBe('/notes/resurface')
    await key(document.querySelector('.notes-editor')!, 'Escape')
    await waitFor(() => !document.querySelector('[data-resurface-editing]'))
    expect(shown()).toBe('a')
    const full = document.querySelector<HTMLButtonElement>('[data-resurface-title-row] [data-resurface-full-note]')!
    expect(full.getAttribute('aria-label')).toBe('Open note')
    expect(full.textContent).toBe('')
    await click(document.querySelector('[data-resurface-text]')!)
    expect(document.querySelector('[data-resurface-title-row] [data-resurface-full-note]')).toBe(full)
    await waitFor(() => !!document.querySelector('[data-resurface-tools] [data-notes-formatting]'))
    expect(document.querySelector('[data-resurface-body-scroll] [data-notes-formatting]')).toBeNull()
    await click(full)
    expect(location.pathname).toBe('/notes/a')
    await r.unmount()
  })

  it.each(['mouse', 'touch'])('a %s tap outside saves immediately; scrolling and editor controls leave it open', async (pointerType) => {
    await old('a', 'Kitchen ideas', 1)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'a')
    await click(document.querySelector('[data-resurface-open]')!)
    await waitFor(() => !!document.querySelector('.notes-editor'))
    const title = document.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!
    await type(title, 'Updated title')
    await tap(document.body, pointerType, true)
    expect(editing()).toBe(true)
    await tap(title, pointerType)
    expect(editing()).toBe(true)
    const overlay = document.createElement('div')
    overlay.setAttribute('data-overlay-root', '')
    document.body.append(overlay)
    await tap(overlay, pointerType)
    expect(editing()).toBe(true)
    overlay.remove()
    await tap(document.body, pointerType)
    await waitFor(() => !editing())
    await waitFor(async () => (await db.notes.get('a'))?.title === 'Updated title')
    await click(document.querySelector('[data-resurface-text]')!)
    await waitFor(() => !!document.querySelector('.notes-editor'))
    const view = noteViewOf(document.querySelector('.notes-editor')!)!
    await waitFor(() => view.state.doc.textContent.includes('Kitchen ideas body'))
    await act(async () => { view.dispatch(view.state.tr.insertText(' changed', view.state.doc.content.size - 1)) })
    await tap(document.body, pointerType)
    await waitFor(() => !editing())
    await waitFor(async () => (await db.notes.get('a'))?.description?.includes('changed') === true)
    expect(shown()).toBe('a')
    expect(await db.resurface.get('a')).toBeUndefined()
    await r.unmount()
  })

  it('does not offer inline editing to a shared project viewer', async () => {
    const project = await createProject({ name: 'Shared' })
    await db.memberships.put({ projectId: project, role: 'viewer', ownerId: 'other', members: [] })
    await old('viewer-note', 'Shared ideas', 1, project)
    const r = await render(<ResurfaceView />)
    await waitFor(() => shown() === 'viewer-note')
    await click(document.querySelector('[data-resurface-open]')!)
    expect(document.querySelector('[data-resurface-editing]')).toBeNull()
    expect(location.pathname).toBe('/notes/viewer-note')
    await r.unmount()
  })

  it('says it is off when notes per day is Off', async () => {
    await old('a', 'Kitchen ideas', 1)
    await mutate('user_prefs', USER_PREFS_ID, { notes_per_day: 0 })
    const r = await render(<ResurfaceView />)
    await waitFor(() => document.body.textContent!.includes('Resurface is off.'))
    expect(shown()).toBeNull()
    await r.unmount()
  })
})
