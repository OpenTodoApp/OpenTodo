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
    existing: 'skip' as 'skip' | 'overwrite',
    jobs: [] as { id: string; createdAt: number; options: { content?: string; clientToken?: string } }[],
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
        return { job: { id, status: server.status, options: { existing: server.existing, content: 'device' } } }
      },
      listImportJobs: async () => ({ jobs: structuredClone(server.jobs) }),
      importJobItems: async () => ({ items: structuredClone(server.items) }),
    },
  }
})

import { decryptValue, isEnvelope, ITERATION_LIMITS } from './crypto'
import { OP_CONTENT_FIELDS } from '../generated/opSchema'
import { db, useDatabase } from './db'
import { currentKey, enableEncryption, isContentField, loadEncryptionState } from './e2ee'
import { resetDeviceId } from './ops'
import { syncNow } from './sync'
import { prepareOutgoing } from './e2eeSync'
import { attachJob, discardPending, pendingJobs, prepareImport, saveDraft, splitOwnExport, writeImportContent } from './importContent'
import type { Entity } from './types'

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../../../internal/importer/testdata/readable-export')
const readable = (): Record<string, unknown> => JSON.parse(readFileSync(join(FIXTURES, 'export.json'), 'utf8'))

ITERATION_LIMITS.min = 1000
let run = 0

beforeEach(async () => {
  run++
  Object.assign(server, { log: [], seq: 0, record: null, calls: [], status: 'done', items: [], existing: 'skip', jobs: [], jobReads: 0 })
  useDatabase(`import-content-${run}`)
  resetDeviceId()
  await loadEncryptionState()
})

async function encrypted() {
  await enableEncryption('correct horse battery staple', { iterations: 1000 })
  await syncNow()
  return (await currentKey())!
}

/** A value of a content field that is content: anything but null, "" or an envelope (a custom field's number or checkbox aside). */
function plainContent(field: string, v: unknown): boolean {
  if (v === null || v === undefined || v === '' || isEnvelope(v)) return false
  return !(field.startsWith('fields.') && (typeof v === 'number' || typeof v === 'boolean'))
}

/** The content values an uploaded export document still carries, as `entity.field`. */
function plainInUpload(up: Record<string, unknown>): string[] {
  const out: string[] = []
  for (const [key, entity] of Object.entries(ALL_KINDS)) {
    for (const row of (up[key] as Record<string, unknown>[] | undefined) ?? []) {
      for (const [field, v] of Object.entries(row)) {
        if (field === 'fields') {
          for (const [fid, x] of Object.entries(v as Record<string, unknown>)) if (plainContent(`fields.${fid}`, x)) out.push(`${entity}.fields.${fid}`)
        } else if (field === 'appends') {
          for (const a of v as Record<string, unknown>[]) if (plainContent('appends', a.text) || Object.keys(a).some((k) => k !== 'id' && k !== 'text')) out.push(`${entity}.appends`)
        } else if (isContentField(entity, field) && plainContent(field, v)) out.push(`${entity}.${field}`)
      }
    }
  }
  return out
}

/** The ops that carry plaintext content. */
const plainOps = (ops: Op[]) => ops.filter((o) => isContentField(o.entity, o.field) && plainContent(o.field, o.value)).map((o) => `${o.entity}.${o.field}`)

