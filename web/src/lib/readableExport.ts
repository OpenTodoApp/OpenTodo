// The readable copy (OpenSpec change readable-export): the account's export with
// every content value in plaintext, and CSV files of tasks and notes, built on
// this device. The server's own export is the skeleton (design D1): it has the
// exact shape the importer reads. Every content value in it, ciphertext or not,
// is replaced by the value this device holds for the same entity, id and field,
// which decryptIncoming decrypted and checked against its stamp when it arrived:
// the server's copy of a content value is never trusted, so a server cannot put
// its own text into the file. Nothing is decrypted here, so no authenticity-only
// reader is involved. Nothing is uploaded and no op is written: the only request
// is the GET the Download export button makes. Loaded on click (Settings → Data),
// so it stays out of the first load.
import { api } from './api'
import { isEnvelope } from './crypto'
import { db, tableOf, type EntityRow } from './db'
import { isContentField, UNDECRYPTABLE } from './e2ee'
import { readField } from './ops'
import { saveFile, type SaveResult } from './saveFile'
import type { Entity } from './types'
import { Partition, type ProjectLike, type TaskLike } from './workspaces'

/** The export's collections by key, each with its entity kind. */
export const COLLECTIONS: Readonly<Record<string, Entity>> = {
  projects: 'project', tasks: 'task', labels: 'label', views: 'view', reminders: 'reminder', sections: 'section',
  fields: 'field', rules: 'rule', frames: 'frame', slots: 'slot', notes: 'note', objectives: 'objective',
  comments: 'comment', attachments: 'attachment', time_entries: 'time_entry', habit_tallies: 'habit_tally',
  places: 'place', themes: 'theme', user_prefs: 'user_prefs', review: 'review', project_prefs: 'project_prefs', memory: 'memory', forms: 'form', people: 'person', person_links: 'person_link', circles: 'circle', person_ties: 'person_tie', person_touches: 'person_touch',
}

/** The kinds whose rows wait to upload and are not in the server's export yet are counted: sync first (design D2). */
const UNSYNCED_KINDS: readonly Entity[] = ['project', 'section', 'label', 'view', 'field', 'task', 'note']

export type ExportDoc = Record<string, unknown>
type Row = Record<string, unknown>

/** Reads every row this device holds of one kind. */
export type LocalRows = (entity: Entity) => Promise<EntityRow[]>

const localRows: LocalRows = (entity) => tableOf(entity).toArray()

/** The entities with operations waiting in the outbox, as `entity:id`. */
async function outboxEntities(): Promise<Set<string>> {
  return new Set((await db.outbox.toArray()).map((o) => `${o.entity}:${o.entityId}`))
}

export interface ReadableOptions {
  /** The account encrypts: content comes from this device. Otherwise the file carries what the server serves. */
  encrypted: boolean
  read?: LocalRows
  /** `entity:id` of every entity with an op waiting to upload (default: this device's outbox). */
  pending?: () => Promise<Set<string>>
}

export interface Readable {
  doc: ExportDoc
  /** Values left out: this device could not read them, or ciphertext nothing on the device explains. */
  missing: number
  /** Rows waiting to upload that the server's export does not have yet. */
  unsynced: number
}

/**
 * The value this device holds for a field: `undecryptable` when it holds it only
 * as ciphertext it could not open, undefined when it holds nothing (design D2).
 */
function readable(local: EntityRow | undefined, field: string): unknown {
  if (!local) return undefined
  if (local._e2ee?.raw?.[field]) return UNREADABLE
  const v = readField(local, field)
  if (v === UNDECRYPTABLE || isEnvelope(v)) return UNREADABLE
  return v
}

const UNREADABLE = Symbol('unreadable')

/** A skeleton value that carries no text at any depth (null, '', a number, [] …): kept when the device has nothing for it. */
function textless(v: unknown): boolean {
  if (typeof v === 'string') return v === ''
  if (Array.isArray(v)) return v.every(textless)
  if (v && typeof v === 'object') return Object.values(v).every(textless)
  return true
}

