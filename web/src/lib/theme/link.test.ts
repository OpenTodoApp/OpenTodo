// Theme links (theme-library D2, tasks 1.1–1.3): the shared vectors, which the
// theme kit runs too, and the cases around them.
import { afterEach, describe, expect, it, vi } from 'vitest'
import vectors from './link.vectors.json'
import { decodeThemeLink, decodeThemePayload, encodeThemeLink, encodeThemePayload, MAX_LINK_PAYLOAD, themePayloadOf } from './link'
import type { ThemeDocument } from './format'

const docs = vectors.accepted.map((v) => v.docs as unknown as ThemeDocument[])
const [dark] = docs[0]
const [light] = docs[1]

describe('shared link vectors', () => {
  for (const v of vectors.accepted) {
    it(`reads ${v.name}`, async () => {
      const r = await decodeThemePayload(v.payload)
      expect(r).toEqual({ ok: true, docs: v.docs })
    })
    it(`writes ${v.name} as the vector`, async () => {
      expect(await encodeThemePayload(v.docs as unknown as ThemeDocument[])).toBe(v.payload)
    })
  }
  for (const v of vectors.refused) {
    it(`refuses ${v.name}`, async () => {
      const r = await decodeThemePayload(v.payload)
      expect(r.ok).toBe(false)
      if (r.ok) return
      expect(r.code).toBe(v.code)
      if ('error' in v) expect(r.error).toBe(v.error)
    })
  }
})

describe('theme links', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('round-trips a pair through a link on any host', async () => {
    const link = await encodeThemeLink([light, dark], 'https://todo.example.com/theme#old')
    expect(link.startsWith('https://todo.example.com/theme#t=1.')).toBe(true)
    expect(await decodeThemeLink(link)).toEqual({ ok: true, docs: [light, dark] })
  })

  it('reads the t parameter among others in the fragment', async () => {
    const payload = await encodeThemePayload([dark])
    expect(themePayloadOf(`https://open-todo.app/themes/harbour/#from=x&t=${payload}&y=1`)).toBe(payload)
    expect((await decodeThemeLink(`  https://open-todo.app/themes/harbour/#from=x&t=${payload}\n`))?.ok).toBe(true)
  })

  it('is not a theme link without an address and a t parameter', async () => {
    expect(await decodeThemeLink('milk, eggs, bread')).toBeNull()
    expect(await decodeThemeLink('https://open-todo.app/themes/?t=1.abc')).toBeNull()
    expect(await decodeThemeLink('see https://x.test/#t=1.abc')).toBeNull()
    expect(await decodeThemeLink('javascript:alert(1)#t=1.abc')).toBeNull()
  })

  it('refuses a payload over 64 KB before reading it', async () => {
    expect(await decodeThemePayload('1.' + 'A'.repeat(MAX_LINK_PAYLOAD))).toEqual({ ok: false, code: 'too-large' })
  })

  it('refuses to encode two themes of one kind', async () => {
    await expect(encodeThemePayload([dark, dark])).rejects.toThrow()
  })

  it('says the browser cannot read links when it has no DecompressionStream', async () => {
    vi.stubGlobal('DecompressionStream', undefined)
    expect(await decodeThemePayload(vectors.accepted[0].payload)).toEqual({ ok: false, code: 'browser' })
  })

  it('never requests the link', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await decodeThemeLink(await encodeThemeLink([dark], 'https://todo.example.com/theme'))
    expect(fetch).not.toHaveBeenCalled()
  })
})
