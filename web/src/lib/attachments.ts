// Attachments on the client (OpenSpec `attachments`, design D3, D7). The metadata
// is an ordinary synced entity written with mutate(), so a file added offline is
// listed at once; its bytes wait in `attachmentBlobs` until the uploader sends
// them after a sync round, and the server says the file is stored by writing
// `uploaded_at`, which reaches every device through sync.
import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { api, isNetworkError } from './api'
import { fetchWithTimeout, transferTimeoutMs } from './http'
import { db, getMeta, setMeta, type AttachmentBlob } from './db'
import { mutateMany, type Change } from './ops'
import { platform } from './platform'
import { decryptFile, encryptFile } from './crypto'
import { currentKey, isEnabled, personalProjects, publishEncryption } from './e2ee'
import { currentUserId } from './sharing'
import { applyBatch } from './undo'
import type { Attachment, AttachmentLimits } from './types'
import { t } from './i18n'
import { sha256, uuid } from './ids'
import { safeUrl } from './share'
import { createSignal } from './store'
import { linkChange, parseAttachmentLink } from './linkAttachment'
import { isAppLink } from './appLinkGrammar'

/** The longest attachment name the server accepts. */
export const MAX_NAME = 255
const LIMITS_KEY = 'attachmentLimits'

/** Why a file could not be added; `message` is ready to show. */
export class AttachmentError extends Error {
  constructor(public code: 'disabled' | 'too_large' | 'quota' | 'signed_out' | 'invalid' | 'locked' | 'unsupported', message: string) {
    super(message)
  }
}

// ---- limits ----

/** The last known limits and usage, or null before the first `/me` with attachments. */
export function limits(): Promise<AttachmentLimits | null> {
  return getMeta<AttachmentLimits | null>(LIMITS_KEY, null)
}

/** Fetch `/me` and remember its attachment limits; offline keeps the last known ones. */
export async function refreshLimits(): Promise<AttachmentLimits | null> {
  try {
    const me = await api.me()
    if (me.attachments) {
      const old = await limits()
      // New limits may let a refused file through: try the waiting ones again.
      if (old && (old.enabled !== me.attachments.enabled || old.max_file_bytes !== me.attachments.max_file_bytes || old.quota_bytes !== me.attachments.quota_bytes)) retryWaiting = true
      await setMeta(LIMITS_KEY, me.attachments)
      return me.attachments
    }
  } catch {
    // Offline: the cached value stays.
  }
  return limits()
}

/** The cached limits for React (live, from this device's store); null until known. */
export function useAttachmentLimits(): AttachmentLimits | null {
  return useLiveQuery(() => limits(), [], null) ?? null
}

