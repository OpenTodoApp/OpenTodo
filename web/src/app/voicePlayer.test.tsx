// @vitest-environment happy-dom
// Playing a recording (voice-notes D3): the bars, the time, seeking by keyboard and
// the speed kept on the device.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetModuleState } from '../lib/moduleState'
import { click, key, render, waitFor } from '../ui/test-utils'
import VoicePlayer, { BARS, clock, peaksOf } from './VoicePlayer'
import { resetAssistantStatus, setAssistantStatus } from '../lib/assistantStatus'
import { setSpeechService } from '../lib/voice/speechService'

class FakeContext {
  async decodeAudioData() {
    const data = new Float32Array(6400)
    data[100] = 0.5
    data[6300] = -1
    return { duration: 180, getChannelData: () => data }
  }
  async close() {}
}

beforeEach(() => {
  localStorage.clear()
  resetModuleState()
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob([new ArrayBuffer(8)]) })))
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('peaksOf and clock', () => {
  it('scales the loudest slice to 1', () => {
    const p = peaksOf(new Float32Array([0, 0.25, 0, 0.5]), 2)
    expect(p).toEqual([0.5, 1])
  })
  it('reads m:ss, and h:mm:ss from an hour', () => {
    expect(clock(72)).toBe('1:12')
    expect(clock(3725)).toBe('1:02:05')
    expect(clock(Number.NaN)).toBe('0:00')
  })
})

describe('VoicePlayer', () => {
  it('draws the bars and seeks five seconds per arrow', async () => {
    const r = await render(<VoicePlayer src="blob:x" name="Voice note" />)
    const wave = () => r.container.querySelector<HTMLElement>('[data-voice-wave]')!
    await waitFor(() => wave().getAttribute('aria-valuemax') === '180', 'the duration')
    expect(wave().querySelectorAll('.voice-wave__bar')).toHaveLength(BARS)
    await key(wave(), 'End')
    await key(wave(), 'ArrowLeft')
    expect(wave().getAttribute('aria-valuetext')).toBe('2:55 of 3:00')
    await key(wave(), 'Home')
    await key(wave(), 'ArrowRight')
    await key(wave(), 'ArrowRight')
    expect(wave().getAttribute('aria-valuetext')).toBe('0:10 of 3:00')
    expect(r.container.querySelector('[data-voice-time]')!.textContent).toBe('0:10 / 3:00')
  })

  it('keeps the speed for the next recording', async () => {
    const a = await render(<VoicePlayer src="blob:a" name="A" />)
    await click(a.container.querySelector('[data-voice-speed]')!)
    expect(a.container.querySelector('[data-voice-speed]')!.textContent).toBe('1.5×')
    await a.unmount()
    const b = await render(<VoicePlayer src="blob:b" name="B" />)
    expect(b.container.querySelector('[data-voice-speed]')!.textContent).toBe('1.5×')
    expect(b.container.querySelector('audio')!.playbackRate).toBe(1.5)
  })

  it('offers Transcribe and Tidy only where they can run (voice-notes-transcribe, voice-notes-tidy)', async () => {
    const onTranscribe = vi.fn()
    const onTidy = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/api/v1/me' ? new Response(JSON.stringify({ speech: { connected: false } })) : { ok: true, blob: async () => new Blob([new ArrayBuffer(8)]) })))
    const r = await render(<VoicePlayer src="blob:t" name="T" onTranscribe={onTranscribe} onTidy={onTidy} />)
    expect(r.container.querySelector('[data-voice-transcribe]')).toBeNull()
    expect(r.container.querySelector('[data-voice-tidy]')).toBeNull()
    setSpeechService({ connected: false, own: 'openai' })
    setAssistantStatus({ available: true, enabled: true, reason: '', provider: 'openai', provider_label: 'OpenAI', model: 'm', consented: true,
      disclosure_version: 2, fields: [], allow_member_keys: true, own_key_set: true, operator_key_set: false, images: true })
    await r.rerender(<VoicePlayer src="blob:t" name="T" onTranscribe={onTranscribe} onTidy={onTidy} />)
    await click(r.container.querySelector('[data-voice-transcribe]')!)
    await click(r.container.querySelector('[data-voice-tidy]')!)
    expect(onTranscribe).toHaveBeenCalledTimes(1)
    expect(onTidy).toHaveBeenCalledTimes(1)
    resetAssistantStatus()
    setSpeechService({ connected: false })
  })
})
