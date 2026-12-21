// Recording a voice note (OpenSpec change voice-notes, design D1): the
// microphone through MediaRecorder at about 32 kbit/s mono, with pause, a live
// level for the meter and a stop of its own at 60 minutes. Nothing is sent
// anywhere: the caller gets the file and decides what to keep. Browser objects
// come from `win`, so tests can pass fakes.
import { newRecorder, recordingType, type RecorderCtor, type RecorderLike } from './serverRecognition'

/** Longest recording, in milliseconds (60 minutes, about 14 MB). */
export const MAX_RECORDING_MS = 60 * 60_000
const BITS_PER_SECOND = 32_000

export type RecorderError = 'denied' | 'no-microphone' | 'unavailable'
export type RecorderState = 'starting' | 'recording' | 'paused' | 'stopped'

export interface VoiceRecording {
  blob: Blob
  /** Recorded time without pauses. */
  ms: number
}

const EXT: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' }

/** A recording as the file a note keeps, named `name` with its type's extension. */
export function recordingFile(blob: Blob, name: string): File {
  const type = blob.type || 'audio/webm'
  return new File([blob], `${name}.${EXT[type] ?? 'webm'}`, { type })
}

export interface RecorderHandle {
  state(): RecorderState
  /** Recorded time so far, without pauses. */
  elapsed(): number
  /** The microphone's level now, 0 to 1. */
  level(): number
  pause(): void
  resume(): void
  /** Ends the recording; resolves to the file, or null when nothing was recorded. */
  stop(): Promise<VoiceRecording | null>
  /** Ends the recording and drops it. */
  cancel(): void
}

interface PausableRecorder extends RecorderLike {
  pause?(): void
  resume?(): void
  start(timeslice?: number): void
}

type Win = {
  MediaRecorder?: RecorderCtor
  navigator?: Navigator
  AudioContext?: new () => AudioContext
}

/**
 * Starts recording. Errors (no recorder, microphone refused or missing) arrive
 * through `onError`, and the handle is then stopped. `onAutoStop` runs when the
 * recording reaches its longest length; the caller then calls `stop()`.
 */
export function startRecorder(
  opts: { onError: (e: RecorderError) => void; onAutoStop?: () => void; onStart?: () => void; /** Each second's piece as it arrives, with the time recorded so far (voice-notes-capture D3). */ onPiece?: (piece: Blob, type: string, ms: number) => void },
  win: unknown = globalThis,
  now: () => number = () => performance.now(),
): RecorderHandle {
  const w = win as Win
  let state: RecorderState = 'starting'
  let stream: MediaStream | null = null
  let recorder: PausableRecorder | null = null
  let type = ''
  let chunks: Blob[] = []
  let ran = 0
  let since = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let audio: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let samples: Uint8Array<ArrayBuffer> | null = null
  let finish: ((r: VoiceRecording | null) => void) | null = null
  let keep = true

  const elapsed = () => ran + (state === 'recording' ? now() - since : 0)
  const release = () => {
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    void audio?.close().catch(() => undefined)
    audio = null
    analyser = null
  }
  const arm = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (state === 'recording') opts.onAutoStop?.()
    }, Math.max(0, MAX_RECORDING_MS - elapsed()))
  }
  const fail = (e: RecorderError) => {
    state = 'stopped'
    release()
    opts.onError(e)
  }

  const Ctor = w?.MediaRecorder
  const media = w?.navigator?.mediaDevices
  if (!Ctor || !media?.getUserMedia) queueMicrotask(() => fail('unavailable'))
  else {
    void media.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }).then((s) => {
      if (state === 'stopped') {
        s.getTracks().forEach((t) => t.stop())
        return
      }
      stream = s
      // A recorder that throws while starting says so in the sheet, which stays open (#3025).
      try { begin(s, Ctor) } catch { fail('unavailable') }
    }, (err: { name?: string }) => fail(err?.name === 'NotAllowedError' ? 'denied' : err?.name === 'NotFoundError' ? 'no-microphone' : 'unavailable'))
  }

  function begin(s: MediaStream, Ctor: RecorderCtor) {
    type = recordingType(Ctor)
    const rec = newRecorder(Ctor, s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: BITS_PER_SECOND } as { mimeType?: string }) as PausableRecorder
    recorder = rec
    rec.ondataavailable = (e) => {
      if (!e.data.size) return
      chunks.push(e.data)
      opts.onPiece?.(e.data, rec.mimeType || type, elapsed())
    }
    rec.onstop = () => {
      release()
      const ms = ran
      const blob = new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] })
      chunks = []
      finish?.(keep && blob.size ? { blob, ms } : null)
      finish = null
    }
    try {
      if (w.AudioContext) {
        audio = new w.AudioContext()
        analyser = audio.createAnalyser()
        analyser.fftSize = 512
        samples = new Uint8Array(new ArrayBuffer(analyser.fftSize))
        audio.createMediaStreamSource(s).connect(analyser)
      }
    } catch {
      analyser = null
    }
    // Chunks every second, so a long recording never waits on one large buffer.
    rec.start(1000)
    state = 'recording'
    since = now()
    arm()
    opts.onStart?.()
  }

  const end = (kept: boolean): Promise<VoiceRecording | null> => {
    keep = kept
    if (state === 'recording') ran += now() - since
    const rec = recorder
    const was = state
    state = 'stopped'
    if (!rec || was === 'starting' || rec.state === 'inactive') {
      release()
      return Promise.resolve(null)
    }
    return new Promise((resolve) => {
      finish = resolve
      rec.stop()
    })
  }

  return {
    state: () => state,
    elapsed,
    level() {
      if (!analyser || !samples || state !== 'recording') return 0
      analyser.getByteTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += ((v - 128) / 128) ** 2
      return Math.min(1, Math.sqrt(sum / samples.length) * 3)
    },
    pause() {
      if (state !== 'recording' || !recorder?.pause) return
      recorder.pause()
      ran += now() - since
      state = 'paused'
      clearTimeout(timer)
    },
    resume() {
      if (state !== 'paused' || !recorder?.resume) return
      recorder.resume()
      state = 'recording'
      since = now()
      arm()
    },
    stop: () => end(true),
    cancel: () => { void end(false) },
  }
}
