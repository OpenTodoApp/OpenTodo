// Personal projects stay sealed on the device (OpenSpec change
// personal-stays-sealed): once a device of an encrypted account has held a
// project as personal, its content leaves the device only as ciphertext, until
// the person turns encryption off there. One in-memory server stores ops as
// received and sends the memberships it is given with every answer, through
// the real sync loop and real encryption.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyRecord } from './crypto'
import type { Membership, Op } from './types'

const { server, MockApiError } = vi.hoisted(() => {
  class MockApiError extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message)
    }
  }
  const server = {
    log: [] as (Op & { seq: number })[],
    seq: 0,
    record: null as KeyRecord | null,
    calls: [] as Op[][],
    /** Sent with every answer once set. */
    memberships: undefined as Membership[] | undefined,
    /** Memberships from this call on (1-based), to land between two requests of one exchange. */
    membershipsFrom: null as { call: number; list: Membership[] } | null,
    generation: undefined as string | undefined,
  }
  return { server, MockApiError }
})

vi.mock('./api', () => ({
  ApiError: MockApiError,
  api: {
    sync: async (device: string, cursor: number, ops: Op[]) => {
      server.calls.push(structuredClone(ops))
      for (const op of ops) if (!server.log.some((o) => o.id === op.id)) server.log.push({ ...structuredClone(op), seq: ++server.seq })
      if (server.membershipsFrom && server.calls.length >= server.membershipsFrom.call) server.memberships = server.membershipsFrom.list
      return {
        applied: ops.length, ops: server.log.filter((o) => o.seq > cursor && o.device !== device), cursor: server.seq, hasMore: false, serverTime: Date.now(), rejected: [],
        ...(server.memberships ? { memberships: structuredClone(server.memberships) } : {}),
        ...(server.generation ? { generation: server.generation } : {}),
      }
    },
    encryptionKeys: async () => {
      if (!server.record) throw new MockApiError(404, 'encryption_disabled', 'not enabled')
      return { keys: structuredClone(server.record) }
    },
    putEncryptionKeys: async (r: KeyRecord) => {
      server.record = { ...r, createdAt: server.record?.createdAt ?? Date.now(), updatedAt: Date.now() }
      return { keys: structuredClone(server.record) }
    },
    deleteEncryptionKeys: async () => {
      server.record = null
    },
    listNotifications: async () => ({ notifications: [], unread: 0 }),
  },
}))

import { decryptValue, isEnvelope, ITERATION_LIMITS } from './crypto'
import { db, useDatabase } from './db'
import { currentKey, disableEncryption, enableEncryption, isContentField, loadEncryptionState, unlock } from './e2ee'
import { prepareOutgoing, startMigration } from './e2eeSync'
import { mutate, resetDeviceId } from './ops'
import { syncNow } from './sync'
import { BATCH } from './outboxBatches'

ITERATION_LIMITS.min = 1000
const PASS = 'correct horse battery staple'
const HOME = 'p-home'
let run = 0

const shared = (projectId: string): Membership => ({ projectId, role: 'editor', ownerId: 'other', members: [] })
const sentSince = (n: number) => server.calls.slice(n).flat()
/** Content ops that left the device in plaintext. */
const plaintext = (ops: Op[]) => ops.filter((o) => isContentField(o.entity, o.field) && typeof o.value === 'string' && o.value !== '' && !isEnvelope(o.value))

async function device(name: string) {
  useDatabase(`sealed-${run}-${name}`)
  resetDeviceId()
  await loadEncryptionState()
}