const ALL_KINDS: Record<string, Entity> = {
  labels: 'label', places: 'place', projects: 'project', sections: 'section', fields: 'field', tasks: 'task', notes: 'note', comments: 'comment',
  reminders: 'reminder', views: 'view', rules: 'rule', themes: 'theme', objectives: 'objective', memory: 'memory', user_prefs: 'user_prefs',
  review: 'review', project_prefs: 'project_prefs', attachments: 'attachment', time_entries: 'time_entry',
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

const KINDS: Record<string, Entity> = { projects: 'project', sections: 'section', labels: 'label', fields: 'field', tasks: 'task', notes: 'note', comments: 'comment', places: 'place' }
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
    const up = JSON.parse(body)
    expect(plainInUpload(up)).toEqual([])
    for (const s of ['Secret annotation', 'From a guest', 'Secret.pdf']) expect(body).not.toContain(s)
    // Coordinates made of numbers are content: kept on the device, not uploaded.
    const kept = (entity: Entity, field: string) => split.values.filter((v) => v.entity === entity && v.field === field)
    expect(kept('place', 'geo').map((v) => v.value)).toEqual([{ lat: 45.4642, lon: 9.19 }])
    expect(kept('task', 'location').map((v) => v.value)).toEqual([{ lat: 45.4642, lon: 9.19 }])
    expect(kept('task', 'origin')).toHaveLength(1)
    expect(up.places[0].geo).toBeUndefined()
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

  it('drops containers of the wrong shape, numbers-only content and a template\'s extra keys', () => {
    const env = `enc:v1:${'E'.repeat(40)}`
    const { structure, values } = splitOwnExport({
      format: 'opentodo-export', version: 1, template: { day: '2026-12-01', name: 'Secret template' },
      tasks: [
        { id: 't1', fields: ['Secret list'], appends: { a1: 'Secret map' }, location: { lat: 1, lon: 2 }, origin: { lat: 3 } },
        { id: 't2', fields: 'Secret string', appends: [{ id: 'a2', text: '' }, { id: 'a3', text: env, extra: 'Secret extra' }, { id: 'a4', text: 'Secret append' }, 'Secret entry', { text: 'Secret no id' }] },
      ],
      notes: [{ id: 'n1', appends: 'Secret note appends' }],
      places: [{ id: 'p1', geo: { lat: 1, lon: 2 }, name: 7 }],
      fields: [{ id: 'f1', options: ['A', 'B'] }],
    })
    const body = JSON.stringify(structure)
    expect(body).not.toContain('Secret')
    expect(plainInUpload(structure)).toEqual([])
    expect(structure.template).toEqual({ day: '2026-12-01' })
    const [t1, t2] = structure.tasks as Record<string, unknown>[]
    expect(t1).toEqual({ id: 't1' })
    expect(t2).toEqual({ id: 't2', appends: [{ id: 'a3', text: env }] })
    expect((structure.notes as unknown[])[0]).toEqual({ id: 'n1' })
    expect((structure.places as unknown[])[0]).toEqual({ id: 'p1' })
    expect(values.map((v) => `${v.entity}.${v.field}`).sort()).toEqual(['field.options', 'place.geo', 'place.name', 'task.appends.a4', 'task.location', 'task.origin'].sort())
    expect(values.find((v) => v.field === 'options')?.value).toBe('A\nB')
  })
})

describe('the content phase (design D4)', () => {
  async function imported() {
    const key = await encrypted()
    const prepared = await prepareImport(new File([JSON.stringify(readable())], 'export.json'), {}, true)
    const split = prepared.split!
    // Saved before the request, then given its job (D5).
    const { clientToken } = await saveDraft(split, prepared.options)
    serverImports(JSON.parse(await prepared.file.text()), KINDS)
    await attachJob(clientToken, 'job1')
    return { key, split }
  }

  it('writes the file\'s text sealed, and the server stores none in plaintext', async () => {
    const { key, split } = await imported()
    await syncNow()
    const res = await writeImportContent('job1')
    expect(res.state).toBe('done')
    expect(res.written).toBeGreaterThan(5)
    await syncNow()
    expect(plainOps(uploadedOps())).toEqual([])
    const content = uploadedOps().filter((o) => isContentField(o.entity, o.field) && isEnvelope(o.value))
    expect(content.length).toBeGreaterThan(5)
    const sealed = (entity: Entity, id: string, field: string) => {
      const op = content.filter((o) => o.entity === entity && o.entityId === id && o.field === field).at(-1)!
      return decryptValue(key, entity, id, field, op.value as string, op.ts)
    }
    expect(await sealed('task', '507cacc3-af8f-4efd-ba15-62cdb90a1626', 'title')).toBe('Prune the roses')
    expect(await sealed('task', '507cacc3-af8f-4efd-ba15-62cdb90a1626', 'fields.8f0d61a4-5e0e-4a43-9a52-1f4c7f0e0a11')).toBe('Garden centre')
    expect(await sealed('project', '2d0e1176-7a5f-49ae-8e4b-690b35b92f2c', 'name')).toBe('Garden')
    const comment = (readable().comments as Record<string, string>[])[0]
    expect(await sealed('comment', comment.id, 'body')).toBe(comment.body)
    const place = (readable().places as Record<string, string>[])[0]
    expect(JSON.parse(await sealed('place', place.id, 'geo'))).toEqual({ lat: 45.4642, lon: 9.19 })
    expect(plainOps(server.log)).toEqual([])
    expect(split.values.length).toBeGreaterThan(10)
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
    const { clientToken } = await saveDraft({ structure: {}, values: [], left: { routines: 0, attachments: 0, guestReplies: 0 }, titles: {} }, {})
    await discardPending(clientToken)
    expect(await pendingJobs()).toEqual([])
  })
})

