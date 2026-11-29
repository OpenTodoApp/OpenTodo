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
import { db, getMeta, setMeta, tableOf, type EntityRow } from './db'
import { uuid } from './ids'
import { membershipMap } from './sharing'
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
  /** The project or task each row of the file belongs to, by `entity:id` (D4: the scope check). */
  refs: Record<string, Refs>
}

/** Where a row of the file lives: its project (tasks, sections, fields, notes) or its task (comments, time entries). */
export interface Refs {
  project_id?: string | null
  task_id?: string | null
}

const PROJECT_CHILD: readonly Entity[] = ['task', 'section', 'field', 'note', 'rule']
const TASK_CHILD: readonly Entity[] = ['comment', 'time_entry', 'attachment']

function refsOf(entity: Entity, r: Row): Refs {
  const id = (v: unknown) => (typeof v === 'string' && v ? v : null)
  if (PROJECT_CHILD.includes(entity)) return { project_id: id(r.project_id) }
  if (TASK_CHILD.includes(entity)) return { task_id: id(r.task_id) }
  return {}
}

/**
 * Whether the value of a content field is content: anything but null, "" and an
 * envelope, whatever its shape (coordinates made of numbers are content too), as
 * contentToString encrypts it. Only a custom field value (`fields.<id>`) may be a
 * plaintext number or checkbox (custom-fields D4).
 */
function isContent(field: string, v: unknown): boolean {
  if (v === null || v === undefined || v === '' || isEnvelope(v)) return false
  if (field.startsWith('fields.')) return typeof v !== 'number' && typeof v !== 'boolean'
  return true
}

/** The plain-object form of a value, or null. */
const asObject = (v: unknown): Row | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : null)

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
  for (const k of TOP_LEVEL) if (k in doc && k !== 'template') structure[k] = doc[k]
  // A template marker carries only its day (project-templates D7).
  const template = asObject(doc.template)
  if (template) structure.template = typeof template.day === 'string' ? { day: template.day } : {}
  if (Array.isArray(doc.workspaces)) {
    structure.workspaces = (doc.workspaces as unknown[]).filter((w) => w && typeof w === 'object').map((w) =>
      Object.fromEntries(WORKSPACE_KEYS.filter((k) => k in (w as Row)).map((k) => [k, (w as Row)[k]])))
  }
  const values: ContentValue[] = []
  const left: LeftOut = { routines: 0, attachments: 0, guestReplies: 0 }
  const titles: Record<string, string> = {}
  const refs: Record<string, Refs> = {}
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
      const keep = (field: string, value: unknown) => { if (id) values.push({ entity, id, field, value }) }
      const out: Row = {}
      for (const [field, value] of Object.entries(r)) {
        if (field === 'id') {
          out.id = value
        } else if (entity === 'task' && field === 'fields') {
          // Custom field values: text is content, numbers and checkboxes are not.
          // Anything but a plain object is dropped: never uploaded whole.
          const values = asObject(value)
          if (!values) continue
          const kept: Row = {}
          for (const [fid, v] of Object.entries(values)) {
            if (isContent(`fields.${fid}`, v)) keep(`fields.${fid}`, v)
            else kept[fid] = v
          }
          out.fields = kept
        } else if (field === 'appends' && isContentField(entity, 'appends.x')) {
          // Pending appends: the text is kept here; only an envelope goes up, as {id, text}.
          if (!Array.isArray(value)) continue
          const kept: Row[] = []
          for (const a of value as unknown[]) {
            const entry = asObject(a)
            if (!entry || typeof entry.id !== 'string') continue
            if (isEnvelope(entry.text)) kept.push({ id: entry.id, text: entry.text })
            else if (isContent('appends', entry.text)) keep(`appends.${entry.id}`, entry.text)
          }
          out.appends = kept
        } else if (!(field in declared)) {
          // Not a field of the kind: an annotation of the export, which might carry text.
          continue
        } else if (isContentField(entity, field)) {
          const v = stored(entity, field, value)
          if (isContent(field, v)) keep(field, v)
          else out[field] = v
        } else {
          out[field] = value
        }
      }
      if (id) refs[`${entity}:${id}`] = refsOf(entity, r)
      for (const f of ['title', 'name', 'text']) {
        const v = r[f]
        if (id && isContentField(entity, f) && typeof v === 'string' && isContent(f, v)) { titles[id] = v; break }
      }
      rows.push(out)
    }
    structure[key] = rows
  }
  return { structure, values, left, titles, refs }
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
  /** The random id sent as `options.clientToken` with such an import (D5). */
  token: string | null
}

