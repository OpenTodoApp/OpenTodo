import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api'
import { encodeWav, PIECE_RATE, splitSamples, transcribePieces } from './transcribeFile'

describe('transcribeFile (voice-notes-transcribe)', () => {
  it('encodes 16-bit mono WAV', async () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 2]), 16_000)
    const v = new DataView(await wav.arrayBuffer())
    expect(wav.type).toBe('audio/wav')
    expect(wav.size).toBe(44 + 8)
    expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe('RIFF')
    expect(v.getUint32(24, true)).toBe(16_000)
    expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([0, 0x7fff, -0x8000, 0x7fff])
  })

  it('splits into pieces of at most 55 seconds', () => {
    const pieces = splitSamples(new Float32Array(PIECE_RATE * 120), PIECE_RATE)
    expect(pieces.map((p) => p.length / PIECE_RATE)).toEqual([55, 55, 10])
  })

  it('sends the pieces in order, waits after the rate limit and keeps one paragraph per piece', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce({ text: ' First part. ' })
      .mockRejectedValueOnce(new ApiError(429, 'rate_limited', 'wait'))
      .mockResolvedValueOnce({ text: '' })
      .mockResolvedValueOnce({ text: 'Third part.' })
    const wait = vi.fn(() => Promise.resolve())
    const progress: string[] = []
    const out = await transcribePieces([new Float32Array(10), new Float32Array(10), new Float32Array(10)],
      { via: 'own', language: 'it', send, wait, onProgress: (d, n) => progress.push(`${d}/${n}`) })
    expect(out).toEqual(['First part.', 'Third part.'])
    expect(wait).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(4)
    expect(send.mock.calls[0].slice(1)).toEqual(['it', 10 / PIECE_RATE, 'own'])
    expect(progress).toEqual(['0/3', '1/3', '2/3', '3/3'])
  })

  it('stops on any other error and when aborted', async () => {
    const send = vi.fn().mockRejectedValue(new ApiError(409, 'own_key_missing', 'no key'))
    await expect(transcribePieces([new Float32Array(1)], { via: 'own', language: '', send })).rejects.toMatchObject({ code: 'own_key_missing' })
    const ctl = new AbortController()
    ctl.abort()
    await expect(transcribePieces([new Float32Array(1)], { via: 'server', language: '', send: vi.fn(), signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})
