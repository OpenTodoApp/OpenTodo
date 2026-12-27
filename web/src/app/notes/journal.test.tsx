// @vitest-environment happy-dom
// The journal (OpenSpec change note-journal): "Days stacked", "Pick a day" and "Reading writes nothing".
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dailyNoteId } from '../../lib/dailyNotes'
import { setDateTime } from '../../lib/dates'
import { db, useDatabase } from '../../lib/db'
import { mutate, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { click, flush, minWidthPx, render, waitFor } from '../../ui/test-utils'
import { navigate, useRoute } from '../router'
import { NotesPage } from './NotesPage'

const original = window.matchMedia
let run = 0

beforeEach(async () => {
  // A phone: the journal is a page.
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= 390, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`journal-${run++}`)
  resetDeviceId()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' })
  await setCurrentUserId('u1')
  localStorage.clear()
  history.replaceState(null, '', '/notes')
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

function Routed() {
  const r = useRoute()
  return r.view === 'notes' ? <NotesPage id={r.id} day={r.day} journal={!!r.journal} /> : null
}

const day = (d: string, text: string) => mutate('note', dailyNoteId('u1', d), { title: d, day: d, description: text, position: 1, created_at: 1, deleted_at: null, template: false })

describe('the journal', () => {
  it('"Days stacked": the daily notes, newest first, each with its text; other notes stay out', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { daily_notes: true, daily_notes_template: 'none' })
    await day('2026-11-10', 'Ran 5 km')
    await day('2026-11-12', 'Slept badly')
    await mutate('note', 'n-other', { title: 'Recipes', description: 'Pasta', position: 2, created_at: 1, deleted_at: null, template: false })
    await act(async () => navigate({ view: 'notes', journal: true }))
    const { container } = await render(<Routed />)
    await waitFor(() => container.querySelectorAll('[data-journal-day]').length === 2, 'two days')
    const days = [...container.querySelectorAll('[data-journal-day]')].map((s) => s.getAttribute('data-journal-day'))
    expect(days).toEqual(['2026-11-12', '2026-11-10'])
    expect(container.textContent).toContain('Slept badly')
    expect(container.textContent).not.toContain('Pasta')
  })

  it('"Pick a day": a day\'s title opens its note, and reading wrote nothing', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { daily_notes: true, daily_notes_template: 'none' })
    await day('2026-11-12', 'Slept badly')
    // The note's editor upgrades a plain-text note to its document when it opens (ops foldNote): that write is the editor's, not the journal's.
    const written = async () => (await db.outbox.toArray()).filter((op) => op.field !== 'notes_doc').length
    const outbox = await written()
    await act(async () => navigate({ view: 'notes', journal: true }))
    const { container } = await render(<Routed />)
    await waitFor(() => !!container.querySelector('[data-journal-day="2026-11-12"] a'), 'the day')
    await click(container.querySelector('[data-journal-day="2026-11-12"] a')!)
    await waitFor(() => !!container.querySelector('[data-daily-note="2026-11-12"]'), 'the day\'s note')
    await flush()
    expect(await written()).toBe(outbox)
  })
})
