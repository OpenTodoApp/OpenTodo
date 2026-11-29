// Importing an OpenTodo export into an encrypted account (OpenSpec change
// encrypted-reimport): structure on the server, content on this device.
//
// splitOwnExport (design D1) takes every content value out of the file before
// anything is uploaded; it is an allow-list, so a field it does not know never
// leaves the device. The server imports the structure and lists what it wrote
// (GET /api/v1/import/jobs/{id}/items). writeImportContent (D4) then writes the
// values kept from the file through mutateMany, the normal write path, so
// prepareOutgoing seals each one at upload with its own op's timestamp. Only
// values read from the person's file are written, only to items the job created
// or updated, and only to the id the file names: the server's list can narrow
// what is written, never point the text elsewhere. Until then the values wait
// in this device's meta table (D5), which already holds plaintext like every
// local table and is cleared at sign-out.
import { api } from './api'
import { isEnvelope } from './crypto'
import { getMeta, setMeta, tableOf } from './db'
import { contentToString, isContentField } from './e2eeEnvelope'
import { mutateMany, readField, type Change } from './ops'
import { OP_DEFAULTS } from '../generated/opSchema'
import type { Entity, ImportItem, ImportOptions } from './types'

/** The collections the importer reads (internal/importer/profile_opentodo.go), with their kinds. */
const IMPORTED: Readonly<Record<string, Entity>> = {
  labels: 'label', places: 'place', projects: 'project', sections: 'section', fields: 'field', tasks: 'task', notes: 'note',
  comments: 'comment', reminders: 'reminder', views: 'view', rules: 'rule', themes: 'theme', objectives: 'objective', memory: 'memory',
  user_prefs: 'user_prefs', review: 'review', project_prefs: 'project_prefs', attachments: 'attachment', time_entries: 'time_entry',
}

/** Top-level keys of the export that are structure, not content. */
const TOP_LEVEL = ['format', 'version', 'exportedAt', 'userId', 'template'] as const
/** Workspace names are plaintext by design (e2ee: server data, like members). */
const WORKSPACE_KEYS = ['id', 'name', 'icon', 'color', 'default'] as const

type Row = Record<string, unknown>

/** One content value kept from the file, for the entity and field the file names. */
export interface ContentValue {
  entity: Entity
  id: string
  field: string
  value: unknown
}

/** Rows left out whole: their text can't be written after the server creates them (design D2). */
export interface LeftOut {
  routines: number
  attachments: number
  guestReplies: number
}

export interface SplitExport {
  /** What is uploaded: the export without any content value. */
  structure: Record<string, unknown>
  /** What this device writes once the job is done. */
  values: ContentValue[]
  left: LeftOut
  /** A row's title or name from the file, by id, for the preview (the server's rows carry none). */
  titles: Record<string, string>
}

/** A value that may hold the person's text: a string other than "" and an envelope, at any depth. */
function carriesText(v: unknown): boolean {
  if (typeof v === 'string') return v !== '' && !isEnvelope(v)
  if (Array.isArray(v)) return v.some(carriesText)
  if (v && typeof v === 'object') return Object.values(v).some(carriesText)
  return false
}

/** A content value as its field stores it: a choice field's options as one string, one per line. */
function stored(entity: Entity, field: string, v: unknown): unknown {
  return entity === 'field' && field === 'options' && Array.isArray(v) ? v.filter((o) => typeof o === 'string').join('\n') : v
}

/** Whether a parsed JSON document is an OpenTodo export. */
export function isOwnExport(doc: unknown): doc is Record<string, unknown> {
  return !!doc && typeof doc === 'object' && !Array.isArray(doc) && (doc as Row).format === 'opentodo-export'
}

/** The parsed export in a file, or null when the file is not an OpenTodo JSON export. */
export async function readOwnExport(file: Blob): Promise<Record<string, unknown> | null> {
  if (file.size === 0) return null
  const head = new Uint8Array(await file.slice(0, 1).arrayBuffer())[0]
  if (head !== 0x7b && head !== 0xef && head !== 0x20 && head !== 0x0a && head !== 0x0d && head !== 0x09) return null // not "{" (a ZIP, a database)
  try {
    const doc: unknown = JSON.parse((await file.text()).replace(/^﻿/, ''))
    return isOwnExport(doc) ? doc : null
  } catch {
    return null
  }
}

/**
 * The export split into what is uploaded and what this device keeps (design
 * D1). Each row keeps its id and the fields its kind declares that are not
 * content; a content value stays only when it is null, empty or already an
 * envelope. Routines, attachments and guest replies are left out whole and
 * counted. The input is not changed.
 */