/** A routine's text literals live in these whole values, not in content fields: taken from the device's row (design D2). */
const RULE_VALUES = ['steps', 'actions', 'condition'] as const

/**
 * The export document for reading: on an encrypted account every content value
 * (and a routine's steps, actions and condition) taken from this device; on any
 * account `encryption` null and any ciphertext left anywhere removed. Counts what
 * was left out and the rows waiting to upload that the export lacks. The input
 * is not changed.
 */
export async function readableDocument(doc: ExportDoc, opts: ReadableOptions): Promise<Readable> {
  const read = opts.read ?? localRows
  const pending = await (opts.pending ?? outboxEntities)()
  const out: ExportDoc = { ...doc, encryption: null }
  let missing = 0
  let unsynced = 0
  for (const [key, entity] of Object.entries(COLLECTIONS)) {
    const list = doc[key]
    if (!Array.isArray(list)) continue
    const rows = list as Row[]
    const counts = UNSYNCED_KINDS.includes(entity)
    if (!opts.encrypted && !counts) continue
    const locals = new Map((await read(entity)).map((r) => [r.id, r]))
    if (counts) {
      // Only rows with an op waiting: a row the export never includes (a shared
      // project the person left) must not ask to sync forever.
      const exported = new Set(rows.map((r) => String(r?.id ?? '')))
      for (const [id, r] of locals) if (!exported.has(id) && r.deleted_at == null && pending.has(`${entity}:${id}`)) unsynced++
    }
    if (!opts.encrypted) continue
    out[key] = rows.map((row) => {
      if (!row || typeof row !== 'object') return row
      const local = locals.get(String(row.id ?? ''))
      const next: Row = { ...row }
      // The device's value, whatever the skeleton holds. Held but unreadable here:
      // always left out and counted. Not held: the skeleton's value only when it carries no text.
      const fill = (field: string, skeleton: unknown, set: (v: unknown) => void, drop: () => void) => {
        const v = readable(local, field)
        if (v !== undefined && v !== UNREADABLE) set(v)
        else if (v === undefined && textless(skeleton)) set(skeleton)
        else {
          drop()
          missing++
        }
      }
      for (const [field, value] of Object.entries(row)) {
        if (field === 'fields' && entity === 'task' && value && typeof value === 'object' && !Array.isArray(value)) {
          const fields: Row = { ...(value as Row) }
          for (const [id, v] of Object.entries(fields)) fill(`fields.${id}`, v, (x) => { fields[id] = x }, () => { delete fields[id] })
          next.fields = fields
        } else if (field === 'appends' && Array.isArray(value) && isContentField(entity, 'appends.x')) {
          const kept: unknown[] = []
          for (const a of value as Row[]) {
            if (a && typeof a === 'object') fill(`appends.${String(a.id)}`, a.text, (x) => kept.push({ ...a, text: x }), () => undefined)
            else kept.push(a)
          }
          next.appends = kept
        } else if (isContentField(entity, field)) {
          fill(field, value, (x) => { next[field] = x }, () => { delete next[field] })
        } else if (entity === 'rule' && local && (RULE_VALUES as readonly string[]).includes(field) && field in local) {
          next[field] = local[field]
        }
      }
      return next
    })
  }
  const scrubbed = scrub(out)
  return { doc: scrubbed.value as ExportDoc, missing: missing + scrubbed.removed, unsynced }
}

