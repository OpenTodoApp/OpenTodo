// Recognition through the server's speech service (OpenSpec change
// settings-refresh, design D7; voice-capture "Privacy contract" and
// "Transcription route"). The microphone records one phrase with MediaRecorder
// (Opus in WebM, or MP4 on Safari) until the user stops it or 60 seconds pass;
// the phrase is sent once to POST /api/v1/voice/transcribe and dropped; the text
// comes back as the final result. Same interface as the browser recogniser, so
// the dictation state machine is unchanged.
import { api, ApiError, isNetworkError } from '../api'
import type { RecognitionCallbacks, RecognitionSession } from './recognition'

/** Longest phrase, in milliseconds. */
export const MAX_PHRASE_MS = 60_000

const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']

/** The first recording type this browser supports, or '' for its default. */
export function recordingType(rec: { isTypeSupported?: (t: string) => boolean } | undefined): string {
  return TYPES.find((t) => rec?.isTypeSupported?.(t)) ?? ''
}

/** Reports a failed transcription: the service did not answer, or the server could not be reached. */
export function transcribeFailed(onError: RecognitionCallbacks['onError'], err: unknown): void {
  onError(isNetworkError(err) ? 'unavailable' : 'service', err instanceof ApiError ? err.code : 'network')
}

/** The service's language: the language subtag of a BCP 47 tag. */
export const serviceLanguage = (lang: string | undefined) => (lang ?? 'en').split('-')[0].toLowerCase()

export interface RecorderLike {
  state: string
  mimeType: string
  ondataavailable: ((e: { data: Blob }) => void) | null
  onstop: (() => void) | null
  start(): void
  stop(): void
}

export type RecorderCtor = (new (stream: MediaStream, opts?: { mimeType?: string }) => RecorderLike) & { isTypeSupported?: (t: string) => boolean }

/** The recorded chunks as one file of the recorder's type. */
export const recording = (chunks: Blob[], rec: RecorderLike, type: string) => new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] })

/**
 * A recorder for `stream` with `opts`, or with the browser's own choices when those are
 * refused: some Android web views list a type as supported and then throw on it (#3025).
 */
export function newRecorder(Ctor: RecorderCtor, stream: MediaStream, opts?: { mimeType?: string }): RecorderLike {
  if (!opts) return new Ctor(stream)
  try {
    return new Ctor(stream, opts)
  } catch {
    return new Ctor(stream)
  }
}

/**
 * Opens the microphone for a recorder. Without a recorder, or when the
 * microphone is refused or missing, the error arrives through `onError`
 * followed by `onEnd`. A stream that arrives after the session stopped is
 * released at once.
 */
export function openMicrophone(win: unknown, cb: Pick<RecognitionCallbacks, 'onError' | 'onEnd'>, stopped: () => boolean, onStream: (stream: MediaStream, Ctor: RecorderCtor) => void): void {
  const w = win as { MediaRecorder?: RecorderCtor; navigator?: Navigator }
  const Ctor = w.MediaRecorder
  const media = w.navigator?.mediaDevices
  if (!Ctor || !media?.getUserMedia) {
    cb.onError('unavailable', 'unsupported')
    return cb.onEnd()
  }
  void media.getUserMedia({ audio: true }).then((s) => {
    if (stopped()) { s.getTracks().forEach((t) => t.stop()); return }
    try {
      onStream(s, Ctor)
    } catch (err) {
      // A recorder that cannot start is an error the caller shows, not a rejection nobody hears (#3025).
      s.getTracks().forEach((t) => t.stop())
      cb.onError('unavailable', (err as { name?: string } | null)?.name ?? 'error')
      cb.onEnd()
    }
  }, (err: { name?: string }) => {
    cb.onError(err?.name === 'NotAllowedError' ? 'denied' : err?.name === 'NotFoundError' ? 'no-microphone' : 'unavailable', err?.name ?? 'error')
    cb.onEnd()
  })
}

/**
 * Start one phrase. `lang` is a BCP 47 tag; its language subtag goes to the
 * service. `transcribe` is replaceable for tests.
 */
export function startServerRecognition(
  opts: { lang?: string } & RecognitionCallbacks,
  win: unknown = globalThis,
  transcribe: (phrase: Blob, language: string, seconds: number) => Promise<{ text: string }> = api.transcribe,
): RecognitionSession {
  let recorder: RecorderLike | null = null
  let stream: MediaStream | null = null
  let stopped = false
  let ended = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const end = () => {
    if (ended) return
    ended = true
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    opts.onEnd()
  }
  const session: RecognitionSession = {
    local: false,
    stop: () => {
      stopped = true
      if (recorder && recorder.state === 'recording') recorder.stop()
      else if (!recorder) end()
    },
  }
  openMicrophone(win, { onError: opts.onError, onEnd: end }, () => stopped, (s, Ctor) => {
    stream = s
    const type = recordingType(Ctor)
    const rec = newRecorder(Ctor, s, type ? { mimeType: type } : undefined)
    recorder = rec
    const chunks: Blob[] = []
    const startedAt = performance.now()
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    rec.onstop = () => {
      stream?.getTracks().forEach((t) => t.stop())
      const phrase = recording(chunks, rec, type)
      chunks.length = 0
      if (!phrase.size) return end()
      transcribe(phrase, serviceLanguage(opts.lang), (performance.now() - startedAt) / 1000)
        .then(({ text }) => { if (text) opts.onResult({ final: text, interim: '' }) })
        .catch((err) => transcribeFailed(opts.onError, err))
        .finally(end)
    }
    rec.start()
    opts.onStart?.()
    timer = setTimeout(() => { if (rec.state === 'recording') rec.stop() }, MAX_PHRASE_MS)
  })
  return session
}