export async function prepareImport(file: File, options: ImportOptions, encrypted: boolean): Promise<PreparedImport> {
  const device = encrypted ? await deviceUpload(file) : null
  if (!device) return { file, options, split: null, token: null }
  const token = uuid()
  return { file: device.file, options: { ...options, format: 'opentodo', content: 'device', clientToken: token }, split: device.split, token }
}

// ---- the content phase (design D4, D5, D6) ----

const META_KEY = 'importContent'
/** A record whose start request never answered is dropped after a day without its job (only a clean-up). */
const DRAFT_LIFE_MS = 24 * 60 * 60_000

/** Content of an import still to be written on this device, keyed by its client token. */
export interface Pending {
  /** The random id this device sent with the import (`options.clientToken`). */
  token: string
  /** The job, once known: from the start request's answer, or the job that carries the token. */
  jobId: string | null
  values: ContentValue[]
  /** The project or task each row of the file belongs to (`entity:id`). */
  refs: Record<string, Refs>
  /** When the record was saved (device clock). */
  savedAt: number
  /** Values not written so far: the job did not write their item, or the item was not one to write to. */
  notImported: number
  /** Values that could not be written (too large once encrypted). */
  failed: number
}

type PendingMap = Record<string, Pending>

/** Reads and changes the pending records in one transaction, so two writers never lose each other's change. */
function updatePending<T>(fn: (all: PendingMap) => T): Promise<T> {
  return db.transaction('rw', db.meta, async () => {
    const all = { ...(await getMeta<PendingMap>(META_KEY, {})) }
    const out = fn(all)
    await setMeta(META_KEY, all)
    return out
  })
}

const readPending = () => getMeta<PendingMap>(META_KEY, {})

/** Keeps an import's content on this device before the start request is sent (D5). */
export async function saveDraft(split: SplitExport, token: string): Promise<void> {
  await updatePending((all) => {
    all[token] = { token, jobId: null, values: split.values, refs: split.refs, savedAt: Date.now(), notImported: 0, failed: 0 }
  })
}

/** The start request answered: the record belongs to that job. */
export async function attachJob(token: string, jobId: string): Promise<void> {
  await updatePending((all) => {
    if (all[token]) all[token] = { ...all[token], jobId }
  })
}

/**
 * The records whose content waits on this device. A record whose start request
 * never answered here (a reload) takes the job that carries its token, and only
 * that one: no other job can claim it.
 */
export async function pendingJobs(): Promise<Pending[]> {
  let all = await readPending()
  if (Object.values(all).some((p) => !p.jobId)) {
    const { jobs } = await api.listImportJobs()
    const byToken = new Map(jobs.filter((j) => j.options?.clientToken).map((j) => [j.options.clientToken!, j.id]))
    all = await updatePending((cur) => {
      for (const p of Object.values(cur)) {
        if (p.jobId) continue
        const id = byToken.get(p.token)
        if (id) cur[p.token] = { ...p, jobId: id }
        else if (Date.now() - p.savedAt > DRAFT_LIFE_MS) delete cur[p.token]
      }
      return cur
    })
  }
  return Object.values(all).filter((p) => p.jobId)
}

/** Forgets a record: by its token, or every record of a job (undone). */
export async function discardPending(tokenOrJob: string): Promise<void> {
  await updatePending((all) => {
    for (const p of Object.values(all)) if (p.token === tokenOrJob || p.jobId === tokenOrJob) delete all[p.token]
  })
}