/** An encrypted account whose device holds "Home" with a task, a section, a note and a comment. */
async function encryptedWithHome() {
  await device('A')
  await mutate('project', HOME, { name: 'Home', color: '#22c55e', position: 1, archived: false, parent_id: null, created_at: 1, deleted_at: null })
  await mutate('task', 't1', { title: 'Fix the boiler', project_id: HOME, parent_id: null, position: 1, created_at: 1, completed_at: null, deleted_at: null })
  await mutate('section', 's1', { name: 'Kitchen', project_id: HOME, position: 1, created_at: 1, deleted_at: null })
  await mutate('note', 'n1', { title: 'Boiler model', project_id: HOME, created_at: 1, deleted_at: null })
  await mutate('comment', 'c1', { body: 'Call on Monday', task_id: 't1', author_id: 'me', created_at: 1, deleted_at: null })
  await syncNow()
  await enableEncryption(PASS, { iterations: 1000 })
  await startMigration('encrypt')
  await syncNow()
}

/** Ordinary edits of every kind in "Home". */
async function editHome(tag: string) {
  await mutate('task', 't1', { title: `Boiler ${tag}` })
  await mutate('section', 's1', { name: `Kitchen ${tag}` })
  await mutate('note', 'n1', { title: `Model ${tag}` })
  await mutate('comment', 'c1', { body: `Monday ${tag}` })
}

beforeEach(() => {
  run++
  Object.assign(server, { log: [], seq: 0, record: null, calls: [], memberships: undefined, membershipsFrom: null, generation: undefined })
})

describe('a project held as personal', () => {
  it('uploads edits sealed when a membership arrives between the edit and the upload', async () => {
    await encryptedWithHome()
    await editHome('one')
    // The membership lands in local data before the queued edits are prepared.
    await db.memberships.put(shared(HOME))
    const n = server.calls.length
    await syncNow()
    const sent = sentSince(n)
    expect(sent.filter((o) => isContentField(o.entity, o.field)).length).toBeGreaterThanOrEqual(4)
    expect(plaintext(sent)).toEqual([])
    const key = (await currentKey())!
    const title = sent.find((o) => o.entity === 'task' && o.field === 'title')!
    expect(await decryptValue(key, 'task', 't1', 'title', title.value as string, title.ts)).toBe('Boiler one')
    expect((await db.tasks.get('t1'))?.title).toBe('Boiler one')
  })

  it('keeps sealing later edits after a sync response lists a membership', async () => {
    await encryptedWithHome()
    server.memberships = [shared(HOME)]
    await syncNow()
    expect(await db.memberships.get(HOME)).toBeTruthy()
    const n = server.calls.length
    await editHome('two')
    await mutate('task', 't2', { title: 'New task in Home', project_id: HOME, position: 2, created_at: 2, deleted_at: null })
    await syncNow()
    expect(sentSince(n).filter((o) => isContentField(o.entity, o.field)).length).toBeGreaterThanOrEqual(5)
    expect(plaintext(sentSince(n))).toEqual([])
  })

  it('stays sealed across batch boundaries when the membership arrives with the first batch', async () => {
    await encryptedWithHome()
    for (let i = 0; i < BATCH + 50; i++) await mutate('task', `b${i}`, { title: `Task ${i}`, project_id: HOME, position: i, created_at: 3, deleted_at: null })
    server.membershipsFrom = { call: server.calls.length + 1, list: [shared(HOME)] }
    const n = server.calls.length
    await syncNow()
    expect(server.calls.length - n).toBeGreaterThanOrEqual(2)
    expect(sentSince(n).filter((o) => o.field === 'title').length).toBe(BATCH + 50)
    expect(plaintext(sentSince(n))).toEqual([])
  })

  it('writes no plaintext back in the re-write job or its catch-up', async () => {
    await encryptedWithHome()
    server.memberships = [shared(HOME)]
    await syncNow()
    const n = server.calls.length
    await startMigration('encrypt')
    await syncNow()
    await syncNow()
    expect(plaintext(sentSince(n))).toEqual([])
  })

  it('re-sends sealed after a server restore that lists a membership', async () => {
    await encryptedWithHome()
    server.generation = 'before'
    await editHome('three')
    await syncNow()
    const record = server.record
    server.log = []
    server.seq = 0
    server.record = record
    server.generation = 'restored'
    server.memberships = [shared(HOME)]
    const n = server.calls.length
    await syncNow()
    await syncNow()
    const resent = sentSince(n).filter((o) => isContentField(o.entity, o.field))
    expect(resent.length).toBeGreaterThan(0)
    expect(plaintext(resent)).toEqual([])
  })

  it('never puts the list on the wire', async () => {
    await encryptedWithHome()
    expect(JSON.stringify(server.calls)).not.toContain('sealedProjects')
  })
})

