// The readable copy (OpenSpec change readable-export): the account's export with
// every content value in plaintext, and CSV files of tasks and notes, built on
// this device. The server's own export is the skeleton (design D1): it has the
// exact shape the importer reads. Every ciphertext value in it is replaced by the
// value this device holds for the same entity, id and field, which decryptIncoming
// decrypted and checked against its stamp when it arrived; nothing is decrypted
// here, so no authenticity-only reader is involved. Nothing is uploaded and no op
// is written: the only request is the GET the Download export button makes.
// Loaded on click (Settings → Data), so it stays out of the first load.
import { api } from './api'
import { isEnvelope } from './crypto'
import { tableOf, type EntityRow } from './db'
import { isContentField, UNDECRYPTABLE } from './e2ee'
import { readField } from './ops'
import { saveFile, type SaveResult } from './saveFile'
import type { Entity } from './types'

/** The export's collections by key, each with its entity kind. */
export const COLLECTIONS: Readonly<Record<string, Entity>> = {
  projects: 'project', tasks: 'task', labels: 'label', views: 'view', reminders: 'reminder', sections: 'section',
  fields: 'field', rules: 'rule', frames: 'frame', slots: 'slot', notes: 'note', objectives: 'objective',
  comments: 'comment', attachments: 'attachment', time_entries: 'time_entry', habit_tallies: 'habit_tally',
  places: 'place', themes: 'theme', user_prefs: 'user_prefs', review: 'review', project_prefs: 'project_prefs', memory: 'memory',
}

export type ExportDoc = Record<string, unknown>
type Row = Record<string, unknown>

/** Reads this device's rows of one kind, in the order of `ids`. */
export type LocalRows = (entity: Entity, ids: string[]) => Promise<(EntityRow | undefined)[]>

const localRows: LocalRows = (entity, ids) => tableOf(entity).bulkGet(ids)

/** The value this device holds for a field, or undefined when it has none it can read (design D2). */
function readable(local: EntityRow | undefined, field: string): unknown {
  if (!local || local._e2ee?.raw?.[field]) return undefined
  const v = readField(local, field)
  if (v === undefined || v === UNDECRYPTABLE || isEnvelope(v)) return undefined
  return v
}

/**
 * The export document with every content envelope replaced by this device's
 * plaintext, `encryption` null, and the number of values left out because the
 * device could not read them. The input is not changed.
 */
export async function readableDocument(doc: ExportDoc, read: LocalRows = localRows): Promise<{ doc: ExportDoc; missing: number }> {
  const out: ExportDoc = { ...doc, encryption: null }
  let missing = 0
  for (const [key, entity] of Object.entries(COLLECTIONS)) {
    const list = doc[key]
    if (!Array.isArray(list)) continue
    const rows = list as Row[]
    const ids = rows.map((r) => String(r?.id ?? ''))
    const locals = rows.some(hasEnvelope) ? await read(entity, ids) : []
    out[key] = rows.map((row, i) => {
      if (!row || typeof row !== 'object' || !hasEnvelope(row)) return row
      const local = locals[i]
      const next: Row = { ...row }
      const fill = (field: string, set: (v: unknown) => void, drop: () => void) => {
        const v = readable(local, field)
        if (v === undefined) {
          drop()
          missing++
        } else set(v)
      }
      for (const [field, value] of Object.entries(row)) {
        if (field === 'fields' && entity === 'task' && value && typeof value === 'object') {
          const fields: Row = { ...(value as Row) }
          for (const [id, v] of Object.entries(fields)) {
            if (isEnvelope(v)) fill(`fields.${id}`, (x) => { fields[id] = x }, () => { delete fields[id] })
          }
          next.fields = fields
        } else if (field === 'appends' && Array.isArray(value)) {
          const kept: unknown[] = []
          for (const a of value as Row[]) {
            if (a && isEnvelope(a.text)) fill(`appends.${String(a.id)}`, (x) => kept.push({ ...a, text: x }), () => undefined)
            else kept.push(a)
          }
          next.appends = kept
        } else if (isEnvelope(value) && isContentField(entity, field)) {
          fill(field, (x) => { next[field] = x }, () => { delete next[field] })
        }
      }
      return next
    })
  }
  return { doc: out, missing }
}

function hasEnvelope(row: Row): boolean {
  if (!row || typeof row !== 'object') return false
  for (const v of Object.values(row)) {
    if (isEnvelope(v)) return true
    if (v && typeof v === 'object') {
      for (const x of Array.isArray(v) ? v : Object.values(v as Row)) {
        if (isEnvelope(x) || (x && typeof x === 'object' && isEnvelope((x as Row).text))) return true
      }
    }
  }
  return false
}

// ---- CSV (design D3) ----

/** One CSV field: quoted when it holds a comma, quote, CR or LF, quotes doubled (RFC 4180). */
export function csvField(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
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

const labelNames = (ids: unknown, labels: Map<string, string>): string =>
  (Array.isArray(ids) ? ids : []).map((id) => labels.get(String(id)) ?? '').filter(Boolean).join(', ')

/** The columns of the tasks file: the CSV importer's names (internal/importer/profile_csv.go). */
export const TASK_COLUMNS = ['id', 'title', 'description', 'project', 'section', 'parent', 'priority', 'due_date', 'due_time', 'labels', 'completed_at', 'created_at'] as const
export const NOTE_COLUMNS = ['id', 'title', 'project', 'labels', 'created_at', 'description'] as const

/** The tasks of a (readable) export document as CSV; the Trash is left out. */
export function tasksCsv(doc: ExportDoc): string {
  const projects = names(doc, 'projects'), sections = names(doc, 'sections'), labels = names(doc, 'labels')
  const rows = live(doc.tasks).map((t) => {
    const due = (t.due && typeof t.due === 'object' ? t.due : {}) as { date?: string; time?: string }
    return [
      t.id, text(t.title), text(t.description),
      projects.get(String(t.project_id)) ?? '', sections.get(String(t.section_id)) ?? '', t.parent_id ?? '',
      typeof t.priority === 'number' ? t.priority : '', due.date ?? '', due.time ?? '',
      labelNames(t.labels, labels), iso(t.completed_at), iso(t.created_at),
    ]
  })
  return toCsv([TASK_COLUMNS, ...rows])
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

/** Build one readable file from the server's export and this device's data, and save it. */
export async function downloadReadable(kind: ReadableKind, read: LocalRows = localRows): Promise<{ result: SaveResult; missing: number }> {
  const { doc, missing } = await readableDocument(await api.exportDocument(), read)
  const blob = kind === 'json'
    ? new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' })
    : new Blob([kind === 'tasks' ? tasksCsv(doc) : notesCsv(doc)], { type: 'text/csv;charset=utf-8' })
  return { result: await saveFile(blob, FILE_NAMES[kind]), missing }
}
