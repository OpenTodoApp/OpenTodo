// Importing a readable export into an encrypted account (OpenSpec change
// encrypted-reimport). One in-memory server stores ops exactly as received; the
// tests play its import job by adding the structure's ops to its log, as
// internal/importer does with the device id "import".
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ImportItem, ImportJob, Op } from './types'

const { server } = vi.hoisted(() => ({
  server: {
    log: [] as (Op & { seq: number })[],
    seq: 0,
    record: null as unknown,
    calls: [] as Op[][],
    status: 'done' as ImportJob['status'],
    items: [] as ImportItem[],
    jobReads: 0,
  },
}))

vi.mock('./api', () => {
  class ApiError extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message)
    }
  }
  return {
    ApiError,
    api: {
      sync: async (device: string, cursor: number, ops: Op[]) => {
        server.calls.push(structuredClone(ops))
        for (const op of ops) if (!server.log.some((o) => o.id === op.id)) server.log.push({ ...structuredClone(op), seq: ++server.seq })
        return { applied: ops.length, ops: server.log.filter((o) => o.seq > cursor && o.device !== device), cursor: server.seq, hasMore: false, serverTime: Date.now(), rejected: [] }
      },
      encryptionKeys: async () => {
        if (!server.record) throw new ApiError(404, 'encryption_disabled', 'not enabled')
        return { keys: structuredClone(server.record) }
      },
      putEncryptionKeys: async (r: { version: number }) => {
        server.record = { ...r, createdAt: Date.now(), updatedAt: Date.now() }
        return { keys: structuredClone(server.record) }
      },
      listNotifications: async () => ({ notifications: [], unread: 0 }),
      getImportJob: async (id: string) => {
        server.jobReads++
        return { job: { id, status: server.status } }
      },
      importJobItems: async () => ({ items: structuredClone(server.items) }),
    },
  }
})

import { decryptValue, isEnvelope, ITERATION_LIMITS } from './crypto'
import { db, useDatabase } from './db'
import { currentKey, enableEncryption, isContentField, loadEncryptionState } from './e2ee'
import { resetDeviceId } from './ops'
import { syncNow } from './sync'
import { discardPending, pendingJobs, prepareImport, savePending, splitOwnExport, writeImportContent, type ContentValue } from './importContent'
import type { Entity } from './types'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../../internal/importer/testdata/readable-export')
const readable = (): Record<string, unknown> => JSON.parse(readFileSync(join(FIXTURES, 'export.json'), 'utf8'))

ITERATION_LIMITS.min = 1000
let run = 0

beforeEach(async () => {
  run++
  Object.assign(server, { log: [], seq: 0, record: null, calls: [], status: 'done', items: [], jobReads: 0 })
  useDatabase(`import-content-${run}`)
  resetDeviceId()
  await loadEncryptionState()
})

async function encrypted() {
  await enableEncryption('correct horse battery staple', { iterations: 1000 })
  await syncNow()
  return (await currentKey())!
}

