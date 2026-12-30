// The sync engine's end-to-end encryption hooks (OpenSpec change `e2ee`).
//
// Encryption happens at one choke point: prepareOutgoing() runs on every batch
// right before it is uploaded, so whatever path created an op (an edit, the
// re-seed after a restore, the migration job, encrypt-on-sight) nothing leaves
// the device in plaintext for an encrypted account. Web Crypto is asynchronous
// and cannot run inside an IndexedDB transaction, which is why this is done at
// upload rather than inside mutate() (design.md, implementation notes); the
// outbox at rest holds plaintext like every other local table (design D4: the
// device is the trust boundary).
//
// Decryption happens before incoming ops are applied (decryptIncoming), so the
// local tables, search, filters and live queries work on plaintext.
import {
  decryptValue, isEnvelope, isV2, stampOf,
} from './crypto'
import { sealText, WRITE_V2 } from './e2eeEnvelope'
import { wins } from './hlc'
import { isDocField } from './docfields'
import { writesOwnRow } from './authored'
import { db, entityTables, getMeta, setMeta, tableOf, type EntityRow } from './db'
import {
  CONTENT_FIELDS, contentFromString, contentToString, currentKey, isContentField, isEnabled, isRecordMissing, K_DISCARD, keepSealed, personalProjects, publishEncryption, seedSealedProjects, recordOlderVersions, refreshFromServer, syncBlocked, UNDECRYPTABLE,
  type OlderVersion,
} from './e2ee'
import { getDeviceId, mutateMany, mutationTables, readField, APPEND_PREFIX, FIELD_VALUE_PREFIX, type Change } from './ops'
import type { Entity, Op, RowEncryption } from './types'
import { t } from './i18n'
import { uuid } from './ids'

export type Wire = 'p' | 'c' | 'x'
export interface WireInfo {
  kind: Wire
  /** The envelope of a value this device could not decrypt. */
  raw?: string
  /** The server holds the value as a v2 envelope (e2ee-rollback D4). */
  v2?: boolean
}

/** The device holds no key for an encrypted account: nothing may be pulled or pushed. */
export class LockedError extends Error {
  constructor() {
    super(t('This device is locked. Unlock it to sync.'))
  }
}

/**
 * Decides whether an op's entity lives in the account's personal scope, the
 * only scope that is ever encrypted. A task's scope follows its project (and
 * never changes: moves across scopes are copies); sections follow their project,
 * comments and attachments their task; labels and views are always personal.
 * A project this device keeps sealed stays personal (personal-stays-sealed D1).
 */
async function personalResolver(batch: Op[]): Promise<Resolver> {
  const projectPersonal = await personalProjects()
  const latest = new Map<string, unknown>()
  for (const op of batch) {
    if (op.field === 'project_id' || op.field === 'task_id') latest.set(`${op.entity}:${op.entityId}:${op.field}`, op.value)
  }
  const ref = async (entity: Entity, id: string, field: 'project_id' | 'task_id'): Promise<string | null> => {
    const k = `${entity}:${id}:${field}`
    if (latest.has(k)) return (latest.get(k) as string | null) ?? null
    const row = await tableOf(entity).get(id)
    return (row?.[field] as string | null | undefined) ?? null
  }
  /** The project an entity's scope follows; null for the Inbox and kinds that are always personal. */
  const projectOf = async (entity: Entity, id: string): Promise<string | null> => {
    switch (entity) {
      case 'project': return id
      case 'task':
      case 'section':
      case 'field':
      // A routine of a shared project is the project's: plaintext (routines-shared D10).
      case 'rule':
      // A note with a project follows its project (notes-overview).
      case 'note':
        return ref(entity, id, 'project_id')
      // Time entries follow their task's scope (time-tracking D1), like comments.
      case 'time_entry':
      case 'comment':
      case 'attachment': {
        const taskId = await ref(entity, id, 'task_id')
        return taskId ? ref('task', taskId, 'project_id') : null
      }
      default: return null
    }
  }
  const personal = async (entity: Entity, id: string) => projectPersonal(await projectOf(entity, id))
  return Object.assign(personal, { projectOf })
}

type Resolver = ((entity: Entity, id: string) => Promise<boolean>) & { projectOf: (entity: Entity, id: string) => Promise<string | null> }

