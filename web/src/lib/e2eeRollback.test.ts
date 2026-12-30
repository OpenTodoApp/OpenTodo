// Rollback of encrypted content (OpenSpec change e2ee-rollback, design D4 and
// D6): a hostile server serves an older ciphertext of a field again, or an
// older key record. Devices share one in-memory server that stores ops exactly
// as received; the tests play the hostile server by adding ops to its log.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyRecord } from './crypto'
import type { Op } from './types'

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
    /** The log generation; a new value means "restored from a backup". */
    generation: undefined as string | undefined,
    calls: [] as Op[][],
  }
  return { server, MockApiError }
})

vi.mock('./api', () => ({
  ApiError: MockApiError,
  api: {
    sync: async (device: string, cursor: number, ops: Op[]) => {
      server.calls.push(structuredClone(ops))
      let applied = 0
      for (const op of ops) {
        if (server.log.some((o) => o.id === op.id)) continue
        server.log.push({ ...structuredClone(op), seq: ++server.seq })
        applied++
      }
      return { applied, ops: server.log.filter((o) => o.seq > cursor && o.device !== device), cursor: server.seq, hasMore: false, serverTime: Date.now(), rejected: [], ...(server.generation ? { generation: server.generation } : {}) }
    },
    encryptionKeys: async () => {
      if (!server.record) throw new MockApiError(404, 'encryption_disabled', 'not enabled')
      return { keys: structuredClone(server.record) }
    },
    putEncryptionKeys: async (r: KeyRecord) => {
      if (r.version !== (server.record?.version ?? 0) + 1) throw new MockApiError(409, 'encryption_conflict', 'conflict')
      // As internal/e2ee Store.Put: a replacing record keeps the creation time,
      // unless it claims a later enablement than the stored one.
      const keep = server.record && !((r.createdAt ?? 0) > (server.record.createdAt ?? 0))
      server.record = { ...r, createdAt: keep ? server.record!.createdAt : Math.max(Date.now(), (r.createdAt ?? 0) + 1) + server.seq, updatedAt: Date.now() }
      return { keys: structuredClone(server.record) }
    },
    deleteEncryptionKeys: async () => {
      server.record = null
    },
    purgeEncryptionHistory: async () => ({ purged: 0, notice: '' }),
    listNotifications: async () => ({ notifications: [], unread: 0 }),
  },
}))

import { encryptValue, encryptValueV2, isEnvelope, ITERATION_LIMITS, PREFIX_V1, PREFIX_V2, stampOf } from './crypto'
import { openKeyRecordSeal, sealKeyRecord } from './recordSeal'
import { db, getMeta, setMeta, useDatabase } from './db'
import {
  cachedRecord, changePassphrase, clearOlderVersions, currentKey, decryptChanges, displayValue, enableEncryption, encryptionSnapshot, loadEncryptionState, lock,
  MAX_OLDER_VERSIONS, olderCount, olderVersionItems, olderVersions, recordOlderVersions, recordSeals, refreshFromServer, resetPassphrase, restoreKeyRecord, reuploadKeyRecord, unlock, UNDECRYPTABLE,
} from './e2ee'
import { WRITE_V2 } from './e2eeEnvelope'
import { catchUpEncryption, decryptIncoming, olderVersion, prepareOutgoing } from './e2eeSync'
import { mutate, resetDeviceId } from './ops'
import { syncNow, syncSnapshot } from './sync'
import { nextMillisecond } from '../test/clock'

const PASS = 'correct horse battery staple'
const FAST = { iterations: 1000 }
ITERATION_LIMITS.min = 1000
let run = 0

async function on(name: string) {
  useDatabase(`rollback-${run}-${name}`)
  resetDeviceId()
  await loadEncryptionState()
}

beforeEach(() => {
  run++
  server.log = []
  server.seq = 0
  server.record = null
  server.generation = undefined
  server.calls = []
})

let lastRecovery = ''
const recoveryOf = async () => lastRecovery

