// The readable copy (OpenSpec change readable-export): an encrypted account's
// export gets its plaintext from this device's data, CSV quoting, the fixture the
// Go importer reads back (internal/importer TestReadableExport*), and the server
// receiving nothing but one GET.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const saved = vi.hoisted(() => [] as { blob: Blob; name: string }[])
vi.mock('./saveFile', () => ({
  saveFile: async (blob: Blob, name: string) => {
    saved.push({ blob, name })
    return 'saved'
  },
}))

import { encryptValueV2, generateAccountKey, isEnvelope } from './crypto'
import { db, tableOf, useDatabase } from './db'
import { UNDECRYPTABLE } from './e2ee'
import { csvField, downloadReadable, notesCsv, readableDocument, tasksCsv, toCsv, type ExportDoc } from './readableExport'
import type { Entity } from './types'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../../internal/importer/testdata/readable-export')

const USER = '24395633-2ccf-4839-98ac-459cd1d01192'
const WS = '657c6392-4a08-8463-a94a-35fe8b90f3b8'
const P = '2d0e1176-7a5f-49ae-8e4b-690b35b92f2c'
const S = '69aa265d-e902-4381-92e5-85f664abe9e2'
const L = '45086285-e224-49e0-b52d-bafcac28f63f'
const F = '8f0d61a4-5e0e-4a43-9a52-1f4c7f0e0a11'
const T1 = '507cacc3-af8f-4efd-ba15-62cdb90a1626'
const T2 = 'bd6be216-536d-4e11-ada9-b2a6aef965f9'
const T3 = 'c1a7b0de-3b52-4c3e-9e57-7d4b1b0b7f01'
const T4 = 'd9e3c0f2-7a61-4b8e-8f2d-5b0a7c6e1a02'
const N1 = 'e4f5a6b7-1c2d-4e3f-8a9b-0c1d2e3f4a5b'
const C1 = '218571a2-30f3-4aea-bced-6546a6cf6fdd'
const A1 = 'f1e2d3c4-b5a6-4978-8a6b-5c4d3e2f1a0b'
const TS = 1795682337000

/** What the device holds, decrypted (as decryptIncoming left it). */
const plain = {
  project: { [P]: { name: 'Garden', description: '' } },
  section: { [S]: { name: 'To do' } },
  label: { [L]: { name: 'Home' } },
  field: { [F]: { name: 'Shop' } },
  task: {
    [T1]: { title: 'Prune the roses', description: 'Before the frost.\n\n- gloves\n- shears', fields: { [F]: 'Garden centre' }, appends: { [A1]: 'And the hedge.' } },
    [T2]: { title: 'Buy "milk", eggs', description: 'Line one\r\nLine two', origin: { kind: 'url', url: 'https://example.org/post', title: 'A post' } },
    [T3]: { title: 'Kept on the server only' },
    [T4]: { title: 'In the Trash' },
  },
  note: { [N1]: { title: 'Ideas', description: 'First idea\nSecond, with "quotes"' } },
  comment: { [C1]: { body: 'Use the **sharp** shears.' } },
} as Partial<Record<Entity, Record<string, Record<string, unknown>>>> as Record<Entity, Record<string, Record<string, unknown>>>

let key: CryptoKey
const seal = (entity: Entity, id: string, field: string, value: unknown) =>
  encryptValueV2(key, TS, entity, id, field, typeof value === 'string' ? value : JSON.stringify(value))

