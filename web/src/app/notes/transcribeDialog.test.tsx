// @vitest-environment happy-dom
// Transcribe (voice-notes-transcribe D4): the sheet names where the recording goes
// before anything is sent, offers each way the user has, and adds the words.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../../lib/db'
import { planNote } from '../../lib/noteOps'
import { mutateMany, resetDeviceId } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { setSpeechService } from '../../lib/voice/speechService'

const transcribeRecording = vi.fn()
vi.mock('../../lib/voice/transcribeFile', () => ({ transcribeRecording: (...a: unknown[]) => transcribeRecording(...a) }))
const { default: TranscribeDialog, transcribeRoutes } = await import('./TranscribeDialog')
const { nameAfterWords } = await import('../../lib/noteOps')

let n = 0
beforeEach(async () => {
  useDatabase(`transcribe-${n++}`)
  resetDeviceId()
  await setMeta('userId', 'me')
})

afterEach(() => {
  setSpeechService({ connected: false })
  transcribeRecording.mockReset()
  vi.unstubAllGlobals()
})

describe('TranscribeDialog', () => {
  it('offers the own key first, then the server, and nothing without either', () => {
    expect(transcribeRoutes()).toEqual([])
    setSpeechService({ connected: true, host: 'stt.home.lan', own: 'gemini' })
    expect(transcribeRoutes()).toEqual(['own', 'server'])
  })

  it('names the destination, sends only after Transcribe, and adds the words', async () => {
    setSpeechService({ connected: true, host: 'stt.home.lan', own: 'openai' })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(new Blob(['opus'], { type: 'audio/webm' })))))
    transcribeRecording.mockResolvedValue(['First thought.', 'Second thought.'])
    const onAdd = vi.fn()
    const onClose = vi.fn()
    await render(<TranscribeDialog src="blob:rec" parent={null} onAdd={onAdd} onClose={onClose} />)
    const dest = () => document.querySelector('[data-transcribe-destination]')?.textContent
    expect(dest()).toContain('OpenAI')
    await click(document.querySelector<HTMLElement>('[data-transcribe-via="server"]')!)
    expect(dest()).toContain('stt.home.lan')
    expect(transcribeRecording).not.toHaveBeenCalled()
    await click(document.querySelector<HTMLElement>('[data-transcribe-start]')!)
    await waitFor(() => !!document.querySelector('[data-transcribe-words]'), 'the words')
    expect(document.querySelector('[data-transcribe-words]')?.textContent).toBe('First thought.Second thought.')
    expect(transcribeRecording.mock.calls[0][1]).toMatchObject({ via: 'server' })
    await click(document.querySelector<HTMLElement>('[data-transcribe-add]')!)
    expect(onAdd).toHaveBeenCalledWith(['First thought.', 'Second thought.'])
    expect(onClose).toHaveBeenCalled()
  })

  it('shows the failure and offers Try again', async () => {
    setSpeechService({ connected: false, own: 'openai' })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(new Blob(['x'])))))
    transcribeRecording.mockRejectedValue(new Error('unsupported'))
    await render(<TranscribeDialog src="blob:rec" parent={null} onAdd={vi.fn()} onClose={vi.fn()} />)
    expect(document.querySelector('[data-transcribe-via]')).toBeNull()
    await click(document.querySelector<HTMLElement>('[data-transcribe-start]')!)
    await waitFor(() => !!document.querySelector('[role="alert"]'), 'the failure')
    expect(document.querySelector('[role="alert"]')?.textContent).toBe('This browser cannot read this recording.')
    expect(document.querySelector('[data-transcribe-start]')?.textContent).toBe('Try again')
  })

  it('names a voice note after the words, and leaves a title someone wrote', async () => {
    const plain = await planNote({ title: 'Voice note' })
    const named = await planNote({ title: 'Kitchen' })
    await mutateMany([plain, named])
    await nameAfterWords(plain.entityId, ['Ask the tiler about grout. Matte, not glossy.'])
    await nameAfterWords(named.entityId, ['Ask the tiler about grout.'])
    expect((await db.notes.get(plain.entityId))?.title).toBe('Ask the tiler about grout')
    expect((await db.notes.get(named.entityId))?.title).toBe('Kitchen')
  })
})