/** The plaintext an outgoing op encrypts, or null when it stays as it is (not content, empty, null, already an envelope). */
function plaintextOf(op: Op): string | null {
  if (!isContentField(op.entity, op.field) || isEnvelope(op.value)) return null
  const text = contentToString(op.entity, op.field, op.value)
  return text ? text : null
}

/**
 * Encrypt the content fields of an outgoing batch for an encrypted account.
 * Empty strings and null stay as they are (their emptiness is visible anyway);
 * an envelope this device could not decrypt is passed through unchanged.
 * Throws LockedError when the account encrypts and the device has no key, or
 * the server lost the key record (encryption-state-integrity): nothing is
 * uploaded until the user restores the record or turns encryption off here.
 */
export async function prepareOutgoing(ops: (Op & { seal?: true })[]): Promise<Op[]> {
  // The import's local mark never goes on the wire.
  const wire = (o: Op & { seal?: true }): Op => {
    if (!('seal' in o)) return o
    const { seal: _seal, ...rest } = o
    return rest
  }
  if (!(await isEnabled())) return ops.map(wire)
  // Once per device: the projects it already holds sealed (personal-stays-sealed D2).
  await seedSealedProjects()
  if (ops.length === 0) return []
  const key = await currentKey()
  if (!key || (await isRecordMissing())) throw new LockedError()
  const personal = await personalResolver(ops)
  const out: Op[] = []
  const held = new Set<string>()
  for (const op of ops) {
    const text = plaintextOf(op)
    if (text === null) {
      // A project this device creates in the person's own scope is held as personal (D2).
      if (op.entity === 'project' && op.field === 'created_at' && (await personal('project', op.entityId))) held.add(op.entityId)
      out.push(wire(op))
      continue
    }
    if (!(await personal(op.entity, op.entityId))) {
      if (!op.seal) {
        out.push(wire(op))
        continue
      }
      // An encrypted import's content is sealed whatever its target's scope
      // now, and its project is held as personal (personal-stays-sealed D5).
      const pid = await personal.projectOf(op.entity, op.entityId)
      if (pid) held.add(pid)
    }
    out.push({ ...wire(op), value: await sealText(key, op.entity, op.entityId, op.field, text, op.ts) })
  }
  await keepSealed(held)
  return out
}

export interface Incoming {
  ops: Op[]
  /** Projects whose own, task or section content arrived sealed and authenticated (personal-stays-sealed D2). */
  held?: string[]
  wire: Map<string, WireInfo>
  /** Ciphertext arrived (any scope). */
  ciphertext: boolean
  /** Non-empty plaintext content arrived for the personal scope. */
  plaintext: boolean
  /** Ciphertext arrived and this device has no key. */
  needsKey: boolean
  /** Ops left out because they carried an older version of a value (e2ee-rollback D4). */
  refused: OlderVersion[]
}

/**
 * Whether an incoming ciphertext op is an older version of a value served again
 * (e2ee-rollback, design D4), decided before decryption and without a key: a v2
 * value sealed for another timestamp than its op's, or a v1 value that would win
 * over a field this device holds as v2. Mergeable documents (notes_doc) only get
 * the first check: replaying an older update changes nothing. `held` is the
 * field's held state, including v2 ops accepted earlier in the same batch.
 * `downgrade` (the second check) is on from the writer release (WRITE_V2): in
 * the reader release honest writers still write v1 after a v2 value. `anyHeld`:
 * this device re-sealed every value it held as v1 (catchUpEncryption, D5), so a
 * v1 value is refused over any field it holds.
 */
export function olderVersion(op: Op, held: { v2: boolean; clock?: { ts: number; device: string } }, downgrade = WRITE_V2, anyHeld = false): boolean {
  // Only envelopes: a title someone typed as "enc:v2: …" is text.
  if (!isEnvelope(op.value)) return false
  if (isV2(op.value)) {
    const stamp = stampOf(op.value)
    return stamp !== null && stamp !== op.ts
  }
  if (isDocField(op.entity, op.field)) return false
  return downgrade && (held.v2 || (anyHeld && held.clock !== undefined)) && wins(op.ts, op.device, held.clock)
}

/**
 * Decrypt incoming content values before they are applied. A value that does
 * not authenticate (wrong key, tampering, or moved to another entity or field:
 * the binding is part of the authentication) becomes the UNDECRYPTABLE
 * placeholder; the op is kept and its envelope remembered.
 */