/** The value without any ciphertext string at any depth: keys and list entries holding one are removed and counted. */
function scrub(value: unknown): { value: unknown; removed: number } {
  if (Array.isArray(value)) {
    let removed = 0
    const list: unknown[] = []
    for (const v of value) {
      if (isEnvelope(v)) { removed++; continue }
      const r = scrub(v)
      removed += r.removed
      list.push(r.value)
    }
    return { value: list, removed }
  }
  if (value && typeof value === 'object') {
    let removed = 0
    const obj: Row = {}
    for (const [k, v] of Object.entries(value as Row)) {
      if (isEnvelope(v)) { removed++; continue }
      const r = scrub(v)
      removed += r.removed
      obj[k] = r.value
    }
    return { value: obj, removed }
  }
  return { value, removed: 0 }
}

// ---- CSV (design D3) ----

/**
 * A cell spreadsheet apps would run as a formula (=, +, @, a tab or CR first, or
 * "-" not followed by a space, a tab or a digit) starts with one ' more; so does
 * one that already starts with ' and then such a character, so the CSV
 * importer's unescape (one ' off) gives back the text. "- item" (a Markdown
 * list) and "-30" (a reminder offset, a number) stay as they are.
 */
const FORMULA_START = /^'*(?:[=+@\t\r]|-(?![ \t\d]|$))/

export function defuse(s: string): string {
  return FORMULA_START.test(s) ? `'${s}` : s
}