describe('a hostile server (design D4)', () => {
  const T1 = '507cacc3-af8f-4efd-ba15-62cdb90a1626'
  const P = '2d0e1176-7a5f-49ae-8e4b-690b35b92f2c'

  async function setUp(existing: 'skip' | 'overwrite' = 'skip') {
    await encrypted()
    const prepared = await prepareImport(new File([JSON.stringify(readable())], 'export.json'), { existing }, true)
    const options = await saveDraft(prepared.split!, prepared.options)
    serverImports(JSON.parse(await prepared.file.text()), KINDS)
    await attachJob(options.clientToken, 'job1')
    await syncNow()
    return { prepared, options }
  }
  const wrote = (entity: Entity, id: string) => uploadedOps().some((o) => o.entity === entity && o.entityId === id && isContentField(entity, o.field) && o.device !== 'import')

  it('ignores "updated" when the job did not overwrite', async () => {
    await setUp()
    server.items = server.items.map((i) => ({ ...i, action: 'updated' }))
    const res = await writeImportContent('job1')
    expect(res.written).toBe(0)
    await syncNow()
    expect(wrote('task', T1)).toBe(false)
  })

  it('ignores "updated" when the server claims an overwrite this device did not ask for', async () => {
    await setUp()
    server.existing = 'overwrite'
    server.items = server.items.map((i) => ({ ...i, action: 'updated' }))
    expect((await writeImportContent('job1')).written).toBe(0)
  })

  it('writes nothing of an overwrite into a project the server makes shared (the probe)', async () => {
    await setUp('overwrite')
    server.existing = 'overwrite'
    server.items = server.items.map((i) => ({ ...i, action: 'updated' }))
    await db.memberships.put({ projectId: P, role: 'editor', ownerId: 'other', members: [] } as never)
    const res = await writeImportContent('job1')
    expect(res.notImported).toBeGreaterThan(0)
    await syncNow()
    expect(plainOps(uploadedOps())).toEqual([])
    expect(wrote('task', T1)).toBe(false)
    expect(wrote('project', P)).toBe(false)
  })

  it('uploads the content sealed when a membership arrives between the write and the push', async () => {
    await setUp()
    const res = await writeImportContent('job1')
    expect(res.written).toBeGreaterThan(5)
    const queued = (await db.outbox.toArray()).filter((o) => isContentField(o.entity, o.field))
    expect(queued.length).toBeGreaterThan(5)
    expect(queued.every((o) => o.seal === true)).toBe(true)
    // The server makes the file's project shared before this device uploads.
    await db.memberships.put({ projectId: P, role: 'editor', ownerId: 'other', members: [] } as never)
    await syncNow()
    expect(plainOps(uploadedOps())).toEqual([])
    // Held sealed, never dropped: the device and the server keep the same value.
    const title = uploadedOps().find((o) => o.entity === 'task' && o.entityId === T1 && o.field === 'title' && o.device !== 'import')
    expect(isEnvelope(title?.value)).toBe(true)
    expect((await db.tasks.get(T1))?.title).toBe('Prune the roses')
    // The mark is local: it never goes on the wire.
    expect(uploadedOps().some((o) => 'seal' in o)).toBe(false)
    // Content still personal (a label) went up sealed.
    expect(uploadedOps().some((o) => o.entity === 'label' && o.field === 'name' && isEnvelope(o.value))).toBe(true)
  })

  it('seals a marked op whose target turned shared, and keeps its project sealed (prepareOutgoing)', async () => {
    await setUp()
    await db.memberships.put({ projectId: P, role: 'editor', ownerId: 'other', members: [] } as never)
    const op = { id: 'x1', entity: 'task' as const, entityId: T1, field: 'title', value: 'Prune the roses', ts: Date.now(), device: 'd' }
    const out = await prepareOutgoing([{ ...op, seal: true }, { ...op, id: 'x2', entity: 'label' as const, entityId: 'l1', field: 'color', value: '#fff' }])
    expect(out.map((o) => o.id)).toEqual(['x1', 'x2'])
    expect(isEnvelope(out[0].value)).toBe(true)
    expect(out.some((o) => 'seal' in o)).toBe(false)
    // A later ordinary edit of the same project stays sealed too (personal-stays-sealed).
    expect(isEnvelope((await prepareOutgoing([{ ...op, id: 'x3' }]))[0].value)).toBe(true)
  })

  it('writes an "updated" item\'s differing values under overwrite', async () => {
    await setUp('overwrite')
    server.existing = 'overwrite'
    server.items = server.items.map((i) => ({ ...i, action: 'updated' }))
    const res = await writeImportContent('job1')
    expect(res.written).toBeGreaterThan(5)
  })

  it('writes a "created" item\'s field only while it is empty: a replayed list or a later edit is kept', async () => {
    const { prepared } = await setUp()
    expect((await writeImportContent('job1')).state).toBe('done')
    await syncNow()
    await db.tasks.update(T1, { title: 'Edited by me' })
    // The same values come back for the same finished job (a leftover record, a replayed list).
    const again1 = await saveDraft(prepared.split!, prepared.options)
    await attachJob(again1.clientToken, 'job1')
    const again = await writeImportContent('job1')
    expect(again.written).toBe(0)
    expect(again.notImported).toBeGreaterThan(0)
    expect((await db.tasks.get(T1))?.title).toBe('Edited by me')
  })

  it('writes nothing to a "created" item in a shared project, even the file\'s own', async () => {
    await setUp()
    // A hostile server sends a membership for the file's project.
    await db.memberships.put({ projectId: P, role: 'editor', ownerId: 'other', members: [] } as never)
    const res = await writeImportContent('job1')
    expect(res.notImported).toBeGreaterThan(0)
    await syncNow()
    expect(wrote('task', T1)).toBe(false)
    expect(wrote('project', P)).toBe(false)
    expect(plainOps(uploadedOps())).toEqual([])
  })

  it('does not follow a row the server moved into a shared project', async () => {
    await setUp()
    await db.memberships.put({ projectId: 'shared-1', role: 'editor', ownerId: 'other', members: [] } as never)
    server.log.push({ id: 'move', entity: 'task', entityId: T1, field: 'project_id', value: 'shared-1', ts: Date.now() + 1000, device: 'import', seq: ++server.seq })
    await syncNow()
    expect((await db.tasks.get(T1))?.project_id).toBe('shared-1')
    const res = await writeImportContent('job1')
    expect(res.notImported).toBeGreaterThan(0)
    await syncNow()
    expect(wrote('task', T1)).toBe(false)
  })

  it('writes once when two screens or tabs run the content phase together', async () => {
    await setUp()
    const [a, b] = await Promise.all([writeImportContent('job1'), writeImportContent('job1')])
    expect([a.state, b.state].sort()).toEqual(['done', 'running'])
    await syncNow()
    const titles = uploadedOps().filter((o) => o.entity === 'task' && o.entityId === T1 && o.field === 'title')
    expect(titles).toHaveLength(1)
  })

  it('finds the job of a record whose start request never answered by its token only', async () => {
    await encrypted()
    const prepared = await prepareImport(new File([JSON.stringify(readable())], 'export.json'), {}, true)
    expect(prepared.options.clientToken).toBeUndefined()
    const { clientToken } = await saveDraft(prepared.split!, prepared.options)
    await saveDraft(prepared.split!, prepared.options)
    serverImports(JSON.parse(await prepared.file.text()), KINDS)
    expect(await pendingJobs()).toEqual([])
    // Another recent job, of this device or another, is never claimed.
    server.jobs = [{ id: 'job0', createdAt: Date.now(), options: { content: 'device' } }, { id: 'job1', createdAt: Date.now(), options: { content: 'device', clientToken } }]
    expect((await pendingJobs()).map((p) => p.jobId)).toEqual(['job1'])
    await syncNow()
    expect((await writeImportContent('job1')).state).toBe('done')
    expect((await pendingJobs()).map((p) => p.jobId)).toEqual([])
  })

  it('writes the job of an attempt whose answer was lost, not the retry\'s (a fresh token per attempt)', async () => {
    await encrypted()
    const prepared = await prepareImport(new File([JSON.stringify(readable())], 'export.json'), {}, true)
    // Attempt 1: the server creates job1, the answer is lost.
    const first = await saveDraft(prepared.split!, prepared.options)
    serverImports(JSON.parse(await prepared.file.text()), KINDS)
    // Attempt 2: job2 finds everything existing and writes nothing.
    const second = await saveDraft(prepared.split!, prepared.options)
    expect(second.clientToken).not.toBe(first.clientToken)
    await attachJob(second.clientToken, 'job2')
    server.jobs = [{ id: 'job1', createdAt: Date.now(), options: { content: 'device', clientToken: first.clientToken } }, { id: 'job2', createdAt: Date.now(), options: { content: 'device', clientToken: second.clientToken } }]
    expect((await pendingJobs()).map((p) => p.jobId).sort()).toEqual(['job1', 'job2'])
    await syncNow()
    const job1Items = server.items
    server.items = []
    expect((await writeImportContent('job2')).written).toBe(0)
    server.items = job1Items
    expect((await writeImportContent('job1')).written).toBeGreaterThan(5)
    expect((await db.tasks.get(T1))?.title).toBe('Prune the roses')
    expect(await pendingJobs()).toEqual([])
  })
})

