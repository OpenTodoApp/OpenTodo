// Pure helpers shared by the background script and the options page. They mirror
// web/src/lib/share.ts (the app re-validates everything it receives anyway).

/** Selection longer than this is cut before it goes into the URL; the app keeps 16 KB. */
export const MAX_TEXT = 16 * 1024
/** Title longer than this is cut; the app keeps 500 characters. */
export const MAX_TITLE = 500

/**
 * `s` cut to at most `max` UTF-16 units without splitting a surrogate pair, as
 * web/src/lib/share.ts cuts a shared title and text.
 */
export function cut(s, max) {
  if (s.length <= max) return s
  const code = s.charCodeAt(max - 1)
  return s.slice(0, code >= 0xd800 && code <= 0xdbff ? max - 1 : max)
}

/**
 * The server's origin from what the user typed, or null when it is not an http(s)
 * URL. A bare host gets https://. Paths, queries and fragments are dropped.
 */
export function normalizeServer(input) {
  let s = String(input ?? '').trim()
  if (!s) return null
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`
  let u
  try {
    u = new URL(s)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  if (!u.hostname || u.username || u.password) return null
  return u.origin
}

/** True for page URLs worth sending (http and https only). */
export function isWebUrl(url) {
  try {
    const p = new URL(url).protocol
    return p === 'http:' || p === 'https:'
  } catch {
    return false
  }
}

/**
 * The capture screen URL on `server` for a page: /share?title=…&text=…&url=…
 * (and kind=note for Clip to note)
 * `files` is "1" when a screenshot follows by message, "denied" when it could
 * not be handed over (no access to the server's origin).
 */
export function buildShareUrl(server, page, files) {
  const origin = normalizeServer(server)
  if (!origin) throw new Error('invalid server URL')
  const q = new URLSearchParams()
  const title = cut(String(page?.title ?? ''), MAX_TITLE)
  const text = cut(String(page?.text ?? ''), MAX_TEXT)
  if (title) q.set('title', title)
  if (text) q.set('text', text)
  if (page?.url && isWebUrl(page.url)) q.set('url', page.url)
  if (files === '1' || files === 'denied') q.set('files', files)
  // Clip to note (OpenSpec change clip-to-note D3): the capture screen opens on Note.
  if (page?.kind === 'note') q.set('kind', 'note')
  const query = q.toString()
  return `${origin}/share${query ? `?${query}` : ''}`
}

/** Encode a pending capture for the options page's query string (first run). */
export function encodePending(page) {
  const q = new URLSearchParams()
  for (const k of ['title', 'text', 'url', 'kind']) if (page?.[k]) q.set(k, String(page[k]))
  return q.toString()
}

/** Read a pending capture back from the options page's query string, or null. */
export function decodePending(search) {
  const q = new URLSearchParams(search)
  const page = { title: q.get('title') ?? '', text: q.get('text') ?? '', url: q.get('url') ?? '', ...(q.get('kind') === 'note' ? { kind: 'note' } : {}) }
  return page.title || page.text || page.url ? page : null
}

/** The optional host permission pattern for the server, used to hand a screenshot to the popup. */
export function originPattern(server) {
  const origin = normalizeServer(server)
  if (!origin) throw new Error('invalid server URL')
  return `${origin}/*`
}

/** "Screenshot 2026-10-15 14.03.27.png" */
export function screenshotName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `Screenshot ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} ${p(now.getHours())}.${p(now.getMinutes())}.${p(now.getSeconds())}.png`
}

/** The message the capture popup accepts once (web/src/app/ShareCapture.tsx). */
export function filesMessage(dataUrl, name) {
  return { type: 'opentodo-files', files: [{ name, type: 'image/png', data: dataUrl }] }
}

/**
 * The page Firefox's sidebar shows (OpenSpec change extension-sidebar): the app on
 * the server, as a top-level page of the sidebar, or null with no valid server (the
 * packaged sidebar.html then asks for one).
 */
export function sidebarPanel(server) {
  const origin = normalizeServer(server)
  return origin ? `${origin}/` : null
}