export async function decryptIncoming(ops: Op[], opts: { downgrade?: boolean } = {}): Promise<Incoming> {
  const downgrade = opts.downgrade ?? WRITE_V2
  const res: Incoming = { ops: [], wire: new Map(), ciphertext: false, plaintext: false, needsKey: false, refused: [] }
  if (ops.length === 0) return res
  const anyHeld = downgrade && (await resealed())
  const key = await currentKey()
  let personal: ((e: Entity, id: string) => Promise<boolean>) | null = null
  const sealedIn: Op[] = []
  // Fields held as v2, with their clock: read once per entity kind for the
  // batch's ciphertext ops (one bulkGet each), then moved by its own winners.
  const held = new Map<string, { v2: boolean; clock?: { ts: number; device: string } }>()
  const wanted = new Map<Entity, Set<string>>()
  for (const op of ops) {
    if (!isEnvelope(op.value) || !isContentField(op.entity, op.field)) continue
    const ids = wanted.get(op.entity) ?? new Set<string>()
    ids.add(op.entityId)
    wanted.set(op.entity, ids)
  }
  const rows = new Map<string, EntityRow | undefined>()
  for (const [entity, ids] of wanted) {
    const list = [...ids]
    const got = await tableOf(entity).bulkGet(list)
    list.forEach((id, i) => rows.set(`${entity}:${id}`, got[i]))
  }
  const heldOf = (op: Op) => {
    const k = `${op.entity}:${op.entityId}:${op.field}`
    let h = held.get(k)
    if (!h) {
      const row = rows.get(`${op.entity}:${op.entityId}`)
      h = { v2: !!row?._e2ee?.v2?.[op.field], clock: row?._clock?.[op.field] }
      held.set(k, h)
    }
    return h
  }
  for (const op of ops) {
    if (isEnvelope(op.value) && isContentField(op.entity, op.field)) {
      const h = heldOf(op)
      if (olderVersion(op, h, downgrade, anyHeld)) {
        res.refused.push({ entity: op.entity, entityId: op.entityId, field: op.field, op: op.id, ...(op.seq !== undefined ? { seq: op.seq } : {}), at: Date.now() })
        continue
      }
      if (wins(op.ts, op.device, h.clock)) held.set(`${op.entity}:${op.entityId}:${op.field}`, { v2: isV2(op.value), clock: { ts: op.ts, device: op.device } })
    }
    // An object-valued content field (task.origin) is plaintext as an object, ciphertext as a string.
    const text = isContentField(op.entity, op.field) && !isEnvelope(op.value) ? contentToString(op.entity, op.field, op.value) : null
    if (!isEnvelope(op.value) && text === null) {
      res.ops.push(op)
      continue
    }
    if (isEnvelope(op.value) && isContentField(op.entity, op.field)) {
      res.ciphertext = true
      if (!key) res.needsKey = true
      try {
        if (!key) throw new Error('no key')
        const value = contentFromString(op.entity, op.field, await decryptValue(key, op.entity, op.entityId, op.field, op.value, op.ts))
        res.ops.push({ ...op, value })
        if (EVIDENCE.has(op.entity)) sealedIn.push(op)
        res.wire.set(op.id, { kind: 'c', ...(isV2(op.value) ? { v2: true } : {}) })
      } catch {
        res.ops.push({ ...op, value: UNDECRYPTABLE })
        res.wire.set(op.id, { kind: 'x', raw: op.value, ...(isV2(op.value) ? { v2: true } : {}) })
      }
      continue
    }
    res.ops.push(op)
    if (!text) continue
    personal ??= await personalResolver(ops)
    if (await personal(op.entity, op.entityId)) {
      res.plaintext = true
      res.wire.set(op.id, { kind: 'p' })
    }
  }
  if (sealedIn.length) res.held = await heldBy(sealedIn, ops, rows)
  // Recorded for Settings even when the batch waits for an unlock: once per op.
  await recordOlderVersions(res.refused)
  return res
}

