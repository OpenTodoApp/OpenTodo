// The shared voice session controller, driven by the fake SpeechRecognition.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createVoiceController, failureMessage, MESSAGES, type VoiceRound, type VoiceView } from './controller'
import { FakeRecognition, fakeWindow, flush } from './fakeRecognition'
import { startRecognition } from './recognition'

beforeEach(() => FakeRecognition.reset())

function setup(opts: { win?: Record<string, unknown>; allow?: () => Promise<boolean>; round?: Partial<VoiceRound<VoiceView>> } = {}) {
  const views: VoiceView[] = []
  const texts: string[] = []
  const ends: unknown[] = []
  const c = createVoiceController<VoiceView>({
    view: { status: 'idle', announcement: '', message: null },
    update: (v) => views.push(v),
    recognize: (o) => startRecognition(o, opts.win ?? fakeWindow()),
    allow: opts.allow ?? (async () => true),
    round: () => ({
      lang: 'en-US',
      onResult: (r) => texts.push([r.final, r.interim].filter(Boolean).join(' ')),
      end: (error) => { ends.push(error); return null },
      ...opts.round,
    }),
  })
  return { c, views, texts, ends, view: () => views.at(-1) }
}

describe('createVoiceController', () => {
  it('starts, passes interim and final text, and stops', async () => {
    const { c, texts, view } = setup()
    c.start()
    expect(view()).toEqual({ status: 'starting', announcement: '', message: null })
    await flush()
    expect(view()).toMatchObject({ status: 'listening', announcement: 'Listening' })
    expect(FakeRecognition.last.lang).toBe('en-US')
    FakeRecognition.last.hear('buy', false)
    FakeRecognition.last.hear('buy milk', true)
    expect(texts).toEqual(['buy', 'buy milk'])
    c.toggle()
    expect(view()).toEqual({ status: 'idle', announcement: 'Stopped', message: null })
    expect(c.status).toBe('idle')
  })

  it('shows the blocked microphone when permission is refused, before or by the engine', async () => {
    const refused = setup({ allow: async () => false })
    refused.c.start()
    await flush()
    expect(FakeRecognition.instances).toHaveLength(0)
    expect(refused.view()).toEqual({ status: 'idle', message: MESSAGES.denied, announcement: MESSAGES.denied })

    const engine = setup()
    FakeRecognition.failWith = 'not-allowed'
    engine.c.start()
    await flush()
    await flush()
    expect(engine.ends).toEqual([{ kind: 'denied', raw: 'not-allowed' }])
    expect(engine.view()).toMatchObject({ status: 'idle', message: MESSAGES.denied })
  })

  it('says voice capture is unavailable in a browser without recognition', async () => {
    const { c, view } = setup({ win: {} })
    c.start()
    await flush()
    expect(view()).toEqual({ status: 'idle', message: MESSAGES.unavailable, announcement: MESSAGES.unavailable })
  })

  it('maps each failure to its message; no-speech and aborted stop quietly', () => {
    expect(failureMessage({ kind: 'no-microphone', raw: 'audio-capture' })).toBe(MESSAGES.noMicrophone)
    expect(failureMessage({ kind: 'service', raw: 'stt_unavailable' })).toBe(MESSAGES.service)
    expect(failureMessage({ kind: 'language', raw: 'language-not-supported' })).toBe(MESSAGES.unavailable)
    expect(failureMessage({ kind: 'no-speech', raw: 'no-speech' })).toBeNull()
    expect(failureMessage({ kind: 'aborted', raw: 'aborted' })).toBeNull()
  })

  it('no-speech stops quietly with the round’s own message', async () => {
    const ends: unknown[] = []
    const { c, view } = setup({ round: { end: (error) => { ends.push(error); return 'Notice' } } })
    c.start()
    await flush()
    FakeRecognition.last.fail('no-speech')
    expect(ends).toEqual([{ kind: 'no-speech', raw: 'no-speech' }])
    expect(view()).toEqual({ status: 'idle', message: 'Notice', announcement: 'Stopped' })
  })

  it('starts again after a recogniser that ended at once, and clears the old message', async () => {
    let win: Record<string, unknown> = {}
    const views: VoiceView[] = []
    const c = createVoiceController<VoiceView>({
      view: { status: 'idle', announcement: '', message: null },
      update: (v) => views.push(v),
      recognize: (o) => startRecognition(o, win),
      allow: async () => true,
      round: () => ({ onResult: () => {}, end: () => null }),
    })
    c.start()
    await flush()
    expect(views.at(-1)).toMatchObject({ status: 'idle', message: MESSAGES.unavailable })
    win = fakeWindow()
    c.start()
    expect(views.at(-1)).toEqual({ status: 'starting', announcement: '', message: null })
    await flush()
    expect(FakeRecognition.instances).toHaveLength(1)
    expect(views.at(-1)?.status).toBe('listening')
    c.toggle()
    expect(FakeRecognition.last.stopped).toBe(true)
    expect(views.at(-1)?.status).toBe('idle')
  })

  it('is idle once disposed, even before a late engine ends', async () => {
    const views: VoiceView[] = []
    let onEnd: (() => void) | null = null
    const c = createVoiceController<VoiceView>({
      view: { status: 'idle', announcement: '', message: null },
      update: (v) => views.push(v),
      recognize: (o) => { onEnd = o.onEnd; queueMicrotask(() => o.onStart?.()); return { local: false, stop: () => {} } },
      allow: async () => true,
      round: () => ({ onResult: () => {}, end: () => null }),
    })
    c.start()
    await flush()
    expect(c.status).toBe('listening')
    c.dispose()
    expect(c.status).toBe('idle')
    const n = views.length
    onEnd!()
    expect(views).toHaveLength(n)
  })

  it('runs the listen cleanup when the session ends, and a retried round starts again', async () => {
    const cleanup = vi.fn()
    const views: VoiceView[] = []
    const rounds: boolean[] = []
    const c = createVoiceController<VoiceView>({
      view: { status: 'idle', announcement: '', message: null },
      update: (v) => views.push(v),
      recognize: (o) => startRecognition(o, fakeWindow()),
      allow: async () => true,
      round: (scope, retried) => {
        rounds.push(retried)
        return { listen: () => cleanup, onResult: () => {}, end: () => (retried ? null : (scope.retry(), false)) }
      },
    })
    c.start()
    await flush()
    FakeRecognition.last.silence()
    expect(cleanup).toHaveBeenCalledOnce()
    expect(views.at(-1)?.status).toBe('starting')
    await flush()
    FakeRecognition.last.silence()
    expect(rounds).toEqual([false, true])
    expect(views.at(-1)).toMatchObject({ status: 'idle', announcement: 'Stopped' })
  })

  it('stop while starting goes idle without opening the engine', async () => {
    const { c, view } = setup()
    c.start()
    c.stop()
    expect(view()).toMatchObject({ status: 'idle', announcement: 'Stopped' })
    await flush()
    expect(FakeRecognition.instances).toHaveLength(0)
  })

  it('dispose stops the engine and sends no more views', async () => {
    const { c, views } = setup()
    c.start()
    await flush()
    const n = views.length
    c.dispose()
    expect(FakeRecognition.last.stopped).toBe(true)
    expect(views).toHaveLength(n)
    expect(c.status).toBe('idle')
    c.start()
    expect(views).toHaveLength(n)
  })
})