/** The export the server serves for the encrypted account: ciphertext content, plaintext structure. */
async function serverExport(): Promise<ExportDoc> {
  const c = (e: Entity, id: string, f: string) => seal(e, id, f, (plain[e][id] as Record<string, unknown>)[f])
  const task = async (id: string, over: Record<string, unknown>) => ({
    appends: [], created_at: TS, description: '', due: null, energy: null, fields: {},
    id, labels: [], origin: null, position: TS, priority: 4, project_id: null, rotation: [], section_id: null, sector: null,
    title: await c('task', id, 'title'), ...over,
  })
  const doc: ExportDoc = {
    format: 'opentodo-export', version: 1, exportedAt: '2026-11-29T08:00:00Z', userId: USER,
    encryption: { version: 1, wrapped: 'not-a-real-record' },
    workspaces: [{ color: '', default: true, icon: '', id: WS, name: 'Personal', role: 'owner' }],
    projects: [{ aisles: false, color: '#65a30d', created_at: TS, flow_mode: '', id: P, name: await c('project', P, 'name'), position: TS, reusable: false, status: 'active', workspace_id: WS }],
    sections: [{ aisle: null, color: null, created_at: TS, flow_mode: '', icon: null, id: S, name: await c('section', S, 'name'), position: TS, project_id: P }],
    labels: [{ color: '#16a34a', created_at: TS, id: L, name: await c('label', L, 'name'), position: TS, workspace_id: WS }],
    fields: [{ created_at: TS, id: F, name: await c('field', F, 'name'), options: [], position: TS, project_id: null, type: 'text' }],
    tasks: [
      await task(T1, {
        description: await c('task', T1, 'description'), due: { date: '2026-11-20', time: '09:30' }, labels: [L], priority: 1, project_id: P, section_id: S,
        fields: { [F]: await seal('task', T1, `fields.${F}`, 'Garden centre') }, appends: [{ id: A1, text: await seal('task', T1, `appends.${A1}`, 'And the hedge.') }],
      }),
      await task(T2, { description: await c('task', T2, 'description'), origin: await seal('task', T2, 'origin', plain.task[T2].origin), parent_id: T1, project_id: P, completed_at: TS + 1000 }),
      await task(T3, {}),
      await task(T4, { deleted_at: TS + 5 }),
    ],
    notes: [{ appends: [], created_at: TS, description: await c('note', N1, 'description'), id: N1, labels: [L], position: TS, project_id: P, title: await c('note', N1, 'title') }],
    comments: [{ author_id: USER, body: await c('comment', C1, 'body'), created_at: TS, deleted_at: null, id: C1, mentions: [], my_reactions: [], parent_id: null, reactions: { heart: [] }, task_id: T1 }],
    reminders: [], views: [], rules: [], frames: [], slots: [], objectives: [], attachments: [], time_entries: [], habit_tallies: [],
    places: [], themes: [], user_prefs: [], review: [], project_prefs: [], memory: [],
  }
  return doc
}

/** The device's tables after it pulled and decrypted everything; T3's title did not authenticate. */
async function seedDevice() {
  for (const [entity, rows] of Object.entries(plain) as [Entity, Record<string, Record<string, unknown>>][]) {
    for (const [id, fields] of Object.entries(rows)) {
      const row: Record<string, unknown> = { id, ...fields, _clock: {} }
      if (id === T3) {
        row.title = UNDECRYPTABLE
        row._e2ee = { raw: { title: 'enc:v2:AAAA' } }
      }
      await tableOf(entity).put(row as never)
    }
  }
}

let run = 0
beforeEach(async () => {
  useDatabase(`readable-export-${run++}`)
  key = await generateAccountKey()
  saved.length = 0
})

function envelopes(v: unknown): string[] {
  if (typeof v === 'string') return isEnvelope(v) ? [v] : []
  if (Array.isArray(v)) return v.flatMap(envelopes)
  if (v && typeof v === 'object') return Object.values(v).flatMap(envelopes)
  return []
}

describe('readableDocument', () => {
  it('gives an encrypted account plaintext titles and note bodies from this device', async () => {
    await seedDevice()
    const { doc, missing } = await readableDocument(await serverExport())
    const tasks = doc.tasks as Record<string, unknown>[]
    expect(tasks[0].title).toBe('Prune the roses')
    expect(tasks[0].description).toBe('Before the frost.\n\n- gloves\n- shears')
    expect(tasks[0].fields).toEqual({ [F]: 'Garden centre' })
    expect(tasks[0].appends).toEqual([{ id: A1, text: 'And the hedge.' }])
    expect(tasks[1].origin).toEqual(plain.task[T2].origin)
    expect((doc.notes as Record<string, unknown>[])[0]).toMatchObject({ title: 'Ideas', description: 'First idea\nSecond, with "quotes"' })
    expect((doc.projects as Record<string, unknown>[])[0].name).toBe('Garden')
    expect((doc.comments as Record<string, unknown>[])[0].body).toBe('Use the **sharp** shears.')
    expect(doc.encryption).toBeNull()
    expect(envelopes(doc)).toEqual([])
    // T3's title is undecryptable here: left out and counted, never the placeholder.
    expect(tasks[2]).not.toHaveProperty('title')
    expect(missing).toBe(1)
    // Plaintext structure is the server's, unchanged.
    expect(tasks[0]).toMatchObject({ due: { date: '2026-11-20', time: '09:30' }, priority: 1, labels: [L], project_id: P })
  })

  it('leaves a plaintext export as it is, apart from the key record', async () => {
    const doc: ExportDoc = { format: 'opentodo-export', version: 1, encryption: null, tasks: [{ id: T1, title: 'enc:v1: is just text here?', description: 'x' }] }
    const { doc: out, missing } = await readableDocument(doc, async () => { throw new Error('no read for plaintext') })
    expect(out).toEqual(doc)
    expect(missing).toBe(0)
  })

  it('leaves out the envelopes of a row the device does not hold', async () => {
    const { doc, missing } = await readableDocument(await serverExport())
    expect(envelopes(doc)).toEqual([])
    expect(missing).toBeGreaterThan(10)
    expect((doc.tasks as Record<string, unknown>[])[0]).toMatchObject({ id: T1, priority: 1 })
  })
})