/** Kinds whose sealed content shows that their project is personal (personal-stays-sealed D2). */
const EVIDENCE: ReadonlySet<Entity> = new Set<Entity>(['project', 'task', 'section', 'comment', 'note', 'time_entry'])
/** Kinds that count only while the sealed value is the field's current one: older clients sealed some in shared projects. */
const CURRENT_ONLY: ReadonlySet<Entity> = new Set<Entity>(['note', 'time_entry'])

/**
 * The projects that sealed, authenticated values of a batch belong to: a
 * project's own value names it by its bound id; other kinds follow their
 * project as the batch and the stored rows give it.
 */
async function heldBy(sealed: Op[], batch: Op[], rows: Map<string, EntityRow | undefined>): Promise<string[]> {
  const latest = new Map<string, { ts: number; device: string }>()
  for (const op of batch) {
    const k = `${op.entity}:${op.entityId}:${op.field}`
    const cur = latest.get(k) ?? rows.get(`${op.entity}:${op.entityId}`)?._clock?.[op.field]
    if (wins(op.ts, op.device, cur)) latest.set(k, { ts: op.ts, device: op.device })
    else if (cur && !latest.has(k)) latest.set(k, cur)
  }
  const { projectOf } = await personalResolver(batch)
  const held = new Set<string>()
  for (const op of sealed) {
    if (CURRENT_ONLY.has(op.entity)) {
      const top = latest.get(`${op.entity}:${op.entityId}:${op.field}`)
      if (!top || top.ts !== op.ts || top.device !== op.device) continue
    }
    const pid = await projectOf(op.entity, op.entityId)
    if (pid) held.add(pid)
  }
  return [...held]
}

/** The content fields this device could open when it last looked (openNewContent). */
const K_FIELDS = 'e2ee.fields'

/**
 * Opens what an older app stored sealed because it did not know the field was content
 * (a kind that gained a content field, as `person.died_on`): the value arrived before the
 * update and never comes again. Runs once per change of the list, and waits for the key.
 */
export async function openNewContent(): Promise<void> {
  const known = new Set(await getMeta<string[]>(K_FIELDS, []))
  const all = MIGRATION_ORDER.flatMap((e) => (CONTENT_FIELDS[e] ?? []).map((f) => `${e}.${f}`))
  if (all.every((f) => known.has(f))) return
  const key = await currentKey()
  if (!key && (await isEnabled())) return
  for (const entity of key ? MIGRATION_ORDER : []) {
    const fields = (CONTENT_FIELDS[entity] ?? []).filter((f) => !known.has(`${entity}.${f}`))
    if (!fields.length) continue
    const table = tableOf(entity)
    const sealed = (row: EntityRow, f: string) => isEnvelope(readField(row, f)) && !row._e2ee?.raw?.[f]
    const found = await table.filter((row) => fields.some((f) => sealed(row, f))).toArray()
    for (const row of found) {
      for (const f of fields.filter((x) => sealed(row, x))) {
        const raw = readField(row, f) as string
        let value: unknown = UNDECRYPTABLE
        try {
          value = contentFromString(entity, f, await decryptValue(key!, entity, row.id, f, raw, row._clock?.[f]?.ts ?? 0))
        } catch {
          // Shown as a value this key cannot open, with its envelope kept, as when it arrives.
        }
        const failed = value === UNDECRYPTABLE
        await db.transaction('rw', table, async () => {
          const now = await table.get(row.id)
          if (!now || readField(now, f) !== raw) return
          const { v2, ...rest } = now._e2ee ?? {}
          const e2ee: RowEncryption = {
            ...rest, wire: { ...rest.wire, [f]: failed ? 'x' : 'c' }, ...(failed ? { raw: { ...rest.raw, [f]: raw } } : {}),
            ...(v2 || isV2(raw) ? { v2: { ...v2, ...(isV2(raw) ? { [f]: true } : {}) } } : {}),
          }
          await table.put({ ...now, [f]: value, _e2ee: e2ee } as EntityRow)
        })
      }
    }
  }
  // The older app's job knew the fields no better: it runs once more, so that the server's
  // copy is in the account's form too (catchUpEncryption).
  await db.transaction('rw', db.meta, async () => {
    if (key) await db.meta.delete(K_COVERED)
    await db.meta.put({ key: K_FIELDS, value: all })
  })
}

/**
 * Hold the projects an incoming batch showed sealed (personal-stays-sealed D2),
 * before the batch's scopes are stored.
 */