/** Every text of the file a content value carries, as it appears inside JSON. */
function texts(values: ContentValue[]): string[] {
  const out: string[] = []
  const walk = (v: unknown) => {
    if (typeof v === 'string') { if (v.length > 2) out.push(JSON.stringify(v).slice(1, -1)) } else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  values.forEach((v) => walk(v.value))
  return out
}

/** The server's job: the structure's rows as ops of device "import", and its item list. */
function serverImports(structure: Record<string, unknown>, kinds: Record<string, Entity>) {
  const ts = Date.now()
  for (const [key, entity] of Object.entries(kinds)) {
    for (const row of (structure[key] as Record<string, unknown>[] | undefined) ?? []) {
      const id = String(row.id)
      for (const [field, value] of Object.entries(row)) {
        if (field === 'id' || field === 'fields' || field === 'appends') continue
        server.log.push({ id: `imp-${id}-${field}`, entity, entityId: id, field, value, ts, device: 'import', seq: ++server.seq })
      }
      server.items.push({ sourceId: id, entity, entityId: id, action: 'created' })
    }
  }
}

const KINDS: Record<string, Entity> = { projects: 'project', sections: 'section', labels: 'label', fields: 'field', tasks: 'task', notes: 'note', comments: 'comment' }
const uploadedOps = () => server.calls.flat()

describe('the upload (design D1)', () => {
  it('holds none of the file\'s text, keeps structure, envelopes and numbers, and counts what is left out', async () => {
    const doc = readable()
    const tasks = doc.tasks as Record<string, unknown>[]
    tasks[1] = { ...tasks[1], title: `enc:v1:${'A'.repeat(40)}`, fields: { 'f-num': 3 }, unknown_annotation: 'Secret annotation' }
    ;(doc.comments as unknown[]).push({ id: 'g1', task_id: tasks[0].id, author_id: doc.userId, body: 'From a guest', guest_name: 'Guest', page_id: 'p1' })
    ;(doc as Record<string, unknown>).attachments = [{ id: 'a1', task_id: tasks[0].id, name: 'Secret.pdf', url: 'https://example.com/secret' }]
    const prepared = await prepareImport(new File([JSON.stringify(doc)], 'export.json'), { existing: 'skip' }, true)
    expect(prepared.options).toEqual({ existing: 'skip', format: 'opentodo', content: 'device' })
    const body = await prepared.file.text()
    const split = prepared.split!
    expect(split.values.length).toBeGreaterThan(8)
    for (const s of [...texts(split.values), 'Secret annotation', 'From a guest', 'Guest', 'Secret.pdf', 'Prune the roses', 'Before the frost', 'And the hedge', 'Garden centre', 'Garden']) {
      expect(body).not.toContain(s)
    }
    const up = JSON.parse(body)
    expect(up.format).toBe('opentodo-export')
    expect(up.encryption).toBeUndefined()
    expect(up.rules).toEqual([])
    expect(up.attachments).toEqual([])
    expect(split.left).toEqual({ routines: 1, attachments: 1, guestReplies: 1 })
    const first = up.tasks[0]
    expect(first.project_id).toBe('2d0e1176-7a5f-49ae-8e4b-690b35b92f2c')
    expect(first.priority).toBe(1)
    expect(first.due).toEqual({ date: '2026-11-20', time: '09:30' })
    expect(first.title).toBeUndefined()
    expect(up.tasks[1].title).toMatch(/^enc:v1:/)
    expect(up.tasks[1].fields).toEqual({ 'f-num': 3 })
    expect(up.tasks[1].unknown_annotation).toBeUndefined()
    expect(split.titles['507cacc3-af8f-4efd-ba15-62cdb90a1626']).toBe('Prune the roses')
    // Every kept value is a content field of its kind.
    for (const v of split.values) expect(isContentField(v.entity, v.field)).toBe(true)
    // The Go test imports this very structure (internal/importer TestDeviceContentStructureFixture).
    const fixture = join(FIXTURES, 'structure.json')
    const clean = JSON.stringify(splitOwnExport(readable()).structure, null, 2) + '\n'
    if (process.env.UPDATE_READABLE_FIXTURE === '1') writeFileSync(fixture, clean)
    expect(readFileSync(fixture, 'utf8')).toBe(clean)
  })

  it('leaves a plain account\'s upload and options as chosen', async () => {
    const file = new File([JSON.stringify(readable())], 'export.json')
    const prepared = await prepareImport(file, { existing: 'skip' }, false)
    expect(prepared.file).toBe(file)
    expect(prepared.options).toEqual({ existing: 'skip' })
    expect(prepared.split).toBeNull()
  })

  it('leaves other formats to the server', async () => {
    const csv = new File(['title\nA\n'], 'tasks.csv')
    expect((await prepareImport(csv, {}, true)).split).toBeNull()
  })
})

describe('the content phase (design D4)', () => {
  async function imported() {
    const key = await encrypted()
    const prepared = await prepareImport(new File([JSON.stringify(readable())], 'export.json'), {}, true)
    const split = prepared.split!
    serverImports(JSON.parse(await prepared.file.text()), KINDS)
    await savePending('job1', split.values)
    return { key, split }
  }

  it('writes the file\'s text sealed, and the server stores none in plaintext', async () => {
    const { key, split } = await imported()
    await syncNow()
    const res = await writeImportContent('job1')
    expect(res.state).toBe('done')
    expect(res.written).toBeGreaterThan(5)
    await syncNow()
    const content = uploadedOps().filter((o) => isContentField(o.entity, o.field) && o.value !== '' && o.value !== null)
    expect(content.length).toBeGreaterThan(5)
    for (const op of content) expect([op.entity, op.field, isEnvelope(op.value) ? "sealed" : op.value]).toEqual([op.entity, op.field, "sealed"])
    const sealed = (entity: Entity, id: string, field: string) => {
      const op = content.filter((o) => o.entity === entity && o.entityId === id && o.field === field).at(-1)!
      return decryptValue(key, entity, id, field, op.value as string, op.ts)
    }
    expect(await sealed('task', '507cacc3-af8f-4efd-ba15-62cdb90a1626', 'title')).toBe('Prune the roses')
    expect(await sealed('task', '507cacc3-af8f-4efd-ba15-62cdb90a1626', 'fields.8f0d61a4-5e0e-4a43-9a52-1f4c7f0e0a11')).toBe('Garden centre')
    expect(await sealed('project', '2d0e1176-7a5f-49ae-8e4b-690b35b92f2c', 'name')).toBe('Garden')
    const comment = (readable().comments as Record<string, string>[])[0]
    expect(await sealed('comment', comment.id, 'body')).toBe(comment.body)
    const stored = JSON.stringify(server.log.map((o) => o.value))
    for (const s of texts(split.values)) expect(stored).not.toContain(s)
    // The device reads its text, and nothing waits any more.
    expect((await db.tasks.get('507cacc3-af8f-4efd-ba15-62cdb90a1626'))?.title).toBe('Prune the roses')
    expect(await pendingJobs()).toEqual([])
  })

  it('writes nothing to an item the job did not write or that is not the one the file names', async () => {
    await imported()
    const task = '507cacc3-af8f-4efd-ba15-62cdb90a1626'
    server.items = server.items.filter((i) => i.entityId !== task)
    // A hostile list: the file's project text pointed at another id.
    server.items = server.items.map((i) => (i.entity === 'project' ? { ...i, entityId: task } : i))
    await syncNow()
    const res = await writeImportContent('job1')
    expect(res.state).toBe('done')
    expect(res.notImported).toBeGreaterThanOrEqual(4)
    await syncNow()
    const ops = uploadedOps()
    expect(ops.some((o) => o.entityId === task && isContentField('task', o.field))).toBe(false)
    expect(ops.some((o) => o.entity === 'project' && o.field === 'name')).toBe(false)
  })

  it('waits for the rows, survives an interruption and writes each value once', async () => {
    await imported()
    // The rows have not arrived on this device yet.
    const first = await writeImportContent('job1')
    expect(first.state).toBe('waiting')
    expect(first.written).toBe(0)
    // A reload: the values are still on this device.
    expect((await pendingJobs()).map((p) => p.jobId)).toEqual(['job1'])
    await syncNow()
    const second = await writeImportContent('job1')
    expect(second.state).toBe('done')
    await syncNow()
    const titles = uploadedOps().filter((o) => o.entity === 'task' && o.field === 'title' && o.entityId === '507cacc3-af8f-4efd-ba15-62cdb90a1626')
    expect(titles).toHaveLength(1)
    expect(await writeImportContent('job1')).toMatchObject({ state: 'none' })
  })

  it('writes what a failed job wrote and counts the rest', async () => {
    await imported()
    server.status = 'failed'
    server.items = server.items.filter((i) => i.entity !== 'task')
    await syncNow()
    const res = await writeImportContent('job1')
    expect(res.state).toBe('done')
    expect(res.written).toBeGreaterThan(0)
    expect(res.notImported).toBeGreaterThan(0)
  })

  it('waits while the job runs, and discards an undone job\'s content', async () => {
    await imported()
    server.status = 'running'
    expect((await writeImportContent('job1')).state).toBe('running')
    server.status = 'undone'
    await syncNow()
    expect((await writeImportContent('job1')).state).toBe('undone')
    await syncNow()
    expect(uploadedOps().some((o) => o.device !== 'import' && isContentField(o.entity, o.field) && o.value)).toBe(false)
    expect(await pendingJobs()).toEqual([])
    await savePending('job2', [])
    await discardPending('job2')
    expect(await pendingJobs()).toEqual([])
  })
})