describe('CSV', () => {
  it('quotes commas, quotes and line breaks, ends lines in CRLF and starts with a BOM', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('Buy "milk", eggs')).toBe('"Buy ""milk"", eggs"')
    expect(csvField('a\nb')).toBe('"a\nb"')
    expect(csvField('a\r\nb')).toBe('"a\r\nb"')
    expect(csvField('"')).toBe('""""')
    expect(csvField(null)).toBe('')
    expect(csvField(3)).toBe('3')
    expect(toCsv([['a', 'b,c'], ['', 'd']])).toBe('﻿a,"b,c"\r\n,d\r\n')
  })

  it('writes tasks with the importer columns and names, without the Trash', async () => {
    await seedDevice()
    const { doc } = await readableDocument(await serverExport())
    const csv = tasksCsv(doc)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('id,title,description,project,section,parent,priority,due_date,due_time,labels,completed_at,created_at')
    expect(lines[1]).toBe(`${T1},Prune the roses,"Before the frost.\n\n- gloves\n- shears",Garden,To do,,1,2026-11-20,09:30,Home,,${new Date(TS).toISOString()}`)
    expect(csv).toContain(`${T2},"Buy ""milk"", eggs","Line one\r\nLine two",Garden,,${T1},4,,,,${new Date(TS + 1000).toISOString()},`)
    expect(csv).not.toContain('In the Trash')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('writes notes', async () => {
    await seedDevice()
    const { doc } = await readableDocument(await serverExport())
    expect(notesCsv(doc).slice(1)).toBe(`id,title,project,labels,created_at,description\r\n${N1},Ideas,Garden,Home,${new Date(TS).toISOString()},"First idea\nSecond, with ""quotes"""\r\n`)
  })
})

describe('downloadReadable', () => {
  it('sends the server one GET and nothing readable, and writes no operation', async () => {
    await seedDevice()
    const exported = await serverExport()
    const calls: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      return new Response(JSON.stringify(exported), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
    const before = await db.outbox.count()
    for (const kind of ['json', 'tasks', 'notes'] as const) await downloadReadable(kind)
    vi.unstubAllGlobals()
    expect(calls.map((c) => [c.url, c.init?.method ?? 'GET', c.init?.body])).toEqual([
      ['/api/v1/export', 'GET', undefined], ['/api/v1/export', 'GET', undefined], ['/api/v1/export', 'GET', undefined],
    ])
    expect(await db.outbox.count()).toBe(before)
    expect(saved.map((s) => s.name)).toEqual(['opentodo-readable-export.json', 'opentodo-tasks.csv', 'opentodo-notes.csv'])
    const json = JSON.parse(await saved[0].blob.text()) as ExportDoc
    expect((json.tasks as Record<string, unknown>[])[0].title).toBe('Prune the roses')
    // The CSV's first bytes are the UTF-8 byte order mark.
    expect([...new Uint8Array(await saved[1].blob.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
  })
})

// The round trip: internal/importer reads these files (TestReadableExportImports).
// UPDATE_READABLE_FIXTURE=1 npx vitest run src/lib/readableExport.test.ts rewrites them.
describe('importer fixture', () => {
  it('is current', async () => {
    await seedDevice()
    const { doc } = await readableDocument(await serverExport())
    const files = { 'export.json': JSON.stringify(doc, null, 2) + '\n', 'tasks.csv': tasksCsv(doc) }
    for (const [name, body] of Object.entries(files)) {
      const path = join(FIXTURES, name)
      if (process.env.UPDATE_READABLE_FIXTURE) {
        mkdirSync(FIXTURES, { recursive: true })
        writeFileSync(path, body)
      }
      expect(existsSync(path), `${path}: run with UPDATE_READABLE_FIXTURE=1`).toBe(true)
      expect(readFileSync(path, 'utf8')).toBe(body)
    }
  })
})
