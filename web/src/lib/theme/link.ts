// Theme links (OpenSpec change theme-library, design D1, D2; theme-links "Theme
// link format"): one theme, or a light and a dark one, carried whole in a URL's
// fragment as `#t=1.<base64url of raw DEFLATE of the JSON array>`. The fragment is
// never sent in a request, and decoding is local: a theme link is never fetched.
// Pure and free of messages (errors are codes), so the theme kit ships it as is.
// Compression is the platform's own (CompressionStream, in browsers and Node 22).
import { fragmentParam } from './fragment'
import { MAX_THEME_BYTES, validateTheme, type ThemeDocument, type ThemeError } from './format'

/** The link version this app writes and reads. */
export const THEME_LINK_VERSION = 1
/** The longest payload read, in characters. */
export const MAX_LINK_PAYLOAD = 64 * 1024
/** The most decompressed JSON read, in bytes; decompression stops there. */
export const MAX_LINK_JSON = 40 * 1024

export type ThemeLinkError =
  | 'version' // not a link version this app reads (a newer OpenTodo wrote it)
  | 'incomplete' // not base64url, cut short, or not DEFLATE
  | 'too-large'
  | 'kinds' // not one theme or one light and one dark
  | 'browser' // this browser cannot decompress
  | 'document' // a document is refused: see `error` and `path`

export type ThemeLinkResult =
  | { ok: true; docs: ThemeDocument[] }
  | { ok: false; code: ThemeLinkError; error?: ThemeError; path?: string; index?: number }

const PAYLOAD = /^(\d+)\.([A-Za-z0-9_-]+)$/

function toBase64url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

const canCompress = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'

function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({ start(c) { c.enqueue(bytes); c.close() } })
}

/** The platform's (de)compression as a byte transform (the DOM types disagree on the buffer's type). */
const deflateRaw = (way: 'compress' | 'decompress') =>
  (way === 'compress' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw')) as unknown as TransformStream<Uint8Array, Uint8Array>

async function collect(stream: ReadableStream<Uint8Array>, cap = Infinity): Promise<Uint8Array | 'too-large'> {
  const reader = stream.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > cap) {
      await reader.cancel().catch(() => undefined)
      return 'too-large'
    }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

/** Whether these documents can travel in one link: one theme, or one light and one dark. */
export function linkableKinds(docs: readonly ThemeDocument[]): boolean {
  if (docs.length === 1) return true
  return docs.length === 2 && docs[0].kind !== docs[1].kind
}

/** The payload of a link holding these documents (`1.<base64url>`). */
export async function encodeThemePayload(docs: readonly ThemeDocument[]): Promise<string> {
  if (!linkableKinds(docs)) throw new Error('A theme link holds one theme, or one light and one dark theme.')
  if (!canCompress()) throw new Error('This browser cannot make theme links.')
  const json = new TextEncoder().encode(JSON.stringify(docs))
  const packed = await collect(streamOf(json).pipeThrough(deflateRaw('compress')))
  return `${THEME_LINK_VERSION}.${toBase64url(packed as Uint8Array)}`
}

/** A theme link: `base` (any address, its own fragment dropped) with `#t=<payload>`. */
export async function encodeThemeLink(docs: readonly ThemeDocument[], base: string): Promise<string> {
  return `${base.split('#')[0]}#t=${await encodeThemePayload(docs)}`
}

/** The `t` parameter of a text's fragment, when the text is one http(s) address that has one. */
export function themePayloadOf(text: string): string | null {
  const s = text.trim()
  if (!/^https?:\/\/\S+$/i.test(s)) return null
  let url: URL
  try {
    url = new URL(s)
  } catch {
    return null
  }
  return fragmentParam(url.hash, 't')
}

/** Reads a payload: the version, the compressed JSON (at most 40 KB), then each document as a theme file would be. */
export async function decodeThemePayload(payload: string): Promise<ThemeLinkResult> {
  if (payload.length > MAX_LINK_PAYLOAD) return { ok: false, code: 'too-large' }
  const m = PAYLOAD.exec(payload)
  if (!m) return { ok: false, code: /^\d+\./.test(payload) && !/^1\./.test(payload) ? 'version' : 'incomplete' }
  if (Number(m[1]) !== THEME_LINK_VERSION) return { ok: false, code: 'version' }
  if (!canCompress()) return { ok: false, code: 'browser' }
  const packed = fromBase64url(m[2])
  if (!packed) return { ok: false, code: 'incomplete' }
  let json: Uint8Array | 'too-large'
  try {
    json = await collect(streamOf(packed).pipeThrough(deflateRaw('decompress')), MAX_LINK_JSON)
  } catch {
    return { ok: false, code: 'incomplete' }
  }
  if (json === 'too-large') return { ok: false, code: 'too-large' }
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json))
  } catch {
    return { ok: false, code: 'incomplete' }
  }
  if (!Array.isArray(value) || value.length < 1 || value.length > 2) return { ok: false, code: 'kinds' }
  const docs: ThemeDocument[] = []
  for (let i = 0; i < value.length; i++) {
    if (new TextEncoder().encode(JSON.stringify(value[i])).length > MAX_THEME_BYTES) return { ok: false, code: 'document', error: 'size', path: '', index: i }
    const r = validateTheme(value[i])
    if (!r.ok) return { ok: false, code: 'document', error: r.error, path: r.path, index: i }
    docs.push(r.doc)
  }
  if (!linkableKinds(docs)) return { ok: false, code: 'kinds' }
  return { ok: true, docs }
}

/** Reads a theme link: any http(s) address whose fragment carries `t=`. Null when the text is not a theme link at all. */
export async function decodeThemeLink(text: string): Promise<ThemeLinkResult | null> {
  const payload = themePayloadOf(text)
  return payload === null ? null : decodeThemePayload(payload)
}