export async function holdSealedIncoming(inc: Incoming): Promise<void> {
  if (inc.held?.length) await keepSealed(inc.held)
}

/**
 * Bring the local account mode in line with the server when incoming content
 * disagrees with it: plaintext while we encrypt (REST writes, or another device
 * disabled encryption) or ciphertext while we do not (another device enabled
 * it, or late edits after disabling). One key-record read settles it. Returns
 * 'locked' when the account turns out to encrypt and this device has no key:
 * the caller must not apply the batch.
 */
export async function reconcileMode(inc: Incoming): Promise<'ok' | 'locked'> {
  const enabled = await isEnabled()
  const mismatch = (enabled && inc.plaintext) || (!enabled && inc.ciphertext)
  if (mismatch) {
    try {
      await refreshFromServer()
    } catch {
      // Offline or transient: keep the local mode; the next exchange retries.
    }
  }
  if (await syncBlocked()) return 'locked'
  return 'ok'
}

/**
 * After an upload: remember which form the server now holds for each content
 * field whose current value came from an op of the batch (the "not yet
 * encrypted" marker reads it).
 */
export async function markSent(original: Op[], sent: Op[]): Promise<void> {
  const byId = new Map(sent.map((o) => [o.id, o]))
  // Only ops that went out change what the server holds.
  const relevant = original.filter((o) => isContentField(o.entity, o.field) && byId.has(o.id))
  if (relevant.length === 0) return
  await db.transaction('rw', entityTables(), async () => {
    for (const op of relevant) {
      const table = tableOf(op.entity)
      const row = await table.get(op.entityId)
      const c = row?._clock?.[op.field]
      if (!row || !c || c.ts !== op.ts || c.device !== op.device) continue
      const value = byId.get(op.id)?.value
      const kind: Wire = isEnvelope(value) ? (row._e2ee?.raw?.[op.field] ? 'x' : 'c') : 'p'
      const v2 = { ...row._e2ee?.v2 }
      if (isV2(value)) v2[op.field] = true
      else delete v2[op.field]
      const { v2: _held, ...rest } = row._e2ee ?? {}
      const e2ee: RowEncryption = { ...rest, wire: { ...row._e2ee?.wire, [op.field]: kind }, ...(Object.keys(v2).length ? { v2 } : {}) }
      await table.put({ ...row, _e2ee: e2ee })
    }
  })
}

/**
 * Converge the server's content on the account mode, after an incoming batch
 * was applied (design D7, encrypt-on-sight):
 *  - encrypted account, unlocked: a winning plaintext value is re-written (same
 *    plaintext, new op), which prepareOutgoing encrypts on upload;
 *  - plaintext account, key still held: a winning ciphertext is re-written as
 *    plaintext (late edits after disabling);
 *  - after the "both lost" path: an entity whose winning content cannot be
 *    decrypted is tombstoned.
 * Only fields whose current winner is the incoming op are touched, so once the
 * server holds the right form nothing is re-written again and the process ends;
 * two devices racing produce two winners that decrypt to the same text.
 * Returns the number of changes queued.
 */
export async function normalizeOnSight(inc: Incoming): Promise<number> {
  if (inc.wire.size === 0) return 0
  const enabled = await isEnabled()
  const key = await currentKey()
  const discard = await getMeta<boolean>(K_DISCARD, false)
  let personal: Resolver | null = null
  const patches = new Map<string, Change>()
  const now = Date.now()
  for (const op of inc.ops) {
    const info = inc.wire.get(op.id)
    if (!info) continue
    const rewrite = (enabled && key && info.kind === 'p') || (!enabled && key && info.kind === 'c')
    const tombstone = !enabled && discard && info.kind === 'x'
    if (!rewrite && !tombstone) continue
    // The scope as it stands now that the batch's memberships are stored.
    if (enabled && info.kind === 'p') {
      personal ??= await personalResolver(inc.ops)
      if (!(await personal(op.entity, op.entityId))) continue
    }
    const row = await tableOf(op.entity).get(op.entityId)
    const c = row?._clock?.[op.field]
    if (!row || !c || c.ts !== op.ts || c.device !== op.device) continue
    const k = `${op.entity}:${op.entityId}`
    const change = patches.get(k) ?? { entity: op.entity, entityId: op.entityId, patch: {} }
    if (tombstone) {
      if (row.deleted_at == null && 'deleted_at' in row) change.patch.deleted_at = now
    } else {
      change.patch[op.field] = readField(row, op.field)
    }
    if (Object.keys(change.patch).length) patches.set(k, change)
  }
  if (patches.size === 0) return 0
  await mutateMany([...patches.values()])
  return patches.size
}