/** Device A of an encrypted account with one task, unlocked. */
async function account() {
  await on('A')
  lastRecovery = (await enableEncryption(PASS, FAST)).recoveryKey
  await mutate('task', 't1', { title: 'Seed', project_id: null, parent_id: null, priority: 4, position: 1, created_at: 1, completed_at: null, deleted_at: null })
  await syncNow()
  return (await currentKey())!
}

let n = 0
/** An op as the server serves it, by device W (a device of the writer release) unless named. */
function serve(field: string, value: string, ts: number, device = 'W'): Op {
  const op: Op = { id: `srv-${++n}`, entity: 'task', entityId: 't1', field, value, ts, device }
  server.log.push({ ...op, seq: ++server.seq })
  return op
}

const title = async () => (await db.tasks.get('t1'))?.title
const clockOf = async () => (await db.tasks.get('t1'))?._clock?.title?.ts

describe('rollback of a content value (D4)', () => {
  it('refuses an older ciphertext replayed under a newer timestamp and keeps the value', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    const old = await encryptValueV2(key, t0, 'task', 't1', 'title', 'Last month')
    serve('title', old, t0)
    serve('title', await encryptValueV2(key, t0 + 1000, 'task', 't1', 'title', 'Now'), t0 + 1000)
    await syncNow()
    expect(await title()).toBe('Now')
    expect((await db.tasks.get('t1'))?._e2ee?.v2?.title).toBe(true)
    // The attack: last month's ciphertext inside an op with a later timestamp.
    const replay = serve('title', old, t0 + 5000)
    await syncNow()
    expect(await title()).toBe('Now')
    expect(await clockOf()).toBe(t0 + 1000)
    expect(encryptionSnapshot().olderVersions).toBe(1)
    expect((await olderVersions()).map((o) => [o.entity, o.entityId, o.field, o.op])).toEqual([['task', 't1', 'title', replay.id]])
    // Settings → Clear forgets the list only.
    await clearOlderVersions()
    expect(encryptionSnapshot().olderVersions).toBe(0)
    expect(await title()).toBe('Now')
  })

  it('lets a replay with its original timestamp lose quietly', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    const old = await encryptValueV2(key, t0, 'task', 't1', 'title', 'Last month')
    serve('title', old, t0)
    serve('title', await encryptValueV2(key, t0 + 1000, 'task', 't1', 'title', 'Now'), t0 + 1000)
    await syncNow()
    serve('title', old, t0)
    await syncNow()
    expect(await title()).toBe('Now')
    expect(await olderVersions()).toEqual([])
  })

  it('refuses a downgrade to v1 over a value held as v2 (writer release)', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    serve('title', await encryptValueV2(key, t0, 'task', 't1', 'title', 'Now'), t0)
    await syncNow()
    const down: Op = { id: 'down', entity: 'task', entityId: 't1', field: 'title', value: await encryptValue(key, 'task', 't1', 'title', 'Older, as v1'), ts: t0 + 5000, device: 'W' }
    const inc = await decryptIncoming([down], { downgrade: true })
    expect(inc.ops).toEqual([])
    expect(inc.refused.map((r) => r.op)).toEqual(['down'])
    // In the same batch after a v2 value too.
    const v2: Op = { id: 'v2', entity: 'task', entityId: 't1', field: 'title', value: await encryptValueV2(key, t0 + 6000, 'task', 't1', 'title', 'Newer'), ts: t0 + 6000, device: 'W' }
    const later: Op = { ...down, id: 'down2', ts: t0 + 7000 }
    const both = await decryptIncoming([v2, later], { downgrade: true })
    expect(both.ops.map((o) => o.id)).toEqual(['v2'])
    expect(both.refused.map((r) => r.op)).toEqual(['down2'])
  })

  it('applies v1 over v2 in the reader release, where honest writers still write v1', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    serve('title', await encryptValueV2(key, t0, 'task', 't1', 'title', 'Now'), t0)
    await syncNow()
    serve('title', await encryptValue(key, 'task', 't1', 'title', 'From an older ot'), t0 + 5000)
    await syncNow()
    expect(await title()).toBe(WRITE_V2 ? 'Now' : 'From an older ot')
    expect((await db.tasks.get('t1'))?._e2ee?.v2?.title).toBe(WRITE_V2 ? true : undefined)
  })

  it('a new device accepts every winning authentic value, except a v1 over a value it holds as v2', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    serve('title', await encryptValue(key, 'task', 't1', 'title', 'v1 first'), t0)
    serve('title', await encryptValueV2(key, t0 + 1000, 'task', 't1', 'title', 'v2 later'), t0 + 1000)
    serve('description', await encryptValue(key, 'task', 't1', 'description', 'a v1 note'), t0 + 2000)
    await on('C')
    await unlock(PASS, 'passphrase')
    await syncNow()
    expect(await title()).toBe('v2 later')
    expect((await db.tasks.get('t1'))?.description).toBe('a v1 note')
    // The new device held the title as v2 (device A wrote it): from the writer
    // release the v1 title after it is a downgrade; the description it never held.
    expect((await olderVersions()).map((o) => o.field)).toEqual(WRITE_V2 ? ['title'] : [])
  })

  it('two devices that refuse the same op keep the same value, and the next edit converges', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    const old = await encryptValueV2(key, t0, 'task', 't1', 'title', 'Last month')
    serve('title', old, t0)
    serve('title', await encryptValueV2(key, t0 + 1000, 'task', 't1', 'title', 'Now'), t0 + 1000)
    await syncNow()
    await on('B')
    await unlock(PASS, 'passphrase')
    await syncNow()
    serve('title', old, t0 + 5000)
    await syncNow()
    expect(await title()).toBe('Now')
    await on('A')
    await syncNow()
    expect(await title()).toBe('Now')
    // An edit on A after the refusal reaches B.
    await nextMillisecond()
    await mutate('task', 't1', { title: 'Edited on A' })
    await syncNow()
    await on('B')
    await syncNow()
    expect(await title()).toBe('Edited on A')
  })

  it('records each refused op once, at most MAX_OLDER_VERSIONS', async () => {
    await on('A')
    const one = { entity: 'task' as const, entityId: 't1', field: 'title', op: 'x', at: 1 }
    await recordOlderVersions([one])
    await recordOlderVersions([one])
    expect((await olderVersions()).length).toBe(1)
    await recordOlderVersions(Array.from({ length: MAX_OLDER_VERSIONS + 5 }, (_, i) => ({ ...one, op: `o${i}` })))
    const list = await olderVersions()
    expect(list.length).toBe(MAX_OLDER_VERSIONS)
    expect(list[list.length - 1].op).toBe(`o${MAX_OLDER_VERSIONS + 4}`)
    // Settings counts values, not ops: all of these are one task's title.
    expect(olderCount(list)).toBe(1)
    expect(encryptionSnapshot().olderVersions).toBe(1)
    expect(olderCount([...list, { ...one, field: 'description', op: 'd' }])).toBe(2)
    expect((await olderVersionItems()).map((o) => o.name)).toEqual(['Untitled'])
  })

  it('checks the stamp without a key, before decrypting', () => {
    const v2 = 'enc:v2:' + btoa(String.fromCharCode(0, 0, 0, 0, 0, 0, 0, 5, ...new Array(36).fill(1))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const op = (value: string, ts: number): Op => ({ id: 'o', entity: 'task', entityId: 't1', field: 'title', value, ts, device: 'W' })
    expect(olderVersion(op(v2, 5), { v2: false })).toBe(false)
    expect(olderVersion(op(v2, 6), { v2: false })).toBe(true)
    const v1 = PREFIX_V1 + 'A'.repeat(48)
    expect(olderVersion(op(v1, 10), { v2: true, clock: { ts: 5, device: 'W' } }, true)).toBe(true)
    expect(olderVersion(op(v1, 10), { v2: true, clock: { ts: 5, device: 'W' } }, false)).toBe(false)
    expect(olderVersion(op(v1, 4), { v2: true, clock: { ts: 5, device: 'W' } }, true)).toBe(false)
    expect(olderVersion(op(v1, 10), { v2: false, clock: { ts: 5, device: 'W' } }, true)).toBe(false)
    // A note document merges: replaying an update changes nothing, so only the stamp counts.
    expect(olderVersion({ ...op(v1, 10), field: 'notes_doc' }, { v2: true }, true)).toBe(false)
    expect(olderVersion({ ...op(v2, 6), field: 'notes_doc' }, { v2: false })).toBe(true)
  })

  it('records refusals even while the device is locked', async () => {
    const key = await account()
    const t0 = Date.now() + 10_000
    const old = await encryptValueV2(key, t0, 'task', 't1', 'title', 'Last month')
    await lock()
    const inc = await decryptIncoming([{ id: 'r1', entity: 'task', entityId: 't1', field: 'title', value: old, ts: t0 + 1, device: 'W' }])
    expect(inc.ops).toEqual([])
    expect(inc.refused.length).toBe(1)
  })

  it('shows a mismatched value in history as undecryptable', async () => {
    const key = await account()
    const v = await encryptValueV2(key, 1000, 'task', 't1', 'title', 'Then')
    expect(await displayValue('task', 't1', 'title', v, 1000)).toBe('Then')
    expect(await displayValue('task', 't1', 'title', v, 2000)).toBe(UNDECRYPTABLE)
    expect(await displayValue('task', 't1', 'title', v)).toBe('Then')
    // A change's `from` is the value it replaced: one stamped after the change cannot be it.
    const later = await encryptValueV2(key, 3000, 'task', 't1', 'title', 'Later')
    const [c] = await decryptChanges('task', 't1', [{ field: 'title', from: later, to: v }], 2000)
    expect(c.from).toBe(UNDECRYPTABLE)
    const [d] = await decryptChanges('task', 't1', [{ field: 'title', from: v, to: later }], 3000)
    expect(d).toMatchObject({ from: 'Then', to: 'Later' })
  })

  it('treats a title typed as "enc:v2: …" as text', async () => {
    await account()
    const t0 = Date.now() + 10_000
    serve('title', 'enc:v2: release notes', t0)
    await syncNow()
    expect(await title()).toBe('enc:v2: release notes')
    expect(await olderVersions()).toEqual([])
  })

  it('the writer release uploads v2 stamped with the op’s timestamp', async () => {
    await account()
    expect(WRITE_V2).toBe(true)
    const ts = Date.now()
    const [out] = await prepareOutgoing([{ id: 'u', entity: 'task', entityId: 't1', field: 'title', value: 'Plain', ts, device: 'A' }])
    expect(String(out.value).startsWith(PREFIX_V2)).toBe(true)
    expect(stampOf(String(out.value))).toBe(ts)
  })
})