export function splitOwnExport(doc: Record<string, unknown>): SplitExport {
  const structure: Record<string, unknown> = {}
  for (const k of TOP_LEVEL) if (k in doc) structure[k] = doc[k]
  if (Array.isArray(doc.workspaces)) {
    structure.workspaces = (doc.workspaces as unknown[]).filter((w) => w && typeof w === 'object').map((w) =>
      Object.fromEntries(WORKSPACE_KEYS.filter((k) => k in (w as Row)).map((k) => [k, (w as Row)[k]])))
  }
  const values: ContentValue[] = []
  const left: LeftOut = { routines: 0, attachments: 0, guestReplies: 0 }
  const titles: Record<string, string> = {}
  for (const [key, entity] of Object.entries(IMPORTED)) {
    const list = doc[key]
    if (!Array.isArray(list)) continue
    const declared = (OP_DEFAULTS as Partial<Record<Entity, Record<string, unknown>>>)[entity] ?? {}
    const rows: Row[] = []
    for (const row of list as unknown[]) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      const r = row as Row
      if (entity === 'rule') { left.routines++; continue }
      if (entity === 'attachment') { left.attachments++; continue }
      if (entity === 'comment' && (r.guest_name != null || r.page_id != null)) { left.guestReplies++; continue }
      const id = typeof r.id === 'string' ? r.id : ''
      const keep = (field: string, value: unknown) => { if (id) values.push({ entity, id, field, value: stored(entity, field, value) }) }
      const out: Row = {}
      for (const [field, value] of Object.entries(r)) {
        if (field === 'id') {
          out.id = value
        } else if (entity === 'task' && field === 'fields' && value && typeof value === 'object' && !Array.isArray(value)) {
          // Custom field values: text is content, numbers and checkboxes are not.
          const kept: Row = {}
          for (const [fid, v] of Object.entries(value as Row)) {
            if (carriesText(v)) keep(`fields.${fid}`, v)
            else kept[fid] = v
          }
          out.fields = kept
        } else if (field === 'appends' && Array.isArray(value) && isContentField(entity, 'appends.x')) {
          const kept: unknown[] = []
          for (const a of value as unknown[]) {
            const entry = a as Row | null
            if (entry && typeof entry === 'object' && typeof entry.id === 'string' && carriesText(entry.text)) keep(`appends.${entry.id}`, entry.text)
            else if (entry && typeof entry === 'object' && !carriesText(entry.text)) kept.push(entry)
          }
          out.appends = kept
        } else if (!(field in declared)) {
          // Not a field of the kind: an annotation of the export, which might carry text.
          continue
        } else if (isContentField(entity, field)) {
          if (carriesText(value)) keep(field, value)
          else out[field] = stored(entity, field, value)
        } else {
          out[field] = value
        }
      }
      for (const f of ['title', 'name', 'text']) {
        const v = r[f]
        if (id && isContentField(entity, f) && typeof v === 'string' && carriesText(v)) { titles[id] = v; break }
      }
      rows.push(out)
    }
    structure[key] = rows
  }
  return { structure, values, left, titles }
}

/** The file to upload for an encrypted account: the structure of an own JSON export, or null for any other file. */
export async function deviceUpload(file: File): Promise<{ file: File; split: SplitExport } | null> {
  const doc = await readOwnExport(file)
  if (!doc) return null
  const split = splitOwnExport(doc)
  return { file: new File([JSON.stringify(split.structure)], file.name, { type: 'application/json' }), split }
}

/** What the Import screen uploads: the file as chosen, or for an encrypted account's own JSON export its structure with `content: "device"`. */
export interface PreparedImport {
  file: File
  options: ImportOptions
  /** Set when this device writes the content (encrypted account, own JSON export). */
  split: SplitExport | null
}

export async function prepareImport(file: File, options: ImportOptions, encrypted: boolean): Promise<PreparedImport> {
  const device = encrypted ? await deviceUpload(file) : null
  if (!device) return { file, options, split: null }
  return { file: device.file, options: { ...options, format: 'opentodo', content: 'device' }, split: device.split }
}

// ---- the content phase (design D4, D5, D6) ----

const META_KEY = 'importContent'

/** Content of a job still to be written on this device. */
export interface Pending {
  jobId: string
  values: ContentValue[]
  /** Values not written so far: the job did not write their item, or the item was not the one the file names. */
  notImported: number
  /** Values that could not be written (too large once encrypted). */
  failed: number
}

type PendingMap = Record<string, Pending>

const readPending = () => getMeta<PendingMap>(META_KEY, {})

