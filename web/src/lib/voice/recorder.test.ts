// Recording a voice note (voice-notes D1): the type, pause, the 60-minute stop,
// the release of the microphone and the errors, with a fake recorder.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_RECORDING_MS, startRecorder } from './recorder'

class FakeTrack { stopped = false; stop() { this.stopped = true } }

function fakeWin(opts: { deny?: string; types?: string[]; refuseOptions?: boolean; failStart?: boolean } = {}) {
  const track = new FakeTrack()
  const made: FakeRecorder[] = []
  class FakeRecorder {
    static isTypeSupported = (t: string) => (opts.types ?? ['audio/webm;codecs=opus']).includes(t)
    state = 'inactive'
    mimeType: string
    ondataavailable: ((e: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    options: unknown
    constructor(_s: unknown, o?: { mimeType?: string }) { if (o && opts.refuseOptions) throw new DOMException('type', 'NotSupportedError'); this.mimeType = o?.mimeType ?? ''; this.options = o; made.push(this) }
    start() { if (opts.failStart) throw new DOMException('start', 'InvalidStateError'); this.state = 'recording' }
    pause() { this.state = 'paused' }
    resume() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob(['abc'], { type: this.mimeType }) })
      this.onstop?.()
    }
  }
  const getUserMedia = vi.fn(() => (opts.deny ? Promise.reject({ name: opts.deny }) : Promise.resolve({ getTracks: () => [track] })))
  return { win: { MediaRecorder: FakeRecorder, navigator: { mediaDevices: { getUserMedia } } }, track, made, getUserMedia }
}

const settle = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => vi.useRealTimers())

describe('startRecorder', () => {
  it('records Opus at 32 kbit/s, leaves out pauses and releases the microphone', async () => {
    let now = 0
    const f = fakeWin()
    const h = startRecorder({ onError: () => undefined }, f.win, () => now)
    await settle()
    expect(h.state()).toBe('recording')
    expect(f.made[0].options).toEqual({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32_000 })
    now = 4000
    h.pause()
    now = 9000
    expect(h.elapsed()).toBe(4000)
    h.resume()
    now = 10_000
    const rec = await h.stop()
    expect(rec?.ms).toBe(5000)
    expect(rec?.blob.type).toBe('audio/webm')
    expect(f.track.stopped).toBe(true)
  })

  it('Discard drops the recording', async () => {
    const f = fakeWin()
    const h = startRecorder({ onError: () => undefined }, f.win)
    await settle()
    h.cancel()
    expect(h.state()).toBe('stopped')
    expect(f.track.stopped).toBe(true)
  })

  it('asks to stop at 60 minutes', async () => {
    vi.useFakeTimers()
    const onAutoStop = vi.fn()
    let now = 0
    const f = fakeWin()
    startRecorder({ onError: () => undefined, onAutoStop }, f.win, () => now)
    await vi.advanceTimersByTimeAsync(0)
    now = MAX_RECORDING_MS
    await vi.advanceTimersByTimeAsync(MAX_RECORDING_MS)
    expect(onAutoStop).toHaveBeenCalledOnce()
  })

  it('names a refused microphone and records nothing', async () => {
    const onError = vi.fn()
    const f = fakeWin({ deny: 'NotAllowedError' })
    const h = startRecorder({ onError }, f.win)
    await settle()
    expect(onError).toHaveBeenCalledWith('denied')
    expect(h.state()).toBe('stopped')
    expect(await h.stop()).toBeNull()
  })

  it('without a recorder says it cannot record', async () => {
    const onError = vi.fn()
    startRecorder({ onError }, {})
    await settle()
    expect(onError).toHaveBeenCalledWith('unavailable')
  })

  // Issue #3025: in an Android web view the recorder may refuse what it said it supports, or fail
  // to start. The sheet then says so and stays; the microphone is released.
  it('records with the browser\'s own type when the chosen one is refused', async () => {
    const f = fakeWin({ refuseOptions: true })
    const onError = vi.fn()
    const h = startRecorder({ onError }, f.win)
    await settle()
    expect(h.state()).toBe('recording')
    expect(f.made[0].options).toBeUndefined()
    expect(onError).not.toHaveBeenCalled()
  })

  it('reports a recorder that throws on start as unavailable and releases the microphone', async () => {
    const f = fakeWin({ failStart: true })
    const onError = vi.fn()
    const h = startRecorder({ onError }, f.win)
    await settle()
    expect(onError).toHaveBeenCalledWith('unavailable')
    expect(h.state()).toBe('stopped')
    expect(f.track.stopped).toBe(true)
  })
})
