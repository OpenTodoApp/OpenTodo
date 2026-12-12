// @vitest-environment happy-dom
// New voice note (voice-notes D2, D4): Done writes the note and its recording in one
// batch and the note plays it; Discard writes nothing; a refused microphone is named.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { noteParent } from '../../lib/attachments'
import { db, setMeta, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { click, flush, render, waitFor } from '../../ui/test-utils'
import { Markdown } from '../Markdown'
import { act } from 'react'
import { FakeRecognition } from '../../lib/voice/fakeRecognition'
import { saveVoiceSettings } from '../../lib/voice/settings'
import { clearDraft, keepPiece, readDraft } from '../../lib/voice/draft'
import VoiceNoteDialog, { saveVoiceNote } from './VoiceNoteDialog'
import { closeVoiceNote, openVoiceNote, takeRecordLaunch, useVoiceNote, voiceTarget } from './voiceNote'

let n = 0
let track: { stopped: boolean; stop(): void }
function stubMicrophone(deny?: string) {
  track = { stopped: false, stop() { this.stopped = true } }
  class FakeRecorder {
    static isTypeSupported = (t: string) => t === 'audio/webm;codecs=opus'
    state = 'inactive'
    mimeType = 'audio/webm;codecs=opus'
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    start() { this.state = 'recording' }
    pause() { this.state = 'paused' }
    resume() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob(['opus'], { type: 'audio/webm' }) })
      this.onstop?.()
    }
  }
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => (deny ? Promise.reject({ name: deny }) : Promise.resolve({ getTracks: () => [track] })) } })
}

beforeEach(async () => {
  useDatabase(`voice-note-${n++}`)
  resetDeviceId()
  await setMeta('userId', 'me')
  await clearDraft()
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function Host() {
  return useVoiceNote() ? <VoiceNoteDialog /> : null
}

describe('New voice note', () => {
  it('saveVoiceNote writes the note and its recording together', async () => {
    const id = await saveVoiceNote({ blob: new Blob(['opus'], { type: 'audio/webm' }), ms: 20_000 })
    const note = (await db.notes.get(id))!
    const files = await db.attachments.toArray()
    expect(files).toHaveLength(1)
    expect(files[0]).toMatchObject({ note_id: id, mime: 'audio/webm', name: 'Voice note.webm' })
    expect(note.title).toBe('Voice note')
    expect(note.description).toBe(`![Voice note](attachment:${files[0].id})`)
    expect(await db.attachmentBlobs.get(files[0].id)).toBeTruthy()
    // The note's text plays the recording (the bytes this device holds; IndexedDB's copy is not a happy-dom Blob).
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:voice')
    const r = await render(<Markdown source={note.description} taskId={noteParent(id)} />)
    await waitFor(() => !!r.container.querySelector('[data-voice-player]'), 'the player')
    expect(r.container.querySelector('img')).toBeNull()
  })

  it('Done saves and closes, and releases the microphone', async () => {
    stubMicrophone()
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'recording')
    await click(document.querySelector('[data-voice-done]')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    await waitFor(() => !document.querySelector('[data-testid="voice-note-dialog"]'), 'closed')
    expect(track.stopped).toBe(true)
    expect(await db.attachments.count()).toBe(1)
  })

  it('Discard writes nothing', async () => {
    stubMicrophone()
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'recording')
    await click(document.querySelector('[data-voice-discard]')!)
    await flush()
    expect(document.querySelector('[data-testid="voice-note-dialog"]')).toBeNull()
    expect(await db.notes.count()).toBe(0)
    expect(track.stopped).toBe(true)
  })

  it('names a refused microphone', async () => {
    stubMicrophone('NotAllowedError')
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => /not allowed/.test(document.querySelector('[data-voice-status]')?.textContent ?? ''), 'the message')
    expect(document.querySelector('[data-voice-done]')).toBeNull()
  })

  it('writes down the words while recording: title from the first sentence, paragraphs at pauses', async () => {
    stubMicrophone()
    FakeRecognition.reset()
    vi.stubGlobal('SpeechRecognition', class extends FakeRecognition {})
    saveVoiceSettings({ enabled: true, lang: 'en', recognizer: 'browser' })
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => FakeRecognition.instances.length === 1 && FakeRecognition.last.started, 'listening')
    await act(async () => { FakeRecognition.last.hear('Ask the tiler about grout.', true) })
    await waitFor(() => !!document.querySelector('[data-voice-words]')?.textContent?.includes('grout'), 'the words')
    await click(document.querySelector('[data-voice-done]')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    const note = (await db.notes.toArray())[0]
    expect(note.title).toBe('Ask the tiler about grout')
    expect(note.description.split('\n\n')).toEqual([expect.stringMatching(/^!\[Voice note\]\(attachment:/), 'Ask the tiler about grout.'])
  })

  it('records without words when dictation is off', async () => {
    stubMicrophone()
    FakeRecognition.reset()
    vi.stubGlobal('SpeechRecognition', class extends FakeRecognition {})
    saveVoiceSettings({ enabled: false, lang: 'en', recognizer: 'browser' })
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'recording')
    expect(FakeRecognition.instances).toHaveLength(0)
  })

  it('keeps the recording on the device until Done, then forgets it (capture D3)', async () => {
    stubMicrophone()
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'recording')
    await click(document.querySelector('[data-voice-done]')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'the note')
    await waitFor(async () => (await readDraft()) === null, 'the draft cleared')
  })

  it('offers an interrupted recording before a new one starts (capture D3)', async () => {
    stubMicrophone()
    await keepPiece(new Blob(['opus-1']), 'audio/webm;codecs=opus', 1000, Date.UTC(2026, 11, 12, 9, 30))
    await keepPiece(new Blob(['opus-2']), 'audio/webm;codecs=opus', 2000, Date.UTC(2026, 11, 12, 9, 30))
    const d = await readDraft()
    expect(d?.ms).toBe(2000)
    expect(d?.blob.type).toBe('audio/webm')
    expect(d?.blob.size).toBe(12)
    openVoiceNote()
    await render(<Host />)
    await waitFor(() => !!document.querySelector('[data-voice-recovered]'), 'the offer')
    expect(document.querySelector('[data-voice-timer]')).toBeNull()
    await click(document.querySelector('[data-voice-recovered-save]')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'the recovered note')
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'a new recording')
    expect(await db.attachments.count()).toBe(1)
  })

  it('Record in a note hands the recording to the note instead of a new one (capture D1)', async () => {
    stubMicrophone()
    const insert = vi.fn(() => Promise.resolve())
    openVoiceNote({ insert })
    await render(<Host />)
    expect(document.querySelector('[data-testid="voice-note-dialog"] h2')?.textContent).toBe('Record')
    await waitFor(() => document.querySelector('[data-voice-state]')?.getAttribute('data-voice-state') === 'recording', 'recording')
    await click(document.querySelector('[data-voice-done]')!)
    await waitFor(() => insert.mock.calls.length === 1, 'inserted')
    expect(await db.notes.count()).toBe(0)
  })

  it('opens from the installed app\'s shortcut and drops the parameter (capture D4)', () => {
    const replaceState = vi.fn()
    takeRecordLaunch({ search: '?record=1&x=2', pathname: '/notes', hash: '' }, { replaceState, state: null })
    expect(replaceState).toHaveBeenCalledWith(null, '', '/notes?x=2')
    expect(voiceTarget()).toEqual({})
    closeVoiceNote()
    takeRecordLaunch({ search: '', pathname: '/', hash: '' }, { replaceState, state: null })
    expect(voiceTarget()).toBeNull()
  })
})