describe('values held as v1 move to v2 (D5)', () => {
  /** Device A holds a title and a description an older writer sealed as v1, as before the writer release. */
  async function heldAsV1() {
    const key = await account()
    const t0 = Date.now() + 10_000
    // A task an older app created (as before the writer release), and a note on device A's task.
    for (const [f, v] of [['title', 'From an older app'], ['project_id', null], ['position', 2], ['created_at', 1]] as const) {
      const value = typeof v === 'string' ? await encryptValue(key, 'task', 't2', f, v) : v
      server.log.push({ id: `old-t2-${f}`, entity: 'task', entityId: 't2', field: f, value, ts: t0, device: 'old', seq: ++server.seq })
    }
    serve('description', await encryptValue(key, 'task', 't1', 'description', 'Its note'), t0, 'old')
    // The job last ran before the writer release.
    await setMeta('e2ee.coveredFormat', 1)
    return { key, t0 }
  }
  const sentContent = (from: number) => server.calls.slice(from).flat().filter((o) => o.field === 'title' || o.field === 'description')

  it('re-seals v1 once', async () => {
    const { t0 } = await heldAsV1()
    const mark = server.calls.length
    await syncNow() // pulls the v1 values, then queues the re-seal
    await syncNow() // uploads it
    const sent = sentContent(mark)
    expect(sent.map((o) => o.field).sort()).toEqual(['description', 'title'])
    expect(sent.every((o) => String(o.value).startsWith(PREFIX_V2) && stampOf(String(o.value)) === o.ts)).toBe(true)
    // Just after the value it re-seals, so an edit made elsewhere meanwhile still wins.
    expect(sent.map((o) => o.ts)).toEqual([t0 + 1, t0 + 1])
    const row = (await db.tasks.get('t1'))!
    const t2 = (await db.tasks.get('t2'))!
    expect([row.description, row._e2ee?.v2?.description, t2.title, t2._e2ee?.v2?.title]).toEqual(['Its note', true, 'From an older app', true])
    expect(await getMeta('e2ee.coveredFormat', 1)).toBe(2)
    // Idempotent: nothing more is written.
    const after = server.calls.length
    await syncNow()
    await syncNow()
    expect(sentContent(after)).toEqual([])
    expect(await catchUpEncryption()).toBe(false)
  })

  it('an edit another device made offline before the re-seal still wins', async () => {
    const { key, t0 } = await heldAsV1()
    await syncNow()
    await syncNow()
    // Device B edited the note offline after the v1 value, and uploads it now.
    serve('description', await encryptValueV2(key, t0 + 500, 'task', 't1', 'description', 'Edited offline'), t0 + 500, 'B')
    await syncNow()
    expect((await db.tasks.get('t1'))?.description).toBe('Edited offline')
    expect(await olderVersions()).toEqual([])
  })

  it('a second device writes nothing', async () => {
    await heldAsV1()
    await syncNow()
    await syncNow()
    await on('B')
    await unlock(PASS, 'passphrase')
    const mark = server.calls.length
    await syncNow()
    await syncNow()
    expect((await db.tasks.get('t2'))?.title).toBe('From an older app')
    expect(sentContent(mark)).toEqual([])
    expect(await getMeta('e2ee.coveredFormat', 1)).toBe(2)
  })

  it('v1 refused after the re-seal', async () => {
    const { key, t0 } = await heldAsV1()
    // A value sealed for another task: it cannot be opened, so it stays as served.
    serve('location', await encryptValue(key, 'task', 't9', 'location', 'Elsewhere'), t0, 'old')
    await syncNow()
    await syncNow()
    expect((await db.tasks.get('t1'))?._e2ee?.raw?.location).toBeTruthy()
    const v1 = async (id: string): Promise<Op> => ({ id, entity: 'task', entityId: 't1', field: 'location', value: await encryptValue(key, 'task', 't1', 'location', 'Older'), ts: t0 + 5000, device: 'W' })
    // Re-sealed: v1 is refused over any value the device holds…
    expect((await decryptIncoming([await v1('after')])).refused.map((r) => r.op)).toEqual(['after'])
    // …and still applies to a field it never held.
    const fresh: Op = { id: 'fresh', entity: 'task', entityId: 't5', field: 'title', value: await encryptValue(key, 'task', 't5', 'title', 'New'), ts: t0 + 5000, device: 'W' }
    expect((await decryptIncoming([fresh])).ops.map((o) => o.id)).toEqual(['fresh'])
    // …a cleared one included: old text over it would bring back what was deleted.
    await mutate('task', 't1', { location: null })
    expect((await decryptIncoming([{ ...(await v1('cleared')), ts: Date.now() + 60_000 }])).refused.map((r) => r.op)).toEqual(['cleared'])
    // Before the re-seal finished, only a value held as v2 refused it.
    await setMeta('e2ee.coveredFormat', 1)
    expect((await decryptIncoming([await v1('before')])).ops.map((o) => o.id)).toEqual(['before'])
  })
})