async function putPending(p: Pending | null, jobId: string): Promise<void> {
  const all = { ...(await readPending()) }
  if (p) all[jobId] = p
  else delete all[jobId]
  await setMeta(META_KEY, all)
}

/** Keeps a started job's content on this device until it is written. */
export async function savePending(jobId: string, values: ContentValue[]): Promise<void> {
  await putPending({ jobId, values, notImported: 0, failed: 0 }, jobId)
}

/** The jobs whose content waits on this device. */
export async function pendingJobs(): Promise<Pending[]> {
  return Object.values(await readPending())
}

/** Forgets a job's content (the job was undone). */
export async function discardPending(jobId: string): Promise<void> {
  await putPending(null, jobId)
}

export interface ContentResult {
  /** done: every value written or counted; waiting: rows still to arrive by sync; running: the job still runs; undone: discarded; none: nothing pending. */
  state: 'done' | 'waiting' | 'running' | 'undone' | 'none'
  written: number
  notImported: number
  failed: number
  /** Values waiting for their rows. */
  waiting: number
}

const CHUNK = 200

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/**
 * Writes the content of one job that waits on this device (design D4). The job
 * must have finished (done or failed); an undone job's content is discarded.
 * A value is written only to an item the job created or updated, of the
 * value's kind, whose id is the id the file names, and only once this device
 * holds the item's row, so its project decides as usual whether the value is
 * sealed. An updated item gets only the values that differ from this device's.
 */
export async function writeImportContent(jobId: string): Promise<ContentResult> {
  const result: ContentResult = { state: 'none', written: 0, notImported: 0, failed: 0, waiting: 0 }
  const pending = (await readPending())[jobId]
  if (!pending) return result
  result.notImported = pending.notImported
  result.failed = pending.failed
  const { job } = await api.getImportJob(jobId)
  if (job.status === 'undone') {
    await discardPending(jobId)
    return { ...result, state: 'undone' }
  }
  if (job.status === 'running') return { ...result, state: 'running', waiting: pending.values.length }
  const { items } = await api.importJobItems(jobId)
  const qualified = new Map<string, ImportItem['action']>()
  for (const it of items) {
    if ((it.action === 'created' || it.action === 'updated') && it.entityId === it.sourceId) qualified.set(`${it.entity}:${it.entityId}`, it.action)
  }
  const groups = new Map<string, ContentValue[]>()
  for (const v of pending.values) {
    const k = `${v.entity}:${v.id}`
    if (!qualified.has(k)) { result.notImported++; continue }
    groups.set(k, [...(groups.get(k) ?? []), v])
  }
  const waiting: ContentValue[] = []
  const changes: Change[] = []
  for (const [k, list] of groups) {
    const { entity, id } = list[0]
    const row = await tableOf(entity).get(id)
    if (!row) { waiting.push(...list); continue }
    const patch: Record<string, unknown> = {}
    for (const v of list) {
      // Only a value prepareOutgoing can seal is ever written: anything else could leave in plaintext.
      if (contentToString(entity, v.field, v.value) === null) { result.failed++; continue }
      if (qualified.get(k) === 'updated' && sameValue(readField(row, v.field), v.value)) continue
      patch[v.field] = v.value
    }
    if (Object.keys(patch).length > 0) changes.push({ entity, entityId: id, patch })
  }
  let left = changes
  while (left.length > 0) {
    // Undone meanwhile: stop, and drop what is not written.
    if ((await api.getImportJob(jobId)).job.status === 'undone') {
      await discardPending(jobId)
      return { ...result, state: 'undone' }
    }
    const chunk = left.slice(0, CHUNK)
    left = left.slice(CHUNK)
    try {
      await mutateMany(chunk)
      result.written += chunk.reduce((n, c) => n + Object.keys(c.patch).length, 0)
    } catch {
      for (const c of chunk) {
        try {
          await mutateMany([c])
          result.written += Object.keys(c.patch).length
        } catch {
          result.failed += Object.keys(c.patch).length
        }
      }
    }
    // What is left: the rows still to arrive and the chunks not written yet.
    const rest = new Set(left.map((c) => `${c.entity}:${c.entityId}`))
    await putPending({
      jobId, notImported: result.notImported, failed: result.failed,
      values: [...waiting, ...pending.values.filter((v) => rest.has(`${v.entity}:${v.id}`))],
    }, jobId)
  }
  result.waiting = waiting.length
  if (waiting.length > 0) {
    await putPending({ jobId, values: waiting, notImported: result.notImported, failed: result.failed }, jobId)
    return { ...result, state: 'waiting' }
  }
  await discardPending(jobId)
  return { ...result, state: 'done' }
}
