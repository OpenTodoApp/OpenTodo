// The encryption code's base64url (unpadded, URL alphabet). Expected strings come
// from Python's base64.urlsafe_b64encode with the padding cut, not from this code.
import { describe, expect, it } from 'vitest'
import { b64url, fromB64url, isB64url } from './base64'

const ascii = (s: string) => new TextEncoder().encode(s)

// RFC 4648 §10 test vectors, unpadded: the empty input and every tail length.
const RFC: [string, string][] = [
  ['', ''], ['f', 'Zg'], ['fo', 'Zm8'], ['foo', 'Zm9v'], ['foob', 'Zm9vYg'], ['fooba', 'Zm9vYmE'], ['foobar', 'Zm9vYmFy'],
]

// The two characters where base64url differs from base64, and zero bytes.
const BYTES: [number[], string][] = [
  [[0xff], '_w'], [[0xfb, 0xff], '-_8'], [[0xfb, 0xef, 0xbe], '----'],
  [[0], 'AA'], [[0, 0], 'AAA'], [[0, 0, 0], 'AAAA'],
]

const ALL = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0-P0BBQkNERUZHSElKS0xNTk9QUVJTVFVWV1hZWltcXV5fYGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6e3x9fn-AgYKDhIWGh4iJiouMjY6PkJGSk5SVlpeYmZqbnJ2en6ChoqOkpaanqKmqq6ytrq-wsbKztLW2t7i5uru8vb6_wMHCw8TFxsfIycrLzM3Oz9DR0tPU1dbX2Nna29zd3t_g4eLj5OXm5-jp6uvs7e7v8PHy8_T19vf4-fr7_P3-_w'

describe('base64url', () => {
  it('encodes and decodes the RFC 4648 vectors without padding', () => {
    for (const [plain, encoded] of RFC) {
      expect(b64url(ascii(plain))).toBe(encoded)
      expect(fromB64url(encoded)).toEqual(ascii(plain))
    }
  })

  it('uses - and _ and keeps zero bytes', () => {
    for (const [bytes, encoded] of BYTES) {
      expect(b64url(new Uint8Array(bytes))).toBe(encoded)
      expect(fromB64url(encoded)).toEqual(new Uint8Array(bytes))
    }
  })

  it('round-trips every byte value, alone and together', () => {
    const all = new Uint8Array(256).map((_, i) => i)
    expect(b64url(all)).toBe(ALL)
    expect(fromB64url(ALL)).toEqual(all)
    for (let b = 0; b < 256; b++) {
      for (const len of [1, 2, 3]) {
        const bytes = new Uint8Array(len).fill(b)
        expect(fromB64url(b64url(bytes))).toEqual(bytes)
      }
    }
  })

  it('reads a view at its offset', () => {
    const all = new Uint8Array(256).map((_, i) => i)
    expect(b64url(all.subarray(251, 254))).toBe('-_z9')
  })

  it('refuses padding, the standard alphabet, whitespace and a length of 4n + 1', () => {
    for (const bad of ['Zg==', 'Zm8=', '+/', 'Zm 9v', 'Zm9v\n', 'é', 'A', 'Zm9vY']) expect(() => fromB64url(bad)).toThrow()
    expect(fromB64url('')).toEqual(new Uint8Array(0))
  })

  it('ignores unused trailing bits, as atob does (crypto.ts re-encodes v2 values to refuse them)', () => {
    expect(fromB64url('AB')).toEqual(new Uint8Array([0]))
    expect(b64url(fromB64url('AB'))).toBe('AA')
  })

  it('tells the URL alphabet apart', () => {
    expect(isB64url('')).toBe(true)
    expect(isB64url(ALL)).toBe(true)
    for (const bad of ['Zg==', '+', '/', ' ', 'Zm9v\n', 'é']) expect(isB64url(bad)).toBe(false)
  })
})