/** The record another enablement made (another account key), without touching this device. */
async function enableElsewhere(): Promise<KeyRecord> {
  const { createKeyRecord } = await import('./crypto')
  return (await createKeyRecord('another passphrase entirely', FAST)).record
}

describe('an older key record (D6)', () => {
  it('warns and keeps its own record, without stopping anything', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    expect((await cachedRecord())?.version).toBe(2)
    // The server serves the version 1 record again, unchanged (a restore, or a hostile server).
    server.record = v1
    const got = await refreshFromServer()
    expect(got?.wrappedByPassphrase).toBe((await cachedRecord())?.wrappedByPassphrase)
    expect((await cachedRecord())?.version).toBe(2)
    expect(encryptionSnapshot().olderRecord).toBe(true)
    // Sync goes on, and unlocking uses this device's record: the old passphrase does not open it.
    await syncNow()
    expect(syncSnapshot().state).toBe('idle')
    await lock()
    await expect(unlock(PASS, 'passphrase')).rejects.toThrow()
    await unlock('a brand new passphrase', 'passphrase')
    expect(await currentKey()).not.toBeNull()
    // The state survives a reload.
    await loadEncryptionState()
    expect(encryptionSnapshot().olderRecord).toBe(true)
  })

  it('uploads this device’s record over the older one on request', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    const mine = (await cachedRecord())!
    server.record = v1
    await refreshFromServer()
    await reuploadKeyRecord()
    expect(server.record).toMatchObject({ version: 2, wrappedByPassphrase: mine.wrappedByPassphrase, salt: mine.salt })
    expect(encryptionSnapshot().olderRecord).toBe(false)
    await refreshFromServer()
    expect(encryptionSnapshot().olderRecord).toBe(false)
  })

  it('a passphrase change while an older record is served replaces it', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    server.record = v1
    await refreshFromServer()
    await changePassphrase('a brand new passphrase', 'a third passphrase here', FAST)
    expect(server.record?.version).toBe(2)
    expect(encryptionSnapshot().olderRecord).toBe(false)
  })

  it('a server restored from an older backup with an older record still gets the re-seed', async () => {
    await account()
    server.generation = 'g1'
    await syncNow()
    const backupLog = structuredClone(server.log)
    const backupRecord = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await mutate('task', 't1', { title: 'After the backup' })
    await syncNow()
    // The honest server goes back to the backup: older log, older key record, new generation.
    server.log = backupLog
    server.seq = backupLog.length
    server.record = backupRecord
    server.generation = 'g2'
    const n = server.calls.length
    await syncNow()
    expect(syncSnapshot().state).toBe('idle')
    expect(encryptionSnapshot().olderRecord).toBe(true)
    const sent = server.calls.slice(n).flat().filter((o) => o.entity === 'task' && o.field === 'title')
    expect(sent.length).toBeGreaterThan(0)
    expect(sent.every((o) => isEnvelope(o.value))).toBe(true)
    expect(await title()).toBe('After the backup')
  })

  it('uploading over an earlier enablement’s record keeps this device and the others unlocked', async () => {
    await account()
    await on('B')
    await unlock(PASS, 'passphrase')
    await on('A')
    const mine = structuredClone(server.record!)
    // The server serves the record of an earlier enablement: another account key, an older creation time.
    const earlier = await enableElsewhere()
    server.record = { ...earlier, createdAt: (mine.createdAt ?? 0) - 1000, version: 5 }
    await refreshFromServer()
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: true, olderRecordDetail: { served: { version: 5 }, mine: { version: 1 } } })
    await reuploadKeyRecord()
    expect(server.record).toMatchObject({ version: 6, wrappedByPassphrase: mine.wrappedByPassphrase })
    expect((server.record!.createdAt ?? 0) > (mine.createdAt ?? 0)).toBe(true)
    expect(await currentKey()).not.toBeNull()
    expect(encryptionSnapshot()).toMatchObject({ unlocked: true, olderRecord: false })
    // Another device of the same enablement adopts the fresh record and stays unlocked.
    await on('B')
    await refreshFromServer()
    expect(await currentKey()).not.toBeNull()
    expect(encryptionSnapshot()).toMatchObject({ unlocked: true, olderRecord: false, keyVersion: 6 })
  })

  it('a record of another account key with a newer creation time still locks', async () => {
    await account()
    const other = await enableElsewhere()
    server.record = { ...other, createdAt: (server.record!.createdAt ?? 0) + 1000, version: 2 }
    await refreshFromServer()
    expect(await currentKey()).toBeNull()
  })

  it('counts the record of an earlier enablement as older too', async () => {
    await account()
    const current = structuredClone(server.record!)
    server.record = { ...current, createdAt: (current.createdAt ?? 0) - 1, version: 7 }
    await refreshFromServer()
    expect(encryptionSnapshot().olderRecord).toBe(true)
    server.record = current
    await refreshFromServer()
    expect(encryptionSnapshot().olderRecord).toBe(false)
  })

  it('adopts the record its own upload returns', async () => {
    await account()
    server.record = null
    await refreshFromServer()
    expect(encryptionSnapshot().recordMissing).toBe(true)
    await restoreKeyRecord()
    expect((await cachedRecord())?.version).toBe(1)
    expect(encryptionSnapshot().recordMissing).toBe(false)
  })
})