// ---- migration job (design D7) ----

const K_MIGRATION = 'e2ee.migration'
/** The running job per database (runMigration). */
const runs = new Map<string, Promise<boolean>>()
/**
 * Every entity kind with content fields, in the order the job re-writes them.
 * New kinds go at the end: a stored job's `entity` is an index into this list.
 * e2eeCoverage.test.ts fails when a kind of CONTENT_FIELDS or CONTENT_PREFIXES
 * is missing, and a device that ran the job with an older list runs it once more
 * (catchUpEncryption), so a kind added here is converted on accounts that
 * already encrypt.
 */
export const MIGRATION_ORDER: readonly Entity[] = [
  'project', 'label', 'section', 'view', 'field', 'task', 'comment', 'attachment', 'objective',
  'note', 'time_entry', 'rule', 'frame', 'slot', 'place', 'review', 'memory', 'user_prefs', 'form', 'goal', 'goal_metric_entry', 'person', 'person_link', 'circle', 'person_tie', 'person_touch',
]
/** The kinds the last complete run of the job on this device covered (catchUpEncryption). */
const K_COVERED = 'e2ee.covered'
/**
 * The envelope format the last complete run of the job left this device's
 * values in (catchUpEncryption): 2 once it re-sealed every value held as v1
 * (e2ee-rollback D5). Absent: written before the writer release.
 */
const K_COVERED_FORMAT = 'e2ee.coveredFormat'
/** The format the job writes: 2 from the writer release (WRITE_V2). */
const JOB_FORMAT = WRITE_V2 ? 2 : 1

/** Whether this device re-sealed every value it holds as v1 (e2ee-rollback D5). */
export async function resealed(): Promise<boolean> {
  return WRITE_V2 && (await getMeta<number>(K_COVERED_FORMAT, 1)) >= 2
}
/** The content fields a link attachment carries; the server fixes url and mime at creation. */
const LINK_FIELDS = ['task_id', 'author_id', 'comment_id', 'name', 'mime', 'size', 'sha256', 'url', 'encrypted', 'created_at']
/** Entities re-written per batch (one mutateMany each). */
export const MIGRATION_BATCH = 200

interface MigrationState {
  mode: 'encrypt' | 'decrypt'
  /** Index into MIGRATION_ORDER and the last entity id done there. */
  entity: number
  lastId: string
  done: number
  total: number
}

/** Rows read per page while counting pending ones (primary-key order); a batch reads pages of its own size. */
const SCAN_PAGE = 500

/**
 * Rows of one entity kind that still need a re-write, in id order after `after`,
 * at most `limit` of them. Rows are read a page at a time along the primary key
 * from `after`, so each batch of the job reads about its own rows, not the whole
 * table again (large-list-performance).
 */