describe('shared projects and the person\'s own choice', () => {
  it('keeps a project first received with its membership plaintext', async () => {
    await encryptedWithHome()
    // Another account shares "Team": its rows and its membership arrive together.
    const ts = Date.now()
    server.log.push({ id: 'o1', entity: 'project', entityId: 'p-team', field: 'name', value: 'Team', ts, device: 'other', seq: ++server.seq })
    server.log.push({ id: 'o2', entity: 'task', entityId: 'tt', field: 'project_id', value: 'p-team', ts, device: 'other', seq: ++server.seq })
    server.log.push({ id: 'o3', entity: 'task', entityId: 'tt', field: 'title', value: 'Team task', ts, device: 'other', seq: ++server.seq })
    server.memberships = [shared('p-team')]
    await syncNow()
    expect((await db.tasks.get('tt'))?.title).toBe('Team task')
    const n = server.calls.length
    await mutate('task', 'tt', { title: 'Team task, edited' })
    await syncNow()
    await syncNow()
    expect(sentSince(n).find((o) => o.entityId === 'tt' && o.field === 'title')?.value).toBe('Team task, edited')
    // "Home" stays sealed meanwhile.
    await mutate('task', 't1', { title: 'Still private' })
    await syncNow()
    expect(plaintext(sentSince(n)).map((o) => o.entityId)).toEqual(['tt'])
  })

  it('keeps a new device of the account plaintext in a project shared with it', async () => {
    await encryptedWithHome()
    const ts = Date.now()
    server.log.push({ id: 'o1', entity: 'project', entityId: 'p-team', field: 'name', value: 'Team', ts, device: 'other', seq: ++server.seq })
    server.log.push({ id: 'o2', entity: 'task', entityId: 'tt', field: 'project_id', value: 'p-team', ts, device: 'other', seq: ++server.seq })
    server.memberships = [shared('p-team')]
    await device('B')
    await unlock(PASS, 'passphrase')
    await syncNow()
    expect(await db.projects.get('p-team')).toBeTruthy()
    const n = server.calls.length
    await mutate('task', 'tt', { title: 'From the new device' })
    await syncNow()
    expect(sentSince(n).find((o) => o.entityId === 'tt' && o.field === 'title')?.value).toBe('From the new device')
  })

  it('returns to plaintext only when the person turns encryption off on the device', async () => {
    await encryptedWithHome()
    server.memberships = [shared(HOME)]
    await syncNow()
    await disableEncryption()
    await startMigration('decrypt')
    await syncNow()
    const n = server.calls.length
    await mutate('task', 't1', { title: 'Shared now' })
    await syncNow()
    expect(sentSince(n).find((o) => o.entityId === 't1' && o.field === 'title')?.value).toBe('Shared now')
    // Turning encryption on again: "Home" is shared by then, and stays plaintext.
    await enableEncryption(PASS, { iterations: 1000 })
    await syncNow()
    const m = server.calls.length
    await mutate('task', 't1', { title: 'Still shared' })
    await syncNow()
    expect(sentSince(m).find((o) => o.entityId === 't1' && o.field === 'title')?.value).toBe('Still shared')
  })

  it('leaves a plain account unchanged', async () => {
    await device('plain')
    await mutate('project', HOME, { name: 'Home', position: 1, created_at: 1, deleted_at: null })
    const out = await prepareOutgoing([{ id: 'x', entity: 'project', entityId: HOME, field: 'name', value: 'Home', ts: 1, device: 'd' }])
    expect(out[0].value).toBe('Home')
    expect(await db.meta.get('e2ee.sealedProjects')).toBeUndefined()
  })
})
