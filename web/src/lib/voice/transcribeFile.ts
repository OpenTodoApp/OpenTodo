// Writing down a saved recording (OpenSpec change voice-notes-transcribe, D1,
// D3). The browser cannot transcribe a file, so the recording goes, piece by
// piece, through POST /api/v1/voice/transcribe: to the owner's speech service
// or to the provider of the user's own key. Each piece is at most 55 seconds of
// 16 kHz mono WAV (under 2 MB), well inside the route's 60 seconds and 5 MB.
import { api, ApiError } from '../api'

/** Seconds of one piece. */
export const PIECE_SECONDS = 55
/** Sample rate of the pieces. */
export const PIECE_RATE = 16_000

export type Via = 'server' | 'own'

/** One channel of PCM samples as a 16-bit WAV file. */
export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVE')
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  text(36, 'data'); v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

/** Splits samples into pieces of `seconds` at `rate`. */
export function splitSamples(samples: Float32Array, rate: number, seconds = PIECE_SECONDS): Float32Array[] {
  const size = rate * seconds
  const out: Float32Array[] = []
  for (let at = 0; at < samples.length; at += size) out.push(samples.subarray(at, Math.min(at + size, samples.length)))
  return out
}

interface AudioWin {
  OfflineAudioContext?: new (channels: number, length: number, rate: number) => OfflineAudioContext
}

/** Decodes a recording and resamples it to 16 kHz mono. */
export async function toSamples(blob: Blob, win: unknown = globalThis): Promise<Float32Array> {
  const Ctx = (win as AudioWin).OfflineAudioContext
  if (!Ctx) throw new Error('unsupported')
  const decoded = await new Ctx(1, 1, PIECE_RATE).decodeAudioData(await blob.arrayBuffer())
  const ctx = new Ctx(1, Math.max(1, Math.ceil(decoded.duration * PIECE_RATE)), PIECE_RATE)
  const source = ctx.createBufferSource()
  source.buffer = decoded
  source.connect(ctx.destination)
  source.start()
  return (await ctx.startRendering()).getChannelData(0)
}

export interface TranscribeOptions {
  via: Via
  /** ISO 639-1 code, or ''. */
  language: string
  onProgress?: (done: number, total: number) => void
  signal?: AbortSignal
  /** Replaceable for tests. */
  send?: (piece: Blob, language: string, seconds: number, via: Via) => Promise<{ text: string }>
  /** Waits before a retry after `rate_limited`; replaceable for tests. */
  wait?: (ms: number) => Promise<void>
}

/** How long to wait after the route's per-minute limit. */
export const RETRY_MS = 20_000

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Writes down the pieces one after the other; the words of each piece are one paragraph. */
export async function transcribePieces(pieces: readonly Float32Array[], o: TranscribeOptions): Promise<string[]> {
  const send = o.send ?? api.transcribe
  const wait = o.wait ?? sleep
  const out: string[] = []
  o.onProgress?.(0, pieces.length)
  for (let i = 0; i < pieces.length; i++) {
    for (let tries = 0; ; tries++) {
      if (o.signal?.aborted) throw new DOMException('aborted', 'AbortError')
      try {
        const { text } = await send(encodeWav(pieces[i], PIECE_RATE), o.language, pieces[i].length / PIECE_RATE, o.via)
        if (text.trim()) out.push(text.trim())
        break
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'rate_limited') || tries >= 5) throw err
        await wait(RETRY_MS)
      }
    }
    o.onProgress?.(i + 1, pieces.length)
  }
  return out
}

/** Writes down a whole recording; resolves to its paragraphs. */
export async function transcribeRecording(blob: Blob, o: TranscribeOptions, win: unknown = globalThis): Promise<string[]> {
  return transcribePieces(splitSamples(await toSamples(blob, win), PIECE_RATE), o)
}