async function pending(entity: Entity, mode: MigrationState['mode'], after: string, me: string, limit = Infinity): Promise<{ id: string; patch: Record<string, unknown>; at?: Record<string, number> }[]> {
  const fields = CONTENT_FIELDS[entity] ?? []
  const target: Wire = mode === 'encrypt' ? 'c' : 'p'
  const personal = await personalResolver([])
  const out: { id: string; patch: Record<string, unknown>; at?: Record<string, number> }[] = []
  const consider = async (row: EntityRow): Promise<void> => {
    // Only the author writes a comment, attachment or time entry.
    if (!writesOwnRow(entity, row, me)) return
    if (entity === 'attachment') {
      // Links only: files are re-uploaded by the file phase (attachments D8). The
      // server fixes a link's url and mime at creation, so it moves to the other
      // form as a new attachment that replaces it (client-data-safety).
      if (!row.url || row.deleted_at) return
      const wire = row._e2ee?.wire?.url
      if (mode === 'encrypt' ? wire === 'c' || wire === 'x' : wire !== 'c') return
      if (await personal(entity, row.id)) out.push({ id: row.id, patch: Object.fromEntries(LINK_FIELDS.map((f) => [f, row[f] ?? null])) })
      return
    }
    const patch: Record<string, unknown> = {}
    let at: Record<string, number> | undefined
    // A task's custom field values are content too (custom-fields D4): one entry each.
    // So are pending appends (notes-overview D13).
    const keys = entity === 'task' ? [...fields, ...Object.keys((row.fields ?? {}) as object).map((id) => FIELD_VALUE_PREFIX + id)] : [...fields]
    if (entity === 'task' || entity === 'note') keys.push(...Object.keys((row.appends ?? {}) as object).map((id) => APPEND_PREFIX + id))
    for (const f of keys) {
      const v = readField(row, f)
      if (!contentToString(entity, f, v) || row._e2ee?.raw?.[f]) continue
      // From the writer release a value the server holds as v1 is sealed again
      // as v2 (e2ee-rollback D5), except a mergeable document: an older update
      // served again changes nothing (D4).
      // A pending append is written once (append_taken): it stays as it is, and a
      // v1 value over it is refused once the re-seal finished (anyHeld).
      // A note's text beside its document is the document's projection: it stays
      // with the document, whose older updates change nothing (D4).
      const reseal = mode === 'encrypt' && WRITE_V2 && !row._e2ee?.v2?.[f] && !isDocField(entity, f) && !f.startsWith(APPEND_PREFIX) && !(f === 'description' && row.notes_doc)
      if (row._e2ee?.wire?.[f] === target && !reseal) continue
      patch[f] = v
      // The re-seal of a value held as ciphertext goes just after it (MutateOptions.at).
      const clock = row._clock?.[f]
      if (row._e2ee?.wire?.[f] === 'c' && clock) (at ??= {})[f] = clock.ts + 1
    }
    if (Object.keys(patch).length === 0) return
    // The encrypt job only ever encrypts: it never writes a value back as
    // plaintext while the account encrypts (personal-stays-sealed D6).
    if (await personal(entity, row.id as string)) out.push({ id: row.id as string, patch, ...(at ? { at } : {}) })
  }
  const page = Number.isFinite(limit) ? Math.max(1, limit) : SCAN_PAGE
  let cursor = after
  for (;;) {
    const rows = await tableOf(entity).where(':id').above(cursor).limit(page).toArray()
    for (const row of rows) {
      await consider(row)
      if (out.length >= limit) return out
    }
    if (rows.length < page) return out
    cursor = rows[rows.length - 1].id as string
  }
}

async function countPending(mode: MigrationState['mode'], me: string): Promise<number> {
  let n = 0
  for (const e of MIGRATION_ORDER) n += (await pending(e, mode, '', me)).length
  return n
}

/**
 * Replace each link with a new one carrying the same fields, uploaded in the
 * account's current form, and move the old one to the Trash, in one batch. The
 * new row is marked with the target form so a resumed run skips it.
 */
async function replaceLinks(list: { id: string; patch: Record<string, unknown> }[], mode: MigrationState['mode']): Promise<void> {
  const target: Wire = mode === 'encrypt' ? 'c' : 'p'
  const now = Date.now()
  const fresh = list.map((r) => ({ old: r.id, id: uuid(), patch: r.patch }))
  await mutateMany(fresh.flatMap((r): Change[] => [
    { entity: 'attachment', entityId: r.id, patch: { ...r.patch, uploaded_at: null, deleted_at: null } },
    { entity: 'attachment', entityId: r.old, patch: { deleted_at: now } },
  ]))
  const table = tableOf('attachment')
  for (const r of fresh) {
    const row = await table.get(r.id)
    if (row) await table.put({ ...row, _e2ee: { ...row._e2ee, wire: { ...row._e2ee?.wire, url: target, name: target, mime: target } } })
  }
}

/** Start the re-write job (enable: 'encrypt'; disable: 'decrypt') and run it to the end. */
export async function startMigration(mode: MigrationState['mode'], opts: { failAfterBatches?: number } = {}): Promise<void> {
  // A run already going (a resume, or a catch-up that started while encryption
  // was being turned on or off) ends first; this job then runs in full.
  await runs.get(db.name)?.catch(() => undefined)
  const me = (await getMeta<string>('userId', '')) ?? ''
  const state: MigrationState = { mode, entity: 0, lastId: '', done: 0, total: await countPending(mode, me) }
  await setMeta(K_MIGRATION, state)
  await runMigration(opts)
}

