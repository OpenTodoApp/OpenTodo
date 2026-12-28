// @vitest-environment happy-dom
// The pictures that come with OpenTodo (background-presets): every one is in web/public with
// its tile, small enough for the app, and choosing one fetches it from this server only.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BACKGROUND_PICTURE_DATA_KEY, BACKGROUND_PICTURE_PRESET_KEY } from './backgroundPicture'
import { backgroundPreset, chooseBackgroundPreset } from './backgroundPictureFile'
import { BACKGROUND_PRESET_IDS, BACKGROUND_PRESET_NAME, backgroundPresetUrl, isBackgroundPreset } from './backgroundPresets'

const dir = path.resolve(process.cwd(), 'public/backgrounds') + '/'

/** Width and height of a lossy WebP (VP8 frame header). */
function webpSize(file: string) {
  const b = readFileSync(dir + file)
  expect(b.toString('ascii', 0, 4)).toBe('RIFF')
  expect(b.toString('ascii', 8, 15)).toBe('WEBPVP8')
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, bytes: b.length }
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('the files', () => {
  it('has a picture and a tile for each preset, and nothing else', () => {
    const want = BACKGROUND_PRESET_IDS.flatMap((id) => [`${id}.webp`, `${id}-thumb.webp`]).sort()
    expect(readdirSync(dir).filter((f) => !f.startsWith('.')).sort()).toEqual(want)
  })

  it('keeps every picture at 1600 × 900 under 72 KB and every tile at 320 × 180 under 4 KB', () => {
    for (const id of BACKGROUND_PRESET_IDS) {
      const full = webpSize(`${id}.webp`)
      expect([full.w, full.h, full.bytes < 72 * 1024]).toEqual([1600, 900, true])
      const tile = webpSize(`${id}-thumb.webp`)
      expect([tile.w, tile.h, tile.bytes < 4 * 1024]).toEqual([320, 180, true])
    }
  })

  it('names each one', () => {
    for (const id of BACKGROUND_PRESET_IDS) expect(BACKGROUND_PRESET_NAME[id]).toBeTruthy()
    expect(backgroundPresetUrl('dunes')).toBe('/backgrounds/dunes.webp')
    expect(backgroundPresetUrl('dunes', 'tile')).toBe('/backgrounds/dunes-thumb.webp')
    expect(isBackgroundPreset('dunes')).toBe(true)
    expect(isBackgroundPreset('../dunes')).toBe(false)
  })
})

describe('choosing one', () => {
  it('fetches only from this server and keeps nothing when the answer is not a picture', async () => {
    const fetchMock = vi.fn(async () => new Response('<html>', { status: 200, headers: { 'Content-Type': 'text/html' } }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await chooseBackgroundPreset('dunes')).toBe('file')
    expect(fetchMock).toHaveBeenCalledWith('/backgrounds/dunes.webp', { credentials: 'same-origin' })
    expect(localStorage.getItem(BACKGROUND_PICTURE_DATA_KEY)).toBeNull()
    expect(backgroundPreset()).toBeNull()
  })

  it('says it could not load one the server does not have', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    expect(await chooseBackgroundPreset('dunes', 'ws1')).toBe('download')
    expect(backgroundPreset('ws1')).toBeNull()
  })

  it('reads back only a known preset', () => {
    localStorage.setItem(BACKGROUND_PICTURE_PRESET_KEY, 'dunes')
    expect(backgroundPreset()).toBe('dunes')
    localStorage.setItem(BACKGROUND_PICTURE_PRESET_KEY, 'javascript:alert(1)')
    expect(backgroundPreset()).toBeNull()
    expect(backgroundPreset('../x')).toBeNull()
  })
})