/** "1.5 MB", "820 KB", "12 bytes". */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} ${n === 1 ? 'byte' : 'bytes'}`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 10 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

// ---- adding ----

/** A file name the server accepts: no path separators, at most 255 characters, never empty. */
export function cleanName(name: string): string {
  const n = name.replace(/[/\\]/g, '_').replace(/[\u0000-\u001f]/g, '').trim()
  return (n || 'file').slice(0, MAX_NAME)
}

async function sha256Hex(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  // crypto.subtle exists only in secure contexts; plain-http LAN installs use
  // the same SHA-256 in plain JavaScript (issue #4).
  const digest = crypto.subtle ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)) : sha256(bytes)
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** One planned file: its ops and the bytes to keep for upload. */
/**
 * What an attachment belongs to (note-attachments D1): a task id, or
 * `note:<id>` for a standalone note. Ids never hold a colon.
 */
export type AttachParent = string
export const noteParent = (noteId: string): AttachParent => `note:${noteId}`
/** The standalone note of a parent key, or null for a task. */
export const parentNote = (parent: AttachParent): string | null => (parent.startsWith('note:') ? parent.slice(5) : null)
/** The parent key of an attachment row. */
export const parentOf = (a: Pick<Attachment, 'task_id' | 'note_id'>): AttachParent => (a.note_id ? noteParent(a.note_id) : a.task_id)
/** The fields that name a parent on a new row: a note's rows carry no task_id. */
export function parentFields(parent: AttachParent): { task_id?: string; note_id?: string } {
  const note = parentNote(parent)
  return note ? { note_id: note } : { task_id: parent }
}
/** The id an attachment's bytes are stored and encrypted under: its own, or the original's for a copy (D3). */
export const fileKeyOf = (a: Pick<Attachment, 'id' | 'file_id'>): string => a.file_id || a.id

export interface PlannedFile {
  change: Change
  blob: AttachmentBlob
}

/**
 * The checks a file passes before it is planned, with their messages: signed in,
 * attachments on, the per-file limit, and the quota with what already waits on the
 * device. Quick add runs them on paste (quick-add-files D2). Throws an AttachmentError.
 */
export async function checkFiles(files: readonly File[]): Promise<{ author: string; limits: AttachmentLimits | null }> {
  const author = await currentUserId()
  if (!author) throw new AttachmentError('signed_out', t('Sign in to add files.'))
  const l = await limits()
  if (l && !l.enabled) throw new AttachmentError('disabled', t('Attachments are turned off on this server.'))
  let room = l && l.quota_bytes > 0 ? l.quota_bytes - l.used_bytes - (await pendingBytes()) : Infinity
  for (const file of files) {
    if (l && file.size > l.max_file_bytes) {
      throw new AttachmentError('too_large', t('“{name}” is {size}; files may be at most {max} on this server.', { name: file.name, size: formatBytes(file.size), max: formatBytes(l.max_file_bytes) }))
    }
    if (file.size > room) throw new AttachmentError('quota', t('“{name}” would go over your {quota} of attachments.', { name: file.name, quota: formatBytes(l?.quota_bytes ?? 0) }))
    room -= file.size
  }
  return { author, limits: l }
}

/**
 * Plan the attachment rows for files (limit checks, digest) without writing
 * anything, so a caller can put them in one batch with its own changes (a
 * comment and its files, a shared task and its files).
 */
export async function planFiles(taskId: AttachParent, files: File[], opts: { commentId?: string | null; /** For a task in the same batch, not stored yet. */ projectId?: string | null } = {}): Promise<PlannedFile[]> {
  const { author, limits: l } = await checkFiles(files)
  // An encrypted account's personal tasks get encrypted files (design D8).
  const key = (await encryptsTask(taskId, opts.projectId)) ? await currentKey() : undefined
  if (key === null) throw new AttachmentError('locked', t('Unlock encryption on this device to add files.'))
  const out: PlannedFile[] = []
  // One millisecond apart, so the uploader keeps the order the files were picked in.
  const now = Date.now()
  for (const [i, file] of files.entries()) {
    const id = uuid()
    const name = cleanName(file.name)
    const stored = key ? await encryptFile(key, id, file) : file
    if (l && stored.size > l.max_file_bytes) {
      throw new AttachmentError('too_large', t('“{name}” is too large once encrypted; files may be at most {max} on this server.', { name: file.name, max: formatBytes(l.max_file_bytes) }))
    }
    const sha256 = await sha256Hex(stored)
    out.push({
      // task_id and author_id first: they place and authorize the row.
      change: { entity: 'attachment', entityId: id, patch: {
        ...parentFields(taskId), author_id: author, comment_id: opts.commentId ?? null, name, mime: file.type || 'application/octet-stream',
        size: stored.size, sha256, url: null, encrypted: !!key, created_at: now + i, uploaded_at: null, deleted_at: null,
      } },
      blob: { id, blob: stored, name, size: stored.size },
    })
  }
  return out
}

/**
 * Write planned files together with other changes in one batch. The bytes are
 * stored first, so a row never exists on this device without its file.
 */
export async function commitFiles(planned: PlannedFile[], before: Change[] = [], write: (changes: Change[]) => Promise<unknown> = mutateMany): Promise<string[]> {
  try {
    await db.attachmentBlobs.bulkPut(planned.map((p) => p.blob))
  } catch {
    // Safari's private browsing, for one, cannot keep files in IndexedDB.
    throw new AttachmentError('unsupported', t('This browser cannot keep files on the device (private browsing?), so they cannot be attached here.'))
  }
  try {
    await write([...before, ...planned.map((p) => p.change)])
  } catch (err) {
    await db.attachmentBlobs.bulkDelete(planned.map((p) => p.blob.id))
    throw err
  }
  requestUpload()
  return planned.map((p) => p.blob.id)
}

/**
 * New tasks' changes written with the files pasted into quick add (quick-add-files D1):
 * each input's `files` become attachments of its task (`ids` in input order) in the
 * same batch, written by the creator's own `write`.
 */
export async function withFiles(ids: readonly string[], inputs: readonly { files?: File[]; project_id?: string | null }[], changes: Change[], write: (changes: Change[]) => Promise<unknown>): Promise<void> {
  const planned: PlannedFile[] = []
  for (const [i, input] of inputs.entries()) {
    if (input.files?.length) planned.push(...(await planFiles(ids[i], input.files, { projectId: input.project_id ?? null })))
  }
  if (planned.length) await commitFiles(planned, changes, write)
  else await write(changes)
}

/** Attach files to a task (or one of the user's comments on it). Returns the new ids. */
export async function queueFiles(taskId: AttachParent, files: File[], opts: { commentId?: string | null } = {}): Promise<string[]> {
  return commitFiles(await planFiles(taskId, files, opts))
}

export { parseAttachmentLink }

/** Attach a link. Returns its id. */
export async function queueLink(taskId: AttachParent, url: string, name?: string, commentId?: string | null): Promise<string> {
  const link = parseAttachmentLink(url)
  if (!link) throw new AttachmentError('invalid', t('Links start with http:// or https://.'))
  const author = await currentUserId()
  if (!author) throw new AttachmentError('signed_out', t('Sign in to add links.'))
  const id = uuid()
  await mutateMany([linkChange(id, parentFields(taskId), link, author, { name, commentId })])
  return id
}

/** True when files on this task or note are encrypted: an encrypted account's personal one. */
async function encryptsTask(taskId: AttachParent, projectId?: string | null): Promise<boolean> {
  if (!(await isEnabled())) return false
  const note = parentNote(taskId)
  const project = projectId !== undefined ? projectId : note ? (await db.notes.get(note))?.project_id : (await db.tasks.get(taskId))?.project_id
  return (await personalProjects())(project)
}

async function pendingBytes(): Promise<number> {
  let n = 0
  await db.attachmentBlobs.each((b) => { n += b.size })
  return n
}

// ---- changing ----

/** Rename (author only; the server refuses anyone else). */
export async function renameAttachment(id: string, name: string): Promise<void> {
  const clean = cleanName(name)
  await mutateMany([{ entity: 'attachment', entityId: id, patch: { name: clean } }])
}

/**
 * Remove: a tombstone, undone by `restoreAttachment`. A file not uploaded yet is
 * never uploaded: its bytes stay only until the removal has synced (so an undo
 * right away still has them), then the uploader drops them. Returns the undo
 * entry's id for the undo toast.
 */
export async function removeAttachment(id: string, name?: string): Promise<string | null> {
  const entry = await applyBatch([{ entity: 'attachment', entityId: id, patch: { deleted_at: Date.now() } }], { source: 'bulk', label: name ? t('Removed “{name}”', { name }) : t('Attachment removed') })
  return entry?.id ?? null
}

/** Undo a removal (tests; the app undoes through the undo entry). @internal */
export async function restoreAttachment(id: string): Promise<void> {
  await mutateMany([{ entity: 'attachment', entityId: id, patch: { deleted_at: null } }])
  requestUpload()
}

// ---- reading ----

/** The content route of an attachment; `download` forces a download. */
export function contentUrl(id: string, download = false): string {
  return `/api/v1/attachments/${encodeURIComponent(id)}/content${download ? '?download=1' : ''}`
}

/** Where an attachment stands, for the list (design D7). */
export type AttachmentState = 'link' | 'available' | 'uploading' | 'waiting' | 'pending'

export function stateOf(a: Attachment, blob: AttachmentBlob | undefined): AttachmentState {
  if (a.url) return 'link'
  if (a.uploaded_at) return 'available'
  if (blob) return blob.reason ? 'waiting' : 'uploading'
  return 'pending'
}

/** Image types the app shows as thumbnails. */
export function isImage(mime: string): boolean {
  return /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(mime)
}

/**
 * The attachment a board card shows as its task's cover (OpenSpec change board-covers,
 * design D2, D3), or null: `choice` is the task's `cover` field, `rows` its attachments.
 * Candidates are the task's own image files, not removed and not on a comment; "none"
 * means no cover, and an id that names no candidate reads as "" (the first by creation).
 */
export function coverId(choice: string | undefined, rows: readonly Attachment[]): string | null {
  if (choice === 'none') return null
  const images = rows.filter((a) => !a.deleted_at && !a.url && !a.comment_id && !a.note_id && isImage(a.mime))
  if (images.length === 0) return null
  if (choice && images.some((a) => a.id === choice)) return choice
  return images.reduce((first, a) => (a.created_at < first.created_at || (a.created_at === first.created_at && a.id < first.id) ? a : first)).id
}

/** Audio types a note plays in place (voice-notes D3). */
export function isAudio(mime: string): boolean {
  return /^audio\/(webm|ogg|mp4|mpeg|aac|wav|x-wav|x-m4a)$/.test(mime)
}

/**
 * The address a link attachment may open in a tab: a decrypted link never passed the
 * server's URL check, so only http(s) opens so (attachment-client-hardening D3). An app
 * link opens through openAppLink instead, for the viewer's own list (attachment-app-links).
 */
export function linkHref(url: string): string | null {
  return safeUrl(url)
}

/**
 * The types the server shows in the browser (design D6); the rest download.
 * An audio or video subtype is one plain token, as the server requires: a list
 * such as "video/x,text/html" is read by browsers as its last entry.
 */
export function isInlineType(mime: string): boolean {
  return /^(image\/(png|jpeg|gif|webp|avif)|application\/pdf|text\/plain|(audio|video)\/[a-z0-9][a-z0-9.+-]*)$/.test(mime)
}

// ---- uploading ----

const progress = new Map<string, number>()
const progressChanged = createSignal()
let progressVersion = 0
function setProgress(id: string, fraction: number | null) {
  if (fraction === null) progress.delete(id)
  else progress.set(id, fraction)
  progressVersion++
  progressChanged.notify()
}

/** Upload progress of an attachment on this device (0–1), or null when it is not uploading. */
export function useUploadProgress(id: string): number | null {
  useSyncExternalStore(progressChanged.subscribe, () => progressVersion)
  return progress.get(id) ?? null
}

let running: Promise<void> | null = null
let again = false
/** Files the server refused are retried once per app start, after new limits, or on request. */
let retryWaiting = true

/** Try a refused file again (the "Try again" action). */
export async function retryUpload(id: string): Promise<void> {
  await db.attachmentBlobs.update(id, { reason: undefined })
  requestUpload()
}

/** Ask the uploader to run soon (after a local add or a restore). */
export function requestUpload(): void {
  uploadHook?.()
}
let uploadHook: (() => void) | null = null
/** The sync loop registers how to get an upload going (after its next round). */
export function onUploadRequest(fn: (() => void) | null): void {
  uploadHook = fn
}

/**
 * Send waiting files, oldest first, one at a time (design D3). Runs after a
 * successful sync round with an empty outbox, so the server already has the rows.
 * A 404 means the row has not reached the server yet: wait for the next round.
 */
export function runUploader(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        await uploadPass()
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

async function uploadPass(): Promise<void> {
  if (!platform.network.online()) return
  if ((await db.outbox.count()) > 0) return
  const blobs = await db.attachmentBlobs.toArray()
  if (blobs.length === 0) return
  const rows = new Map((await db.attachments.bulkGet(blobs.map((b) => b.id))).filter((r): r is Attachment => !!r).map((r) => [r.id, r]))
  const queue = blobs.filter((b) => rows.has(b.id)).sort((a, b) => rows.get(a.id)!.created_at - rows.get(b.id)!.created_at)
  // A blob without a row: the creation was refused or purged; nothing will want it.
  const orphans = blobs.filter((b) => !rows.has(b.id)).map((b) => b.id)
  if (orphans.length) await db.attachmentBlobs.bulkDelete(orphans)
  let uploaded = false
  const retry = retryWaiting
  retryWaiting = false
  for (const b of queue) {
    const row = rows.get(b.id)!
    if (b.reason && !retry && !row.deleted_at) continue
    if (row.deleted_at || row.uploaded_at) {
      await db.attachmentBlobs.delete(b.id)
      continue
    }
    let res
    try {
      setProgress(b.id, 0)
      // A copy shares the original's stored file (note-attachments D3): it sends no bytes.
      res = await api.uploadAttachment(b.id, row.file_id ? new Blob([]) : b.blob, (f) => setProgress(b.id, f))
    } catch (err) {
      if (isNetworkError(err)) return
      throw err
    } finally {
      setProgress(b.id, null)
    }
    if (res.status === 204 || res.status === 409) {
      // Stored (or stored already by an earlier try): the server's uploaded_at follows by sync.
      await db.attachmentBlobs.delete(b.id)
      uploaded = true
      continue
    }
    if (res.status === 404) return
    const reason = res.message ?? t('The server refused the file ({status}).', { status: res.status })
    if (res.status === 413 || res.status === 403 || res.status === 429 || res.status === 400 || res.status === 507) {
      await db.attachmentBlobs.update(b.id, { reason })
      if (res.status === 429 || res.status === 507) return
      continue
    }
    return
  }
  if (uploaded) void refreshLimits()
}

/** Live attachments per task (comment attachments included, a deleted comment's not), for the row paperclip. */
export async function attachmentCounts(): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const rows = await db.attachments.filter((a) => !a.deleted_at).toArray()
  const commentIds = [...new Set(rows.map((a) => a.comment_id).filter((c): c is string => !!c))]
  const deadComments = new Set((await db.comments.bulkGet(commentIds)).filter((c) => !c || c.deleted_at).map((c, i) => c?.id ?? commentIds[i]))
  for (const a of rows) if (!a.note_id && (!a.comment_id || !deadComments.has(a.comment_id))) out.set(a.task_id, (out.get(a.task_id) ?? 0) + 1)
  return out
}

/** A task's link as its row shows it (row-link): the address and the attachment's name. */
export interface RowLink { url: string; name: string }

/**
 * The first link attachment of each task, by `created_at` then id, for the row's
 * trailing group (row-link D1). Only a task's own links count (a comment's stay in
 * the comment), and only one the device would open: http(s) as it reads it after
 * any decryption (attachment-client-hardening D3), or an app link, which the row's
 * chip opens for the viewer's own list only (attachment-app-links).
 */
export function firstLinkOf(rows: readonly Attachment[]): Map<string, RowLink> {
  const out = new Map<string, Attachment>()
  for (const a of rows) {
    if (a.deleted_at || !a.url || a.note_id || a.comment_id || !a.task_id || (!linkHref(a.url) && !isAppLink(a.url))) continue
    const prev = out.get(a.task_id)
    if (!prev || a.created_at < prev.created_at || (a.created_at === prev.created_at && a.id < prev.id)) out.set(a.task_id, a)
  }
  return new Map([...out].map(([task, a]) => [task, { url: a.url as string, name: a.name }]))
}

/** Live first link per task (row-link), read by every row from one shared query. */
export async function rowLinks(): Promise<Map<string, RowLink>> {
  return firstLinkOf(await db.attachments.filter((a) => !a.deleted_at && !!a.url).toArray())
}

/** Live attachments per standalone note (note-attachments), for the paperclip in the notes list. */
export async function noteAttachmentCounts(): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  for (const a of await db.attachments.filter((x) => !x.deleted_at && !!x.note_id).toArray()) out.set(a.note_id as string, (out.get(a.note_id as string) ?? 0) + 1)
  return out
}

// ---- encryption migration of files (design D8) ----

const K_FILE_MIGRATION = 'e2ee.fileMigration'
export type FileMigrationMode = 'encrypt' | 'decrypt'

/** Personal file attachments of this account still in the other form, oldest first. */
async function filesToMigrate(mode: FileMigrationMode): Promise<Attachment[]> {
  const me = await currentUserId()
  const personal = await personalProjects()
  const rows = await db.attachments.filter((a) => !a.deleted_at && !a.url && a.author_id === me && a.encrypted !== (mode === 'encrypt')).toArray()
  const out: Attachment[] = []
  for (const a of rows) {
    const owner = a.note_id ? await db.notes.get(a.note_id) : await db.tasks.get(a.task_id)
    if (owner && !owner.deleted_at && personal(owner.project_id)) out.push(a)
  }
  return out.sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1))
}

/** Thrown when the file phase cannot go on now (offline, server error); it resumes later. */
export class FileMigrationPaused extends Error {}

async function storedBytes(a: Attachment): Promise<Blob> {
  const local = await db.attachmentBlobs.get(a.id)
  if (local) return local.blob
  if (!a.uploaded_at) throw new FileMigrationPaused('a file is still uploading from another device')
  let res: Response
  try {
    res = await fetchWithTimeout(contentUrl(a.id), { credentials: 'same-origin', timeoutMs: transferTimeoutMs() })
  } catch {
    throw new FileMigrationPaused('offline')
  }
  if (res.status === 404) return new Blob([]) // missing on the server: nothing to carry over
  if (!res.ok) throw new FileMigrationPaused(`the server answered ${res.status}`)
  return res.blob()
}

/**
 * Re-upload every personal file in the new form (enable: encrypted; disable:
 * decrypted): a new attachment with the same task, comment, name and creation
 * time replaces the old one in one batch, so other devices see one change per
 * file. The rows themselves are the checkpoint, so a stopped run resumes.
 */
let fileMigration: Promise<void> | null = null
export function runFileMigration(mode: FileMigrationMode): Promise<void> {
  // One run at a time: the panel and the resume after a sync must not both copy a file.
  fileMigration ??= migrateFiles(mode).finally(() => { fileMigration = null })
  return fileMigration
}

async function migrateFiles(mode: FileMigrationMode): Promise<void> {
  await setMeta(K_FILE_MIGRATION, mode)
  const key = await currentKey()
  if (!key) throw new AttachmentError('locked', t('Unlock encryption on this device first.'))
  const list = await filesToMigrate(mode)
  const total = list.length
  let done = 0
  const progress = () => publishEncryption({ migration: total ? { mode, done, total, files: true } : null })
  progress()
  try {
    for (const a of list) {
      const bytes = await storedBytes(a)
      const id = uuid()
      const plain = a.encrypted ? (bytes.size ? await decryptFile(key, fileKeyOf(a), bytes, a.mime) : bytes) : bytes
      const stored = mode === 'encrypt' ? await encryptFile(key, id, plain) : plain
      await db.attachmentBlobs.put({ id, blob: stored, name: a.name, size: stored.size })
      await mutateMany([
        { entity: 'attachment', entityId: id, patch: {
          ...parentFields(parentOf(a)), author_id: a.author_id, comment_id: a.comment_id, name: a.name, mime: a.mime, size: stored.size,
          sha256: await sha256Hex(stored), url: null, encrypted: mode === 'encrypt', created_at: a.created_at, uploaded_at: null, deleted_at: null,
        } },
        { entity: 'attachment', entityId: a.id, patch: { deleted_at: Date.now() } },
      ])
      done++
      progress()
    }
  } finally {
    publishEncryption({ migration: null })
  }
  await db.meta.delete(K_FILE_MIGRATION)
  requestUpload()
}

/** Resume a file phase that a reload or the network stopped (called after a sync round). */
export async function resumeFileMigration(): Promise<void> {
  const mode = await getMeta<FileMigrationMode | null>(K_FILE_MIGRATION, null)
  if (!mode || !platform.network.online()) return
  try {
    await runFileMigration(mode)
  } catch (err) {
    if (!(err instanceof FileMigrationPaused)) throw err
  }
}

/**
 * Wait until every file waiting on this device is stored on the server (for
 * disabling: the key record goes only after the last decrypted file is
 * confirmed). Resolves false when it did not happen within `ms`.
 */
export async function waitForUploads(ms = 120_000): Promise<boolean> {
  const until = performance.now() + ms
  for (;;) {
    await runUploader()
    const left = await db.attachmentBlobs.filter((b) => !b.reason).count()
    if (left === 0) return true
    if (performance.now() > until || !platform.network.online()) return false
    requestUpload()
    await new Promise((r) => setTimeout(r, 1000))
  }
}
