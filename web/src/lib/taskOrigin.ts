// A task's origin (OpenSpec change task-origin): recognition of issue links and
// the small readers the row chip, the panel, the filter and the palette share.
//
// The recognition table is the TypeScript twin of internal/origin (Go); both
// run the shared vectors in internal/origin/testdata/origin_vectors.json, so a
// URL captured on a phone, through the CLI or by an assistant yields the same
// origin. Nothing here makes a request: only the URL's host and path are read.
// (lib/origin.ts is unrelated: it explains a refusal for the page's own host.)
import type { Origin, Task } from './types'
import { appLinkScheme, isAppLink } from './appLinkGrammar'

export const MAX_ORIGIN_URL = 2048
export const MAX_ORIGIN_TITLE = 500

/** Host-exact, path-anchored rules (design D3); keep in step with internal/origin/recognize.go. */
const RULES: { host: (h: string) => boolean; path: RegExp; origin: (m: RegExpExecArray) => { provider: string; id: string } }[] = [
  {
    host: (h) => h === 'github.com',
    path: /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(issues|pull)\/([1-9][0-9]{0,9})(?:\/.*)?$/,
    origin: (m) => ({ provider: 'github', id: `${m[1]}/${m[2]}#${m[4]}` }),
  },
  {
    host: (h) => h === 'gitlab.com',
    path: /^\/((?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+)\/-\/(issues|merge_requests)\/([1-9][0-9]{0,9})(?:\/.*)?$/,
    origin: (m) => ({ provider: 'gitlab', id: `${m[1]}${m[2] === 'merge_requests' ? '!' : '#'}${m[3]}` }),
  },
  {
    host: (h) => /^[a-z0-9][a-z0-9-]*\.atlassian\.net$/.test(h),
    path: /^\/browse\/([A-Za-z][A-Za-z0-9_]*-[1-9][0-9]{0,9})\/?$/,
    origin: (m) => ({ provider: 'jira', id: m[1].toUpperCase() }),
  },
  {
    host: (h) => h === 'linear.app',
    path: /^\/([A-Za-z0-9_-]+)\/issue\/([A-Za-z][A-Za-z0-9]*-[1-9][0-9]{0,9})(?:\/.*)?$/,
    origin: (m) => ({ provider: 'linear', id: m[2].toUpperCase() }),
  },
]

/** The parsed URL when `raw` is an http(s) URL with a host of at most MAX_ORIGIN_URL bytes. */
export function httpURL(raw: string): URL | null {
  if (!raw || new TextEncoder().encode(raw).length > MAX_ORIGIN_URL) return null
  // "scheme://host" spelled out, as Go's url.Parse needs it: the browser parser
  // would also read "https:///x" or "https:x" as having a host.
  if (!/^https?:\/\/[^/\\]/i.test(raw)) return null
  try {
    const u = new URL(raw)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? u : null
  } catch {
    return null
  }
}

/** Cut a shared title to the origin's limit, as the capture screen cuts the task title. */
export function cutOriginTitle(title: string | undefined): string {
  const chars = Array.from((title ?? '').trim())
  return chars.length > MAX_ORIGIN_TITLE ? chars.slice(0, MAX_ORIGIN_TITLE).join('').trim() : chars.join('')
}

/**
 * The origin of a task made from `url`: the recognised issue
 * `{kind: "issue", provider, id, url}`, else `{kind: "url", url}`, with `title`
 * when one is given. Null for anything that is not an http(s) URL.
 */
export function originFromUrl(url: string, title?: string): Origin | null {
  const raw = url.trim()
  const u = httpURL(raw)
  if (!u) return null
  let origin: Origin = { kind: 'url', url: raw }
  const host = u.hostname.toLowerCase()
  for (const rule of RULES) {
    if (!rule.host(host)) continue
    const m = rule.path.exec(u.pathname)
    if (m) origin = { kind: 'issue', ...rule.origin(m), url: raw }
    break
  }
  const t = cutOriginTitle(title)
  if (t) origin.title = t
  return origin
}

/** The task's origin when it is a readable object; null when unset, undecryptable or from an older row. */
export function originOf(task: Pick<Task, 'origin'> | null | undefined): Origin | null {
  const o = task?.origin
  return o && typeof o === 'object' && typeof o.kind === 'string' ? o : null
}

/**
 * An import's origin without a link ("Imported from Todoist") opens nothing and is
 * rarely read: the task panel shows it at its foot, not beside the project
 * (import-origin-quiet D1). An origin with a link keeps its place.
 */
export function originAtFoot(origin: Origin | null): boolean {
  return !!origin && origin.kind === 'import' && !origin.url
}

/** The URL's host without "www.", or "" when there is none or it is a link into another app. */
export function originHost(origin: Origin): string {
  if (!origin.url || isAppLink(origin.url)) return ''
  try {
    return new URL(origin.url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

// Obsidian note links (OpenSpec change obsidian-origin, design D2): the one
// origin URL that is not http(s), `obsidian://open?vault=<vault>&file=<note>` in
// exactly that shape. Every other Obsidian action can write or run something and
// `path=` opens any file, so they are refused. The TypeScript twin of
// internal/origin/obsidian.go; both run the "obsidian" vectors.
const OBSIDIAN_PREFIX = 'obsidian://open?'
export const MAX_OBSIDIAN_VAULT = 255
export const MAX_OBSIDIAN_FILE = 1024
/** Characters a query value may hold unencoded; '+', '&', '=', '#', '?' and spaces must be percent-encoded. */
const VALUE_CHARS = /^[A-Za-z0-9\-._~!$'()*,;:@/%]*$/

/** A parsed Obsidian note link: the vault's name and the note as the link names it. */
export interface ObsidianLink {
  vault: string
  file: string
}

function decodeObsidianValue(raw: string): string | null {
  if (!VALUE_CHARS.test(raw)) return null
  let s: string
  try {
    s = decodeURIComponent(raw)
  } catch {
    return null
  }
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0
    if (c < 0x20 || (c >= 0x7f && c < 0xa0)) return null
  }
  return s
}

/**
 * The vault and note of an Obsidian note link of the one accepted shape (design
 * D2): `obsidian://open?` then exactly `vault` (1–255 characters) and `file`
 * (1–1024, not starting with "/") once each, at most 2048 bytes. Null otherwise.
 * The shells run the same check before handing a link to the system.
 */
export function obsidianLink(raw: string): ObsidianLink | null {
  if (!raw.startsWith(OBSIDIAN_PREFIX) || new TextEncoder().encode(raw).length > MAX_ORIGIN_URL) return null
  const parts = raw.slice(OBSIDIAN_PREFIX.length).split('&')
  if (parts.length !== 2) return null
  const out: Partial<ObsidianLink> = {}
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq < 0) return null
    const name = part.slice(0, eq)
    if (name !== 'vault' && name !== 'file') return null
    if (out[name] !== undefined) return null
    const value = decodeObsidianValue(part.slice(eq + 1))
    if (value === null) return null
    const n = Array.from(value).length
    if (n < 1 || n > (name === 'vault' ? MAX_OBSIDIAN_VAULT : MAX_OBSIDIAN_FILE)) return null
    if (name === 'file' && value.startsWith('/')) return null
    out[name] = value
  }
  return out.vault !== undefined && out.file !== undefined ? { vault: out.vault, file: out.file } : null
}

function obsidianPath(file: string): string {
  const last = file.slice(file.lastIndexOf('/') + 1)
  return last.lastIndexOf('.') > 0 ? file : `${file}.md`
}

/** The note's vault-relative path a link opens: its file, with ".md" when the last segment has no extension. */
export function obsidianNotePath(link: ObsidianLink): string {
  return obsidianPath(link.file)
}

/**
 * The path of the note a link opens at a heading or block (obsidian-anchors): the
 * file before its first "#", when that and the anchor are both non-empty; null
 * otherwise. A note whose name has a "#" keeps its whole file as the path.
 */
export function obsidianAnchoredPath(link: ObsidianLink): string | null {
  const at = link.file.indexOf('#')
  return at > 0 && at < link.file.length - 1 ? obsidianPath(link.file.slice(0, at)) : null
}

/**
 * The link of an `obsidian` origin when `url` is a valid note link to the note
 * `id` names (design D2), so a crafted origin cannot show one note and open
 * another. Checked on the device after decryption: the server never saw an
 * encrypted origin.
 */
export function obsidianURL(url: string | undefined, id: string | undefined): ObsidianLink | null {
  const link = url ? obsidianLink(url) : null
  if (!link || !id) return null
  return id === obsidianNotePath(link) || id === `${link.file}.md` || id === obsidianAnchoredPath(link) ? link : null
}

/** The last segment of a vault-relative path without ".md". */
export function obsidianNoteName(id: string): string {
  return id.slice(id.lastIndexOf('/') + 1).replace(/\.md$/, '')
}

/**
 * The short text a chip shows: an Obsidian note reads as its title, else its
 * name (obsidian-origin D5); a message open in a web mail client (an email
 * origin with a URL and a provider) reads as the provider, "Gmail" or "Outlook"
 * (extension-v2); an imported origin reads as the app it came from, "Todoist",
 * never its id, the importer's duplicate-detection key (GitHub issue 945); else the
 * external id, else the URL's host. An email origin without a link has no readable
 * label (its id is a Message-ID): callers show "Email".
 */
export function originLabel(origin: Origin): string {
  if (origin.kind === 'import') return importApp(origin.provider)
  if (origin.kind === 'obsidian') return origin.title || obsidianNoteName(origin.id ?? '')
  // A request form reads as its name (desk-forms D5).
  if (origin.kind === 'form' && origin.title) return origin.title
  // A note of this app reads as its title, never its id (note-tasks D2).
  if (origin.kind === 'note') return origin.title || 'Note'
  if (origin.kind === 'email') return origin.url && origin.provider ? origin.provider.charAt(0).toUpperCase() + origin.provider.slice(1) : ''
  if (origin.id) return origin.id
  // A link into another app reads as its app's scheme, "Zotero" (app-links D5).
  const scheme = origin.url ? appLinkScheme(origin.url) : null
  return scheme ? scheme.charAt(0).toUpperCase() + scheme.slice(1) : originHost(origin)
}

/**
 * The apps an importer profile writes as an imported origin's provider; the twin of
 * `importApps` in internal/origin/origin.go, pinned by the shared label vectors.
 */
const IMPORT_APPS: Readonly<Record<string, string>> = {
  'anydo': 'Any.do',
  'apple-reminders': 'Apple Reminders',
  'asana': 'Asana',
  'google-tasks': 'Google Tasks',
  'ics': 'iCalendar',
  'loop': 'Loop Habit Tracker',
  'microsoft-todo': 'Microsoft To Do',
  'notion': 'Notion',
  'omnifocus': 'OmniFocus',
  'silverbullet': 'SilverBullet',
  'super-productivity': 'Super Productivity',
  'things': 'Things',
  'ticktick': 'TickTick',
  'todoist': 'Todoist',
  'trello': 'Trello',
  'tududi': 'Tududi',
  'vikunja': 'Vikunja',
}

/** The name of the app an imported origin's provider names, the provider itself when unknown, "" without one. */
export function importApp(provider: string | undefined): string {
  if (!provider) return ''
  return Object.hasOwn(IMPORT_APPS, provider) ? IMPORT_APPS[provider] : provider
}

/**
 * The origin a row or a card shows (row-title-first-on-phones, GitHub issue 844): an
 * imported origin's id is the source app's own key, not something to read, so an
 * import shows there only when it has a link, as its icon; the task's details keep it.
 */
export function rowOrigin(origin: Origin | null): Origin | null {
  return origin?.kind === 'import' && !origin.url ? null : origin
}

/** Where a valid Obsidian note lives, for its tooltip "Open in Obsidian: <vault> › <path>"; null for any other origin. */
export function obsidianPlace(origin: Origin): { vault: string; path: string } | null {
  const link = origin.kind === 'obsidian' ? obsidianURL(origin.url, origin.id) : null
  return link ? { vault: link.vault, path: origin.id ?? '' } : null
}

/** The icon for an origin's kind, from the app's icon set. */
export function originIcon(origin: Origin): 'link' | 'at-sign' | 'download' | 'notebook-pen' {
  if (origin.kind === 'obsidian' || origin.kind === 'note') return 'notebook-pen'
  return origin.kind === 'email' ? 'at-sign' : origin.kind === 'import' ? 'download' : 'link'
}

/** Whether `value` names the origin's provider, or its kind when it has none (the `origin:` filter term). */
export function originMatches(origin: Origin | null, value: string): boolean {
  if (!origin) return false
  return (origin.provider ?? origin.kind).toLowerCase() === value.toLowerCase()
}