export interface ContentResult {
  /**
   * done: every value written or counted; waiting: rows still to arrive by sync;
   * running: the job still runs, or another tab or screen is writing it;
   * undone: discarded; none: nothing pending.
   */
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

/** Jobs this page is writing now; across tabs, a Web Lock does the same. */
const inFlight = new Set<string>()

/** Runs fn unless the job's content is being written already, here or in another tab. */
async function exclusive<T>(jobId: string, fn: () => Promise<T>, busy: T): Promise<T> {
  if (inFlight.has(jobId)) return busy
  inFlight.add(jobId)
  try {
    const locks = (globalThis.navigator as Navigator | undefined)?.locks
    if (!locks) return await fn()
    let ran = false
    const out = await locks.request(`opentodo-import-content:${jobId}`, { ifAvailable: true }, async (lock) => {
      if (!lock) return busy
      ran = true
      return fn()
    })
    return ran ? out : busy
  } finally {
    inFlight.delete(jobId)
  }
}

/**
 * Writes the content of one job that waits on this device (design D4). The job
 * must have finished (done or failed); an undone job's content is discarded.
 * A value is written only to an item the job created (and this device did not
 * hold before the import) or, with existing "overwrite", updated; of the
 * value's kind; whose id is the id the file names; and only once this device
 * holds the item's row. The row must still be where the file puts it (the same
 * project or task), or somewhere personal, so a server cannot lure the text
 * into a shared project. An updated item gets only the values that differ.
 */
export function writeImportContent(jobId: string): Promise<ContentResult> {
  return exclusive(jobId, () => writeContent(jobId), { state: 'running', written: 0, notImported: 0, failed: 0, waiting: 0 })
}

async function writeContent(jobId: string): Promise<ContentResult> {
  const result: ContentResult = { state: 'none', written: 0, notImported: 0, failed: 0, waiting: 0 }
  const pending = Object.values(await readPending()).find((p) => p.jobId === jobId)
  if (!pending) return result
  result.notImported = pending.notImported
  result.failed = pending.failed
  const { job } = await api.getImportJob(jobId)
  if (job.status === 'undone') {
    await discardPending(jobId)
    return { ...result, state: 'undone' }
  }
  if (job.status === 'running') return { ...result, state: 'running', waiting: pending.values.length }
  const overwrite = job.options?.existing === 'overwrite'
  const { items } = await api.importJobItems(jobId)
  const qualified = new Map<string, ImportItem['action']>()
  for (const it of items) {
    const k = `${it.entity}:${it.entityId}`
    if (it.entityId !== it.sourceId) continue
    if (it.action === 'created') qualified.set(k, 'created')
    else if (it.action === 'updated' && overwrite) qualified.set(k, 'updated')
  }
  const groups = new Map<string, ContentValue[]>()
  for (const v of pending.values) {
    const k = `${v.entity}:${v.id}`
    if (!qualified.has(k)) { result.notImported++; continue }
    groups.set(k, [...(groups.get(k) ?? []), v])
  }
  const memberships = await membershipMap()
  const personalProject = (pid: unknown) => !pid || !memberships.has(String(pid))
  const waiting: ContentValue[] = []
  const changes: Change[] = []
  for (const [k, list] of groups) {
    const { entity, id } = list[0]
    const row = await tableOf(entity).get(id)
    if (!row) { waiting.push(...list); continue }
    const created = qualified.get(k) === 'created'
    // A created item is written only where it is sealed: an honest server can't
    // create one in a shared project while encryption is on. An overwritten one
    // keeps the app's rule (shared projects are plaintext) where the file puts it.
    const placed = created ? await personal(entity, row, personalProject) : (await personal(entity, row, personalProject)) || (await asInFile(row, pending.refs?.[k] ?? {}))
    if (!placed) {
      result.notImported += list.length
      continue
    }
    const patch: Record<string, unknown> = {}
    for (const v of list) {
      // Only a value prepareOutgoing can seal is ever written: anything else could leave in plaintext.
      if (contentToString(entity, v.field, v.value) === null) { result.failed++; continue }
      const local = readField(row, v.field)
      // A created item's field is written only while it is still empty: a replayed
      // list or a later edit is never overwritten with the file. An append folds
      // into the note, so it counts as written once the note holds anything.
      const filled = (x: unknown) => x != null && x !== ''
      const held = filled(local) || (v.field.startsWith('appends.') && (filled(row.notes_doc) || filled(row.description)))
      if (created ? held : sameValue(local, v.value)) { if (created) result.notImported++; continue }
      patch[v.field] = v.value
    }
    if (Object.keys(patch).length > 0) changes.push({ entity, entityId: id, patch })
  }
  let left = changes
  const save = (values: ContentValue[]) =>
    updatePending((all) => { all[pending.token] = { ...pending, values, notImported: result.notImported, failed: result.failed } })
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
    await save([...waiting, ...pending.values.filter((v) => rest.has(`${v.entity}:${v.id}`))])
  }
  result.waiting = waiting.length
  if (waiting.length > 0) {
    await save(waiting)
    return { ...result, state: 'waiting' }
  }
  await discardPending(jobId)
  return { ...result, state: 'done' }
}

/** Whether the row this device holds is in the person's own scope: a project of their own, or a task in one. */
async function personal(entity: Entity, row: EntityRow, personalProject: (pid: unknown) => boolean): Promise<boolean> {
  if (entity === 'project') return personalProject(row.id)
  if (PROJECT_CHILD.includes(entity)) return personalProject(row.project_id)
  if (TASK_CHILD.includes(entity)) {
    const taskId = row.task_id as string | null | undefined
    if (!taskId) return true
    const task = await tableOf('task').get(taskId)
    return !!task && personalProject(task.project_id)
  }
  return true
}

/** Whether the row is in the project or under the task the file names. */
async function asInFile(row: EntityRow, refs: Refs): Promise<boolean> {
  if ('project_id' in refs) return ((row.project_id as string | null | undefined) ?? null) === (refs.project_id ?? null)
  if ('task_id' in refs) return ((row.task_id as string | null | undefined) ?? null) === (refs.task_id ?? null)
  return false
}
