// @vitest-environment happy-dom
// Resurface (notes-resurface): the page walks today's few with Keep, Make task and
// Shelve, each one Undo; the end says "Done for today"; Off says so.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { undoBatch } from '../../lib/undo'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { click, flush, key, minWidthPx, render, waitFor } from '../../ui/test-utils'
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
async function old(id: string, title: string, days: number) {
  const ts = Date.now() - days * DAY
  await db.notes.put({ id, title, description: `${title} body`, project_id: null, labels: [], position: 0, created_at: ts, deleted_at: null,
    _clock: { title: { ts, device: 'd' }, description: { ts, device: 'd' } } } as never)
}
const shown = () => document.querySelector('[data-resurface-card]')?.getAttribute('data-resurface-card') ?? null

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

  it('says it is off when notes per day is Off', async () => {
    await old('a', 'Kitchen ideas', 1)
    await mutate('user_prefs', USER_PREFS_ID, { notes_per_day: 0 })
    const r = await render(<ResurfaceView />)
    await waitFor(() => document.body.textContent!.includes('Resurface is off.'))
    expect(shown()).toBeNull()
    await r.unmount()
  })
})
