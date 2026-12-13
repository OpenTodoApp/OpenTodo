// A link attachment's fields (attachments "Link attachments"), shared by Attach →
// Add a link… (attachments.ts) and the links typed in quick add or a title
// (quick-add-links D2, D3), so both write the same attachment. No imports beyond
// types and the dependency-free app link grammar: ops.ts plans these in a new task's batch.
import type { Change } from './ops'
import { appLinkScheme } from './appLinkGrammar'

/** An http(s) address, or null. */
export function parseLink(text: string): URL | null {
  try {
    const u = new URL(text.trim())
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null
  } catch {
    return null
  }
}

/** A link attachment's address and default name (attachment-app-links): an http(s) URL named after its host, or a link to another app, kept as written and named after its scheme ("Obsidian"). */
export interface AttachmentLink { href: string; name: string }

/** What Attach → Add a link… accepts: an http(s) address or an app link (app-links' grammar), or null. */
export function parseAttachmentLink(text: string): AttachmentLink | null {
  const raw = text.trim()
  const u = parseLink(raw)
  if (u) return { href: u.href, name: u.hostname }
  const scheme = appLinkScheme(raw)
  return scheme ? { href: raw, name: scheme[0].toUpperCase() + scheme.slice(1) } : null
}

/** Longest attachment name (attachments.ts MAX_NAME). */
const MAX_NAME = 255

/** The change that creates a link attachment `id` on `parent`, named `name` or after the link (its host, or an app link's scheme). */
export function linkChange(id: string, parent: { task_id?: string; note_id?: string }, link: AttachmentLink, author: string, opts: { name?: string; commentId?: string | null; now?: number } = {}): Change {
  const name = (opts.name?.trim() || link.name).replace(/[/\\]/g, '_').replace(/[\u0000-\u001f]/g, '').trim() || 'file'
  return { entity: 'attachment', entityId: id, patch: {
    ...parent, author_id: author, comment_id: opts.commentId ?? null, name: name.slice(0, MAX_NAME),
    mime: 'text/uri-list', size: 0, sha256: '', url: link.href, encrypted: false, created_at: opts.now ?? Date.now(), uploaded_at: null, deleted_at: null,
  } }
}

/**
 * The link attachments of a new task, for the URLs a line named (quick-add-links D2):
 * each http(s) URL once, in order, except the task's origin and links it already has.
 */
export function linkChanges(taskId: string, urls: readonly string[] | undefined, author: string | null, opts: { origin?: string | null; existing?: readonly string[]; now?: number; id: () => string }): Change[] {
  if (!urls?.length || !author) return []
  const seen = new Set<string>(opts.existing ?? [])
  const now = opts.now ?? Date.now()
  const origin = opts.origin ? parseLink(opts.origin)?.href : undefined
  if (origin) seen.add(origin)
  const out: Change[] = []
  for (const raw of urls) {
    const u = parseLink(raw)
    if (!u || seen.has(u.href)) continue
    seen.add(u.href)
    // One millisecond apart, so the list shows them in the order typed (it sorts by created_at).
    out.push(linkChange(opts.id(), { task_id: taskId }, { href: u.href, name: u.hostname }, author, { now: now + out.length }))
  }
  return out
}
