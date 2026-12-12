// @vitest-environment happy-dom
// New note from anywhere (capture-to-note D1, D2): the Stream's composer in a dialog
// saves the note with its project and closes; Esc closes and keeps the draft; on the
// Notes page in Stream mode New note focuses the page's composer instead.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, resetDeviceId } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import { FakeRecognition } from '../../lib/voice/fakeRecognition'
import { saveVoiceSettings } from '../../lib/voice/settings'
// Loaded up front, so the composer's dictation is ready once it renders.
import '../../lib/voice/engine'
import { click, flush, key, render, type, waitFor } from '../../ui/test-utils'
import NoteComposerDialog from './NoteComposerDialog'
import { noteComposerOpen, openNoteComposer } from './noteComposer'
import { STREAM_DRAFT_KEY } from './NotesStream'

let run = 0
beforeEach(() => {
  useDatabase(`note-composer-${run++}`)
  resetDeviceId()
  setCurrentUserId('u-me')
  localStorage.clear()
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const field = () => document.querySelector<HTMLTextAreaElement>('[data-testid="note-composer-dialog"] [data-stream-field]')

describe('New note from anywhere', () => {
  it('saves the note in the project the text names, then closes', async () => {
    const home = await createProject({ name: 'Home' })
    openNoteComposer()
    expect(noteComposerOpen()).toBe(true)
    await render(<NoteComposerDialog />)
    await flush()
    await waitFor(() => !!field(), 'the field')
    expect(document.activeElement).toBe(field())
    await type(field()!, 'Ask about the tiles #home')
    await waitFor(() => !!document.querySelector('[data-stream-chip="project"]'), 'the project chip')
    await key(field()!, 'Enter', { ctrlKey: true })
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    const note = (await db.notes.toArray())[0]
    expect(note.description).toBe('Ask about the tiles')
    expect(note.project_id).toBe(home)
    await waitFor(() => !noteComposerOpen(), 'closed')
  })

  it('Esc closes and keeps the draft', async () => {
    openNoteComposer()
    await render(<NoteComposerDialog />)
    await flush()
    await waitFor(() => !!field(), 'the field')
    await type(field()!, 'half a thought')
    await key(field()!, 'Escape')
    expect(noteComposerOpen()).toBe(false)
    expect(localStorage.getItem(STREAM_DRAFT_KEY)).toBe('half a thought')
  })

  it('focuses the Stream composer when one is on the page', () => {
    const page = document.createElement('textarea')
    page.setAttribute('data-stream-field', '')
    document.body.append(page)
    openNoteComposer()
    expect(noteComposerOpen()).toBe(false)
    expect(document.activeElement).toBe(page)
  })

  it('dictates into the composer at the caret, keeping line breaks', async () => {
    FakeRecognition.reset()
    vi.stubGlobal('SpeechRecognition', class extends FakeRecognition {})
    saveVoiceSettings({ enabled: true, lang: 'en', recognizer: 'browser' })
    localStorage.setItem(STREAM_DRAFT_KEY, 'Groceries\n')
    openNoteComposer()
    await render(<NoteComposerDialog />)
    await flush()
    await waitFor(() => !!document.querySelector('[data-voice-button]'), 'the microphone')
    expect(document.querySelector('[data-voice-button]')!.getAttribute('aria-label')).toBe('Dictate a note')
    field()!.setSelectionRange(10, 10)
    await flush()
    await click(document.querySelector('[data-voice-button]')!)
    await waitFor(() => FakeRecognition.instances.length === 1 && FakeRecognition.last.started, 'listening')
    await act(async () => { FakeRecognition.last.hear('oat milk', true) })
    await waitFor(() => /^Groceries\n.*oat milk/i.test(field()!.value), `the words after the line break: ${JSON.stringify(field()!.value)}`)
  })
})
