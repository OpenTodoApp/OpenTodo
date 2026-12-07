import Dexie from 'dexie'
import { t } from './i18n'
// Mergeable document fields (OpenSpec change `collaborative-rich-text`) and the
// lazy loader for the code that understands them. This module stays tiny and
// dependency-free so the initial bundle does not carry Yjs: lib/richtext.ts (and
// the editor) are fetched the first time a document is applied, written or opened.

/** Document field -> the plain-text field that holds its Markdown projection. */
export const DOC_FIELDS: Record<string, string> = { 'task.notes_doc': 'description', 'project.notes_doc': 'description', 'note.notes_doc': 'description' }

/** Entities that carry a mergeable note (notes_doc with its description projection). */
export const NOTE_ENTITIES: ReadonlySet<string> = new Set(Object.keys(DOC_FIELDS).map((k) => k.split('.')[0]))

/** Envelope length cap; identical to MaxDocBytes in internal/sync/limits.go. */
export const MAX_DOC_CHARS = 256 * 1024

/**
 * The cap for an account with end-to-end encryption (OpenSpec e2ee): the
 * ciphertext "enc:v2:" + base64url(stamp || nonce || ciphertext || tag) of the envelope (v1 is 8 bytes shorter)
 * must still fit MAX_DOC_CHARS.
 */
export const MAX_DOC_CHARS_ENCRYPTED = Math.floor(((MAX_DOC_CHARS - 'enc:v2:'.length) * 3) / 4) - 28 - 8 - 64

/** The value cap of an ordinary string field such as the `description` projection (MaxValueBytes, JSON-encoded). */
export const MAX_TEXT_VALUE = 64 * 1024

const utf8 = new TextEncoder()

/** The size the server measures a string value by: its JSON encoding in UTF-8 bytes (MaxValueBytes). */
export function textValueBytes(s: string): number {
  return utf8.encode(JSON.stringify(s)).length
}

/** Whether a string value, such as a note's projection, fits MAX_TEXT_VALUE. */
export function fitsTextValue(s: string): boolean {
  return textValueBytes(s) <= MAX_TEXT_VALUE
}

export function isDocField(entity: string, field: string): boolean {
  return `${entity}.${field}` in DOC_FIELDS
}

/** Thrown by mutate() when a document would exceed MAX_DOC_CHARS; nothing is written. */
export class DocTooLargeError extends Error {
  constructor(public size: number, public limit = MAX_DOC_CHARS) {
    super(t('This note is too large to save ({size} KB of {limit} KB). Remove some text.', { size: Math.ceil(size / 1024), limit: Math.floor(limit / 1024) }))
    this.name = 'DocTooLargeError'
  }
}

export type RichText = typeof import('./richtext')

let loaded: RichText | null = null
let loading: Promise<RichText> | null = null
let importer: () => Promise<RichText> = () => import('./richtext')

/**
 * Load lib/richtext.ts (and Yjs) once; later calls resolve immediately. The
 * first load is a network fetch: awaited inside a Dexie transaction (the
 * encryption migration wraps each batch of mutateMany in one) it would let
 * IndexedDB auto-commit that transaction, and the next write would fail with
 * "Transaction has already completed" (issue #96). Dexie.waitFor keeps the
 * transaction alive until the module is here.
 */
export function loadRichText(): Promise<RichText> {
  if (loaded) return Promise.resolve(loaded)
  if (!loading) {
    loading = importer().then((m) => (loaded = m))
    loading.catch(() => (loading = null))
  }
  return Dexie.currentTransaction ? Dexie.waitFor(loading) : loading
}

/**
 * Forget the loaded module, as a fresh page load would, and optionally stand in
 * for the network fetch that brings it (tests only).
 * @internal
 */
export function resetRichTextForTests(load?: () => Promise<RichText>): void {
  loaded = null
  loading = null
  importer = load ?? (() => import('./richtext'))
}