describe('a relabelled key record (D9)', () => {
  afterEach(() => {
    recordSeals.required = false
  })
  const counterOf = async (key: CryptoKey) => openKeyRecordSeal(key, server.record!)

  it('every upload carries a seal under the account key, its counter one higher each time', async () => {
    const key = await account()
    expect(await counterOf(key)).toBe(1)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    expect(server.record?.version).toBe(2)
    expect(await counterOf(key)).toBe(2)
  })

  it('a passphrase change on a locked device still seals the record', async () => {
    const key = await account()
    await lock()
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    expect(await counterOf(key)).toBe(2)
  })

  it('refuses an older record relabelled with a newer version, from the writer release', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    recordSeals.required = true
    // The hostile server serves the version 1 wraps under version 3, its seal kept or dropped.
    for (const seal of [v1.seal, undefined]) {
      server.record = { ...v1, version: 3, seal }
      await refreshFromServer()
      expect((await cachedRecord())?.version).toBe(2)
      expect(encryptionSnapshot().olderRecord).toBe(true)
    }
    expect(await currentKey()).not.toBeNull()
    await syncNow()
    expect(syncSnapshot().state).toBe('idle')
  })

  it('refuses a genuine seal with a lower counter, in the reader release too', async () => {
    const key = await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    const relabelled = { ...v1, version: 3 }
    server.record = { ...relabelled, seal: await sealKeyRecord(key, relabelled, 1) }
    await refreshFromServer()
    expect((await cachedRecord())?.version).toBe(2)
    expect(encryptionSnapshot().olderRecord).toBe(true)
  })

  it('adopts a sealed passphrase change made on another device', async () => {
    await account()
    await on('B')
    await unlock(PASS, 'passphrase')
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await on('A')
    recordSeals.required = true
    await refreshFromServer()
    expect((await cachedRecord())?.version).toBe(2)
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: false, unlocked: true })
  })

  it('a record restored after the server lost it is adopted by the other devices', async () => {
    const key = await account()
    await on('B')
    await unlock(PASS, 'passphrase')
    await on('A')
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await on('B')
    await refreshFromServer()
    await on('A')
    server.record = null
    await refreshFromServer()
    await restoreKeyRecord()
    expect((server.record as KeyRecord | null)?.version).toBe(1)
    expect(await counterOf(key)).toBe(3)
    recordSeals.required = true
    await on('B')
    await refreshFromServer()
    expect((await cachedRecord())?.version).toBe(1)
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: false, unlocked: true })
  })

  it('after a reset, a stripped older record locks, and unlocking with the old secret goes back to this device’s record', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await resetPassphrase(await recoveryOf(), 'a brand new passphrase', FAST)
    recordSeals.required = true
    // Neither wrap matches any more: the stripped record looks like another enablement.
    server.record = { ...v1, version: 3, seal: undefined, createdAt: (v1.createdAt ?? 0) + 5000 }
    await refreshFromServer()
    expect(await currentKey()).toBeNull()
    await unlock(PASS, 'passphrase')
    expect((await cachedRecord())?.version).toBe(2)
    expect(encryptionSnapshot().olderRecord).toBe(true)
    // Served again, it is refused again, without locking.
    await refreshFromServer()
    expect(await currentKey()).not.toBeNull()
    expect(encryptionSnapshot().olderRecord).toBe(true)
  })

  it('a locked device checks the record it adopted at the next unlock', async () => {
    const key = await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await lock()
    // While locked, the server serves the version 1 wraps under version 3, with a genuine but lower counter.
    const relabelled = { ...v1, version: 3 }
    server.record = { ...relabelled, seal: await sealKeyRecord(key, relabelled, 1) }
    await refreshFromServer()
    // The recovery wrap is shared by both records, so the recovery key unlocks it.
    await unlock(await recoveryOf(), 'recovery')
    expect((await cachedRecord())?.version).toBe(2)
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: true, unlocked: true })
  })

  it('a locked device adopts an honest passphrase change and counts its seal', async () => {
    const key = await account()
    await on('B')
    await unlock(PASS, 'passphrase')
    await on('A')
    await lock()
    await on('B')
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await on('A')
    recordSeals.required = true
    await refreshFromServer()
    await unlock('a brand new passphrase', 'passphrase')
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: false, unlocked: true, keyVersion: 2 })
    expect(await counterOf(key)).toBe(2)
  })

  it('a passphrase change on a locked device after an unsealed change elsewhere seals past the counter and stays', async () => {
    const key = await account()
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    await lock()
    // A device of 1.32 changes the passphrase: unsealed, same creation time.
    const { rewrapWithPassphrase } = await import('./crypto')
    server.record = { ...(await rewrapWithPassphrase(server.record!, 'a brand new passphrase', 'a third passphrase here', FAST)), createdAt: server.record!.createdAt }
    await refreshFromServer()
    await changePassphrase('a third passphrase here', 'a fourth passphrase here', FAST)
    expect(await counterOf(key)).toBe(3)
    await unlock('a fourth passphrase here', 'passphrase')
    expect(encryptionSnapshot()).toMatchObject({ olderRecord: false, unlocked: true, keyVersion: 4 })
  })

  it('uploading this device’s record needs the key', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    await changePassphrase(PASS, 'a brand new passphrase', FAST)
    server.record = v1
    await refreshFromServer()
    await lock()
    await expect(reuploadKeyRecord()).rejects.toThrow()
    expect(server.record?.version).toBe(1)
  })

  it('an unsealed record that shares a wrap keeps the counter, in the reader release', async () => {
    await account()
    const v1 = structuredClone(server.record!)
    server.record = { ...v1, version: 2, seal: undefined, createdAt: (v1.createdAt ?? 0) + 5000 }
    await refreshFromServer()
    expect((await cachedRecord())?.version).toBe(2)
    const mark = await db.meta.get('e2ee.recordHighWater')
    expect((mark?.value as { sealCounter?: number }).sealCounter).toBe(1)
  })

  it('a record of a new enablement elsewhere still locks, and its seal counts after unlocking', async () => {
    await account()
    recordSeals.required = true
    await on('B')
    await unlock(PASS, 'passphrase')
    // B turns encryption off and on again: a new account key.
    server.record = null
    await enableEncryption('another long passphrase', FAST)
    await on('A')
    await refreshFromServer()
    expect(await currentKey()).toBeNull()
    await unlock('another long passphrase', 'passphrase')
    expect(encryptionSnapshot().olderRecord).toBe(false)
    const mark = await db.meta.get('e2ee.recordHighWater')
    expect((mark?.value as { sealCounter?: number }).sealCounter).toBe(1)
  })
})