/** One CSV field: defused, then quoted when it holds a comma, quote, CR or LF, quotes doubled (RFC 4180). */
export function csvField(value: unknown): string {
  const s = defuse(value === null || value === undefined ? '' : String(value))
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** A CSV file: UTF-8 byte order mark, one line per row, CRLF after every line. */
export function toCsv(rows: readonly (readonly unknown[])[]): string {
  return '﻿' + rows.map((r) => r.map(csvField).join(',') + '\r\n').join('')
}

const live = (list: unknown): Row[] => (Array.isArray(list) ? (list as Row[]) : []).filter((r) => r && r.deleted_at == null)
const iso = (ms: unknown): string => (typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : '')
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

function names(doc: ExportDoc, key: string, field = 'name'): Map<string, string> {
  return new Map((Array.isArray(doc[key]) ? (doc[key] as Row[]) : []).filter(Boolean).map((r) => [String(r.id), text(r[field])]))
}

/**
 * Label names joined with ", ", as the importer splits them; a name holding a
 * comma or a quote is quoted inside the cell ("Errands, town") the way the
 * importer reads a list with quotes.
 */
export function labelList(list: readonly string[]): string {
  return list.filter(Boolean).map((n) => (/[",]/.test(n) ? `"${n.replace(/"/g, '""')}"` : n)).join(', ')
}

const labelNames = (ids: unknown, labels: Map<string, string>): string =>
  labelList((Array.isArray(ids) ? ids : []).map((id) => labels.get(String(id)) ?? ''))

/** The columns of the tasks file: the CSV importer's names (internal/importer/profile_csv.go), then the task's workspace, which an import does not read. */
export const TASK_COLUMNS = ['id', 'title', 'description', 'project', 'section', 'parent', 'priority', 'due_date', 'due_time', 'labels', 'completed_at', 'created_at', 'recurrence', 'reminder', 'deadline', 'start', 'workspace', 'workspace_id'] as const
export const NOTE_COLUMNS = ['id', 'title', 'project', 'labels', 'created_at', 'description'] as const

/** A task's pending reminders as the importer reads them: minutes before due (signed), or an instant; deadline and place reminders are left out. */
function reminderCells(doc: ExportDoc): Map<string, string> {
  const by = new Map<string, string[]>()
  for (const r of live(doc.reminders)) {
    if (r.dismissed_at != null || r.delivered_at != null) continue
    const cell = r.kind === 'absolute' ? iso(r.fire_at) : r.kind === 'relative' && typeof r.offset_minutes === 'number' ? String(-r.offset_minutes) : ''
    if (!cell) continue
    const id = String(r.task_id)
    by.set(id, [...(by.get(id) ?? []), cell])
  }
  return new Map([...by].map(([id, list]) => [id, list.join('; ')]))
}

/**
 * Each task's workspace, as the app places it: a task in a project follows the
 * project (a sub-project its root), a subtask its parent, else its own value, and
 * none or an unknown one is the default workspace.
 */
function workspaceOfTask(doc: ExportDoc): (task: Row) => string {
  const rows = (key: string) => (Array.isArray(doc[key]) ? (doc[key] as Row[]) : []).filter(Boolean)
  const workspaces = rows('workspaces')
  const p = new Partition(String(workspaces.find((w) => w.default === true)?.id ?? ''), workspaces.map((w) => String(w.id)),
    rows('projects') as unknown as ProjectLike[], rows('tasks') as unknown as TaskLike[])
  return (task) => p.taskRow(task as unknown as TaskLike)
}

/** The tasks of a (readable) export document as CSV. The Trash is left out, and so is a task without a title (counted). */
export function tasksCsv(doc: ExportDoc): { text: string; untitled: number } {
  const projects = names(doc, 'projects'), sections = names(doc, 'sections'), labels = names(doc, 'labels'), workspaces = names(doc, 'workspaces')
  const reminders = reminderCells(doc)
  const workspaceOf = workspaceOfTask(doc)
  let untitled = 0
  const rows: unknown[][] = []
  for (const t of live(doc.tasks)) {
    if (!text(t.title).trim()) {
      untitled++
      continue
    }
    const due = (t.due && typeof t.due === 'object' ? t.due : {}) as { date?: string; time?: string }
    const ws = workspaceOf(t)
    rows.push([
      t.id, text(t.title), text(t.description),
      projects.get(String(t.project_id)) ?? '', sections.get(String(t.section_id)) ?? '', t.parent_id ?? '',
      typeof t.priority === 'number' ? t.priority : '', due.date ?? '', due.time ?? '',
      labelNames(t.labels, labels), iso(t.completed_at), iso(t.created_at),
      text(t.recurrence), reminders.get(String(t.id)) ?? '', text(t.deadline), text(t.start),
      workspaces.get(ws) ?? '', ws,
    ])
  }
  return { text: toCsv([TASK_COLUMNS, ...rows]), untitled }
}

/** The standalone notes of a (readable) export document as CSV; the Trash is left out. */
export function notesCsv(doc: ExportDoc): string {
  const projects = names(doc, 'projects'), labels = names(doc, 'labels')
  const rows = live(doc.notes).map((n) => [
    n.id, text(n.title), projects.get(String(n.project_id)) ?? '', labelNames(n.labels, labels), iso(n.created_at), text(n.description),
  ])
  return toCsv([NOTE_COLUMNS, ...rows])
}

// ---- download ----

export type ReadableKind = 'json' | 'tasks' | 'notes'

export const FILE_NAMES: Readonly<Record<ReadableKind, string>> = {
  json: 'opentodo-readable-export.json', tasks: 'opentodo-tasks.csv', notes: 'opentodo-notes.csv',
}

export interface ReadableDownload {
  result: SaveResult
  /** Values left out (Readable.missing). */
  missing: number
  /** Rows on this device not in the server's export yet: sync first. */
  unsynced: number
  /** Tasks without a title, left out of the tasks CSV. */
  untitled: number
}

/** Build one readable file from the server's export and this device's data, and save it. */
export async function downloadReadable(kind: ReadableKind, opts: ReadableOptions): Promise<ReadableDownload> {
  const { doc, missing, unsynced } = await readableDocument(await api.exportDocument(), opts)
  let untitled = 0
  let blob: Blob
  if (kind === 'json') blob = new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' })
  else if (kind === 'tasks') {
    const csv = tasksCsv(doc)
    untitled = csv.untitled
    blob = new Blob([csv.text], { type: 'text/csv;charset=utf-8' })
  } else blob = new Blob([notesCsv(doc)], { type: 'text/csv;charset=utf-8' })
  return { result: await saveFile(blob, FILE_NAMES[kind]), missing, unsynced, untitled }
}
