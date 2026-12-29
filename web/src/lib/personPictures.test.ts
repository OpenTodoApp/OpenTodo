import { describe, expect, it, vi } from 'vitest'
import { isPictureURL } from './personPictureUrl'
import { MAX_PICTURE_CHARS, personPicture, PersonPictureError, pictureCrop, type PictureCodec } from './personPictures'

// person-pictures 3.1: the device redraws a picture small, cropped to its shape, under the limit.
describe('person pictures', () => {
  it('crops a photo to a centred square and never enlarges it', () => {
    expect(pictureCrop('photo', 4000, 3000)).toEqual({ sx: 500, sy: 0, sw: 3000, sh: 3000, width: 320, height: 320 })
    expect(pictureCrop('photo', 200, 300)).toEqual({ sx: 0, sy: 50, sw: 200, sh: 200, width: 200, height: 200 })
  })

  it('crops a cover to 3:1', () => {
    expect(pictureCrop('cover', 3000, 3000)).toEqual({ sx: 0, sy: 1000, sw: 3000, sh: 1000, width: 1080, height: 360 })
    expect(pictureCrop('cover', 6000, 1000)).toEqual({ sx: 1500, sy: 0, sw: 3000, sh: 1000, width: 1080, height: 360 })
  })

  const codec = (sizes: Record<string, number>, webp = true): PictureCodec & { encode: ReturnType<typeof vi.fn> } => ({
    decode: async () => ({ width: 1000, height: 1000 }),
    encode: vi.fn((_img, _c, type: string, quality: number) => {
      const t = type === 'image/webp' && !webp ? 'image/png' : type
      return `data:${t};base64,${'A'.repeat(sizes[quality] ?? 10)}`
    }),
  })

  it('makes WebP, lowering the quality until it fits', async () => {
    const c = codec({ 0.82: MAX_PICTURE_CHARS, 0.68: 100 })
    expect(await personPicture(new Blob(['x'], { type: 'image/jpeg' }), 'photo', c)).toBe(`data:image/webp;base64,${'A'.repeat(100)}`)
  })

  it('falls back to JPEG where the browser makes no WebP', async () => {
    const url = await personPicture(new Blob(['x'], { type: 'image/png' }), 'cover', codec({}, false))
    expect(url.startsWith('data:image/jpeg;base64,')).toBe(true)
  })

  it('refuses what is not a picture or never fits', async () => {
    await expect(personPicture(new Blob(['x'], { type: 'text/plain' }), 'photo', codec({}))).rejects.toBeInstanceOf(PersonPictureError)
    const huge = { 0.82: MAX_PICTURE_CHARS, 0.68: MAX_PICTURE_CHARS, 0.54: MAX_PICTURE_CHARS, 0.4: MAX_PICTURE_CHARS }
    await expect(personPicture(new Blob(['x'], { type: 'image/jpeg' }), 'photo', codec(huge))).rejects.toBeInstanceOf(PersonPictureError)
    const broken: PictureCodec = { decode: () => Promise.reject(new Error('no')), encode: () => '' }
    await expect(personPicture(new Blob(['x'], { type: 'image/heic' }), 'photo', broken)).rejects.toBeInstanceOf(PersonPictureError)
  })

  it('knows what the server takes', () => {
    expect(isPictureURL('data:image/jpeg;base64,/9j/4AAQ')).toBe(true)
    expect(isPictureURL('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isPictureURL('https://example.org/a.jpg')).toBe(false)
    expect(isPictureURL('')).toBe(false)
  })
})