/**
 * Run (or resume after a reload) the persisted re-write job. Progress is stored
 * in the same transaction as each batch, so an interrupted run continues where
 * it stopped. `failAfterBatches` simulates an interruption in tests.
 */
export function runMigration(opts: { failAfterBatches?: number } = {}): Promise<boolean> {
  // One run at a time per database: a resume at start and a catch-up after an
  // exchange must not re-write the same rows twice.
  const name = db.name
  const running = runs.get(name)
  if (running) return running
  const run = migrate(opts).finally(() => runs.delete(name))
  runs.set(name, run)
  return run
}

async function migrate(opts: { failAfterBatches?: number }): Promise<boolean> {
  let state = await getMeta<MigrationState | null>(K_MIGRATION, null)
  if (!state) return false
  const me = (await getMeta<string>('userId', '')) ?? ''
  await getDeviceId()
  let batches = 0
  publishEncryption({ migration: { mode: state.mode, done: state.done, total: state.total } })
  while (state.entity < MIGRATION_ORDER.length) {
    const entity = MIGRATION_ORDER[state.entity]
    const list = await pending(entity, state.mode, state.lastId, me, MIGRATION_BATCH)
    if (list.length === 0) {
      state = { ...state, entity: state.entity + 1, lastId: '' }
      await setMeta(K_MIGRATION, state)
      continue
    }
    if (opts.failAfterBatches !== undefined && batches >= opts.failAfterBatches) throw new Error('migration interrupted (test)')
    const next: MigrationState = { ...state, lastId: list[list.length - 1].id, done: state.done + list.length }
    await db.transaction('rw', mutationTables(), async () => {
      if (entity === 'attachment') await replaceLinks(list, state!.mode)
      else {
        const at = new Map<string, number>()
        for (const r of list) for (const [f, ts] of Object.entries(r.at ?? {})) at.set(`${entity}\0${r.id}\0${f}`, ts)
        await mutateMany(list.map((r) => ({ entity, entityId: r.id, patch: r.patch })), at.size ? { at } : {})
      }
      await db.meta.put({ key: K_MIGRATION, value: next })
    })
    state = next
    batches++
    publishEncryption({ migration: { mode: state.mode, done: state.done, total: Math.max(state.total, state.done) } })
  }
  await db.transaction('rw', db.meta, async () => {
    await db.meta.delete(K_MIGRATION)
    await db.meta.put({ key: K_COVERED, value: [...MIGRATION_ORDER] })
    await db.meta.put({ key: K_COVERED_FORMAT, value: JOB_FORMAT })
  })
  publishEncryption({ migration: null })
  return true
}

/**
 * Run the re-write job once more when this device last ran it with fewer entity
 * kinds than MIGRATION_ORDER has now, or never ran it at all on an account that
 * encrypts (encryption-rewrite-coverage). Before 0.21 the job missed notes, time
 * entries, routines, calendar frames and slots, saved places and the review's
 * line for tomorrow, so an account that turned encryption on kept their existing
 * text in plaintext on the server; this converts it after the update.
 *
 * Called after an exchange that pulled everything and emptied the outbox, so the
 * values re-written are the server's current ones. Idempotent: the job skips
 * every value the server already holds in the account's form (the wire marks of
 * markSent and decryptIncoming), and once a run completes the covered list
 * matches and nothing runs again. Returns whether changes were queued.
 */
export async function catchUpEncryption(): Promise<boolean> {
  const covered = await getMeta<string[] | null>(K_COVERED, null)
  const format = await getMeta<number>(K_COVERED_FORMAT, 1)
  if (covered && MIGRATION_ORDER.every((e) => covered.includes(e)) && format >= JOB_FORMAT) return false
  if (await getMeta<MigrationState | null>(K_MIGRATION, null)) return false
  if (!(await currentKey())) return false
  let mode: MigrationState['mode']
  if (await isEnabled()) {
    if (await isRecordMissing()) return false
    mode = 'encrypt'
  } else {
    // Encryption was turned off here with an older job: what it left as
    // ciphertext goes back to plaintext while this device still has the key.
    mode = 'decrypt'
  }
  const before = await db.outbox.count()
  await startMigration(mode)
  return (await db.outbox.count()) > before
}