describe('every content field (design D1)', () => {
  const COLLECTION: Partial<Record<Entity, string>> = Object.fromEntries(Object.entries(ALL_KINDS).map(([k, e]) => [e, k]))
  const env = `enc:v1:${'F'.repeat(40)}`
  const shapes: unknown[] = ['plain', { lat: 45.46, lon: 9.19 }, { kind: 'url' }, 5, true, ['a'], [], {}, [1, 2]]
  const kept: unknown[] = [null, '', env]

  it('keeps every content value of every kind on the device, whatever its shape', () => {
    let n = 0
    for (const [entity, list] of Object.entries(OP_CONTENT_FIELDS) as [Entity, readonly string[]][]) {
      const key = COLLECTION[entity]
      if (!key || entity === 'rule' || entity === 'attachment') continue // not imported (frames, slots) or left out whole
      // A comment with a guest's name is left out whole (the guest-reply test above).
      for (const field of [...list, ...(entity === 'task' ? ['fields.x1'] : [])].filter((f) => !(entity === 'comment' && f === 'guest_name'))) {
        for (const v of [...shapes, ...kept]) {
          const row: Record<string, unknown> = field.startsWith('fields.') ? { id: 'r1', fields: { x1: v } } : { id: 'r1', [field]: v }
          const { structure, values } = splitOwnExport({ format: 'opentodo-export', version: 1, [key]: [row] })
          const up = (structure[key] as Record<string, unknown>[])[0]
          const upValue = field.startsWith('fields.') ? (up.fields as Record<string, unknown>)?.x1 : up[field]
          const number = typeof v === 'number' || typeof v === 'boolean'
          const stays = kept.includes(v) || (field.startsWith('fields.') && number) || (entity === 'field' && field === 'options' && Array.isArray(v) && v.every((x) => typeof x !== 'string'))
          expect([entity, field, v, stays ? upValue : undefined]).toEqual([entity, field, v, stays ? upValue : undefined])
          if (stays) expect(values).toEqual([])
          else {
            expect(upValue, `${entity}.${field} = ${JSON.stringify(v)}`).toBeUndefined()
            expect(values.map((x) => x.field)).toEqual([field])
          }
          expect(plainInUpload(structure)).toEqual([])
          n++
        }
      }
    }
    expect(n).toBeGreaterThan(300)
  })
})
