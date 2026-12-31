// End-to-end encryption state on this device (OpenSpec change `e2ee`): which
// fields are encrypted, whether the account encrypts, the device's account key
// (non-extractable, in IndexedDB `meta`) and the account-level actions of the
// Settings panel and the unlock screen. Cryptography lives in crypto.ts; the
// sync engine's hooks in e2eeSync.ts.
//
// The device is the trust boundary (design D4): local tables hold plaintext, and
// nothing leaves the device for an encrypted account except ciphertext for the
// content fields below and wrapped key material.
import { CONTENT_FIELDS, contentFromString, contentToString, isContentField, WRITE_V2 } from './e2eeEnvelope'
import { api, ApiError } from './api'
import {
  checkRecordParams, createKeyRecord, decryptValue, encryptValue, KeyRecordParamsError, isEnvelope, stampOf, resetWithRecoveryKey, rewrapWithPassphrase, unlockWithPassphrase, unlockWithRecoveryKey,
  type KeyRecord,
} from './crypto'
import { b64url, fromB64url } from './base64'
import { db, getMeta, setMeta, tableOf, type EntityRow } from './db'
import type { Entity, EncryptionStatus } from './types'
import { t, msg } from './i18n'
import { biometricForget, biometricRead, biometricStore, has as shellHas } from './shell'
import { createStore } from './store'

/** The client's ciphertext-awareness level; the server's minClientVersion is compared with it (design D9). */
export const CLIENT_VERSION = 1

// The content-field list and the value <-> plaintext rules live in the pure
// e2eeEnvelope.ts, which the Obsidian plugin bundles too (obsidian-plugin D10).
export { CONTENT_FIELDS, contentFromString, contentToString, isContentField } from './e2eeEnvelope'

/** What a field shows when its ciphertext cannot be decrypted with this device's key. */
export const UNDECRYPTABLE = msg('[Cannot decrypt]')

const K_ENABLED = 'e2ee.enabled'
const K_RECORD = 'e2ee.record'
const K_KEY = 'e2ee.key'
const K_FAILURES = 'e2ee.failures'
/** createdAt of the key record the stored key belongs to (a re-enabled account has a new key). */
const K_KEY_FOR = 'e2ee.keyFor'
/**
 * The account encrypts on this device but the server answered that it has no key
 * record (encryption-state-integrity): sync stays paused until the user restores
 * the record from this device or turns encryption off here. A server answer alone
 * never turns encryption off.
 */
const K_MISSING = 'e2ee.recordMissing'
/**
 * The newest key record this device adopted, { createdAt, version, sealCounter }
 * (e2ee-rollback D6): an older record served later is refused. sealCounter is
 * the counter in its seal, when the device checked a valid one under the key it
 * holds (D9). It survives turning encryption off and goes at sign-out with the
 * rest of the database.
 */
const K_RECORD_HW = 'e2ee.recordHighWater'
// The seal code loads only when a record is checked or uploaded (bundle budget).
const openKeyRecordSeal = async (key: CryptoKey, record: KeyRecord) => record.seal ? (await import('./recordSeal')).openKeyRecordSeal(key, record) : null
const sealKeyRecord = async (key: CryptoKey, record: KeyRecord, counter: number) => (await import('./recordSeal')).sealKeyRecord(key, record, counter)
interface RecordMark { createdAt: number; version: number; sealCounter?: number }
/**
 * The record and mark a device had when it adopted a record it could not check
 * (locked, or locking over a record of "another enablement"), so that unlocking
 * with the same key can still notice an older record (D9). The kept record's
 * seal opening under the unlocked key tells that it is the same key.
 */
const K_BEFORE_LOCK = 'e2ee.beforeRecordLock'
/** A value sealed under the last key this device held: after a lock, it tells whether an unlock brought back the same key (D9). */
const K_KEY_CHECK = 'e2ee.keyCheck'
interface BeforeLock { record: KeyRecord; mark: RecordMark }
/** The older key record served, { version, createdAt, wraps }: served again, it is refused without a new check. */
interface ServedRecord { version: number; createdAt: number; wrappedByPassphrase?: string; wrappedByRecovery?: string }
/**
 * From the writer release (WRITE_V2) every device seals the key records it
 * uploads, so a changed record of this device's enablement without a valid
 * seal is an older one relabelled (D9). Mutable only so tests can turn it on.
 */
export const recordSeals = { required: WRITE_V2 }
/** The older key record the server serves while this device keeps its own ({ version, createdAt }). */
const K_SERVED = 'e2ee.olderRecordServed'
/** Older versions of content this device refused and kept its own (e2ee-rollback D4). */
const K_OLDER = 'e2ee.olderVersions'
/** How many refused versions are kept for Settings; the oldest go first. */
export const MAX_OLDER_VERSIONS = 200
/** Set by the "both lost" path: undecryptable content is tombstoned on sight. */
export const K_DISCARD = 'e2ee.discardUndecryptable'
/**
 * The projects this device holds as personal (personal-stays-sealed D1, D2),
 * { check, ids }: `check` is sealed with the account key the list was built
 * under (D4). Local only; turning encryption off here forgets it.
 */
const K_SEALED = 'e2ee.sealedProjects'
/** The device added the projects it already held sealed once (personal-stays-sealed D2). */
const K_SEALED_SEEDED = 'e2ee.sealedProjectsSeeded'
/** Projects held when encryption turned on before this device had the key: added at the next unlock (D2). */
const K_SEALED_PENDING = 'e2ee.sealedProjectsPending'

/** 5 failed unlock attempts within a minute delay the next one (design D5). */
export const MAX_FAILURES = 5
export const FAILURE_WINDOW_MS = 60_000

export class UnlockThrottledError extends Error {
  constructor(public retryAt: number) {
    super(t('Too many attempts. Try again in {n, plural, one {# second} other {# seconds}}.', { n: Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)) }))
  }
}

/** Another device created or changed the key record first (409 encryption_conflict). */
export class EncryptionConflictError extends Error {
  constructor() {
    super(t('Encryption was already set up on another device. Unlock with that passphrase instead.'))
  }
}

// ---- observable snapshot ----

export interface EncryptionSnapshot {
  /** The account encrypts its content (from the profile or the key record). */
  enabled: boolean
  /** This device holds the account key. */
  unlocked: boolean
  keyVersion: number
  /** Progress of the re-write job while it runs (e2eeSync.runMigration). */
  migration: { mode: 'encrypt' | 'decrypt'; done: number; total: number; files?: boolean } | null
  /** The server needs a newer client (design D9). */
  updateRequired: boolean
  /** The account encrypts here but the server has no key record: sync is paused until the user decides. */
  recordMissing: boolean
  /** Older versions of content the server sent and this device refused, keeping its own (e2ee-rollback D4). */
  olderVersions?: number
  /** The server sent an older key record than the one this device adopted; it kept its own (D6). */
  olderRecord?: boolean
  /** The served record's and this device's record's version and creation time, for that warning. */
  olderRecordDetail?: OlderRecordDetail
}

export interface OlderRecordDetail {
  served: { version: number; createdAt: number }
  mine: { version: number; createdAt: number }
}

function olderDetail(served: { version: number; createdAt: number }, mine: KeyRecord): OlderRecordDetail {
  return { served: { version: served.version, createdAt: served.createdAt }, mine: { version: mine.version, createdAt: mine.createdAt ?? 0 } }
}

const snap = createStore<EncryptionSnapshot>('encryption', { enabled: false, unlocked: false, keyVersion: 0, migration: null, updateRequired: false, recordMissing: false })

export function publishEncryption(patch: Partial<EncryptionSnapshot>): void {
  snap.update((cur) => ({ ...cur, ...patch }))
}

export const encryptionSnapshot = snap.get

/** Call `fn` on every change of the snapshot; returns the unsubscribe. */
export const onEncryptionChange = snap.subscribe

export const useEncryption = snap.use

// ---- key storage ----

// The in-memory copy, per database (tests run several devices in one process).
const memKeys = new Map<string, CryptoKey | null>()

/** This device's account key, or null when locked or never enrolled. */
export async function currentKey(): Promise<CryptoKey | null> {
  if (memKeys.has(db.name)) return memKeys.get(db.name) ?? null
  const k = await getMeta<CryptoKey | null>(K_KEY, null)
  memKeys.set(db.name, k)
  return k
}

async function storeKey(key: CryptoKey | null, record?: KeyRecord): Promise<void> {
  if (key && key.extractable) throw new Error('refusing to store an extractable account key')
  if (key) {
    // A list built under another account key starts again (personal-stays-sealed D4).
    if (!(await listFitsKey(key))) await db.meta.delete(K_SEALED)
    await setMeta(K_KEY, key)
    await setMeta(K_KEY_FOR, record?.createdAt ?? null)
    if (record) await markSeal(key, record)
    await setMeta(K_KEY_CHECK, await encryptValue(key, 'meta', 'keyCheck', 'check', KEY_CHECK_TEXT))
  } else {
    await db.meta.delete(K_KEY)
  }
  memKeys.set(db.name, key)
  publishEncryption({ unlocked: !!key })
  // Projects held when encryption turned on before this device had the key.
  const pending = key ? await getMeta<string[] | null>(K_SEALED_PENDING, null) : null
  if (pending) {
    await keepSealed(pending)
    await db.meta.delete(K_SEALED_PENDING)
  }
}

export async function isEnabled(): Promise<boolean> {
  return getMeta<boolean>(K_ENABLED, false)
}

/**
 * Encrypted, and no key on this device. Only by what is stored: a live query follows it, and it is
 * right at a start, when the snapshot still reads "not encrypted".
 */
export async function isLocked(): Promise<boolean> {
  return (await isEnabled()) && !(await getMeta<CryptoKey | null>(K_KEY, null))
}

/** The cached key record (lets a device unlock offline once it has seen it). */
export async function cachedRecord(): Promise<KeyRecord | null> {
  return getMeta<KeyRecord | null>(K_RECORD, null)
}

async function setEnabled(enabled: boolean, record: KeyRecord | null): Promise<void> {
  const was = await isEnabled()
  // Encryption turned off: a key stored behind the device's biometrics is worthless (native-shells).
  if (!enabled) await forgetBiometric()
  // A key kept after disabling belongs to the old record; a new record (encryption
  // enabled again, possibly elsewhere) has a new account key: lock instead of
  // producing undecryptable values.
  if (enabled && record && (await currentKey()) && (await getMeta<number | null>(K_KEY_FOR, null)) !== (record.createdAt ?? null)) {
    // Unless the record still carries a wrap this device's record has: then it
    // wraps the same account key (a record uploaded again after a server restore,
    // e2ee-rollback D6, gets a fresh creation time), and the key now belongs to it.
    const cached = await cachedRecord()
    const same = !!cached && (record.wrappedByPassphrase === cached.wrappedByPassphrase || record.wrappedByRecovery === cached.wrappedByRecovery)
    if (same) await setMeta(K_KEY_FOR, record.createdAt ?? null)
    else {
      await keepBeforeLock()
      await storeKey(null)
    }
  }
  // Only the person's own choice to stop encrypting here returns projects to
  // plaintext (personal-stays-sealed D4): the mode and the list change together.
  await db.transaction('rw', db.meta, async () => {
    await setMeta(K_ENABLED, enabled)
    if (!enabled) await db.meta.bulkDelete([K_SEALED, K_SEALED_PENDING, K_BEFORE_LOCK, K_KEY_CHECK])
  })
  if (enabled && !was) await holdOnTurnOn()
  if (record) {
    const key = await currentKey()
    // A record this device cannot check now is checked at the next unlock.
    if (!key) await keepBeforeLock()
    const previous = await cachedRecord()
    await setMeta(K_RECORD, record)
    // The seal's counter when this device can check it; an unsealed record of
    // the same key (before the writer release) keeps the mark's.
    const hw = await getMeta<RecordMark | null>(K_RECORD_HW, null)
    const sameKey = hw?.createdAt === (record.createdAt ?? 0) ||
      (!!previous && (previous.wrappedByPassphrase === record.wrappedByPassphrase || previous.wrappedByRecovery === record.wrappedByRecovery))
    // Locked, the counter stays with a record of the same key; markSeal checks it at the unlock.
    const sealCounter = (key ? await openKeyRecordSeal(key, record) : null) ?? (sameKey ? hw?.sealCounter : undefined)
    await setMeta(K_RECORD_HW, { createdAt: record.createdAt ?? 0, version: record.version, ...(sealCounter ? { sealCounter } : {}) })
    await db.meta.delete(K_SERVED)
    publishEncryption({ olderRecord: false, olderRecordDetail: undefined })
  } else await db.meta.delete(K_RECORD)
  // Either the server has a record again or the user turned encryption off here.
  await db.meta.delete(K_MISSING)
  publishEncryption({ enabled, keyVersion: record?.version ?? 0, recordMissing: false })
}

/** The projects the device holds a membership for (the memberships table is keyed by project id). */
async function sharedIds(): Promise<Set<string>> {
  return new Set((await db.memberships.toCollection().primaryKeys()) as string[])
}

interface SealedList { check: string; ids: string[] }
const CHECK_TEXT = 'held'

/**
 * Whether the stored list may stay with `key` (personal-stays-sealed D4): none
 * is stored, or its check opens with the key.
 */
async function listFitsKey(key: CryptoKey): Promise<boolean> {
  const list = await getMeta<SealedList | null>(K_SEALED, null)
  if (!list) return true
  try {
    return (await decryptValue(key, 'meta', 'sealedProjects', 'check', list.check)) === CHECK_TEXT
  } catch {
    return false
  }
}

/**
 * Hold projects as personal (personal-stays-sealed D2). A new list gets a
 * check sealed with the current key, so it needs the key; writes only when the
 * list grows.
 */
export async function keepSealed(ids: Iterable<string>): Promise<void> {
  const want = [...new Set(ids)]
  if (want.length === 0 || !(await isEnabled())) return
  const key = await currentKey()
  if (!key) return
  const fresh = (await getMeta<SealedList | null>(K_SEALED, null)) ? null : await encryptValue(key, 'meta', 'sealedProjects', 'check', CHECK_TEXT)
  await db.transaction('rw', db.meta, async () => {
    const now = await getMeta<SealedList | null>(K_SEALED, null)
    const base = now ?? (fresh ? { check: fresh, ids: [] } : null)
    // Another write removed the list meanwhile (encryption turned off): nothing to add to.
    if (!base) return
    const seen = new Set(base.ids)
    const add = want.filter((id) => !seen.has(id))
    if (add.length || !now) await setMeta(K_SEALED, { check: base.check, ids: [...base.ids, ...add] })
  })
}

/**
 * Once per device, hold the projects whose own, task or section content it
 * already holds as ciphertext the server stores (personal-stays-sealed D2), so
 * a device that updates keeps its existing projects.
 */
export async function seedSealedProjects(): Promise<void> {
  if ((await getMeta<boolean>(K_SEALED_SEEDED, false)) || !(await isEnabled()) || !(await currentKey())) return
  const ids = new Set<string>()
  const sealedHere = (row: object) => Object.values((row as EntityRow)._e2ee?.wire ?? {}).includes('c')
  await db.projects.each((p) => { if (sealedHere(p)) ids.add(p.id) })
  await db.sections.each((s) => { if (s.project_id && sealedHere(s)) ids.add(s.project_id) })
  await db.tasks.each((t) => { if (t.project_id && sealedHere(t)) ids.add(t.project_id) })
  await keepSealed(ids)
  await setMeta(K_SEALED_SEEDED, true)
}

/** Encryption turns on for this device outside setEnabled (an answer it cannot use yet). */
async function turnOnHere(): Promise<void> {
  await setMeta(K_ENABLED, true)
  await holdOnTurnOn()
}

/**
 * Encryption turns on for this device (personal-stays-sealed D2): it holds
 * every project it has without a membership, before any later answer's scopes
 * are stored. A membership that names another owner for a project this device
 * created is not taken as its scope here. Without the key yet, the list waits
 * for the next unlock.
 */
async function holdOnTurnOn(): Promise<void> {
  const [memberships, projects, device, me] = await Promise.all([
    db.memberships.toArray(), db.projects.toArray(), getMeta<string | null>('device', null), getMeta<string | null>('userId', null),
  ])
  const byId = new Map(memberships.map((m) => [m.projectId, m]))
  const ids = projects.filter((p) => {
    const m = byId.get(p.id)
    if (!m) return true
    const createdHere = !!device && (p as unknown as EntityRow)._clock?.created_at?.device === device
    return createdHere && !!me && m.ownerId !== me
  }).map((p) => p.id)
  if (await currentKey()) await keepSealed(ids)
  else if (ids.length) await setMeta(K_SEALED_PENDING, [...new Set([...(await getMeta<string[]>(K_SEALED_PENDING, [])), ...ids])])
  await setMeta(K_SEALED_SEEDED, true)
}

/**
 * Whether a project's content is sealed for an encrypted account: no project
 * (Inbox), a project this device holds as personal, or one without a membership.
 */
export async function personalProjects(): Promise<(projectId: string | null | undefined) => boolean> {
  const [shared, list] = await Promise.all([sharedIds(), getMeta<SealedList | null>(K_SEALED, null)])
  const sealed = new Set(list?.ids ?? [])
  return (pid) => !pid || sealed.has(pid) || !shared.has(pid)
}

/** The server reported no key record while this device encrypts. */
export async function isRecordMissing(): Promise<boolean> {
  return getMeta<boolean>(K_MISSING, false)
}

/**
 * Nothing may be pulled or pushed: the account encrypts on this device and
 * either the device holds no key or the server lost the key record.
 */
export async function syncBlocked(): Promise<boolean> {
  if (!(await isEnabled())) return false
  return !(await currentKey()) || (await isRecordMissing())
}

/** Load the stored state into the snapshot (app start, database switch in tests). */
export async function loadEncryptionState(): Promise<EncryptionSnapshot> {
  memKeys.delete(db.name)
  const [enabled, key, record, missing, older, served] = await Promise.all([isEnabled(), currentKey(), cachedRecord(), isRecordMissing(), olderVersions(), getMeta<{ version: number; createdAt: number } | null>(K_SERVED, null)])
  publishEncryption({ enabled, unlocked: !!key, keyVersion: record?.version ?? 0, recordMissing: enabled && missing, olderVersions: olderCount(older), olderRecord: !!served,
    olderRecordDetail: served && record ? olderDetail(served, record) : undefined })
  return snap.get()
}

/**
 * Fetch the server's key record (null when there is none) and adopt it. A record
 * turns encryption on; a missing record never turns it off on a device that
 * encrypts (encryption-state-integrity): a server restored from an older backup,
 * or a hostile one, would otherwise downgrade the device to plaintext. The device
 * is marked "record missing" instead and sync pauses until the user restores the
 * record (restoreKeyRecord) or turns encryption off here (turnOffAfterMissingRecord,
 * disableEncryption). A record with out-of-range derivation parameters is not
 * adopted (KeyRecordParamsError). Network errors propagate.
 */
export async function refreshFromServer(): Promise<KeyRecord | null> {
  let record: KeyRecord | null = null
  try {
    record = (await api.encryptionKeys()).keys
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err
  }
  if (record) {
    try {
      checkRecordParams(record)
    } catch (err) {
      // The account encrypts, but this record is not used or cached: a device
      // without the key stays locked with this reason.
      if (!(await isEnabled())) {
        await turnOnHere()
        publishEncryption({ enabled: true })
      }
      throw err
    }
    const cached = await cachedRecord()
    if (cached && ((await olderThanAdopted(record)) || (await refusedBefore(record)) || (await sealSaysOlder(record, cached)))) {
      // An older record than the one this device uses, served unchanged (a
      // server restored from a backup, e2ee-rollback D6): a warning, never a
      // stop. The device keeps its own record, under the server's version number
      // so a passphrase change or reuploadKeyRecord replaces the served one.
      await setMeta(K_SERVED, servedOf(record))
      publishEncryption({ olderRecord: true, olderRecordDetail: olderDetail({ version: record.version, createdAt: record.createdAt ?? 0 }, cached) })
      return { ...cached, version: record.version }
    }
    await setEnabled(true, record)
  } else if (await isEnabled()) {
    await setMeta(K_MISSING, true)
    publishEncryption({ recordMissing: true })
  }
  return record
}

/**
 * Whether a served key record is older than the newest one this device adopted:
 * an earlier enablement (createdAt) or an earlier version of the same record.
 * A record the device's own upload returns is adopted without this check.
 */
async function olderThanAdopted(record: KeyRecord): Promise<boolean> {
  const hw = await getMeta<RecordMark | null>(K_RECORD_HW, null)
  if (!hw) return false
  const created = record.createdAt ?? 0
  return created < hw.createdAt || (created === hw.createdAt && record.version < hw.version)
}

/** Whether two records are the same record (the seal aside). */
function sameRecord(a: KeyRecord, b: KeyRecord): boolean {
  return a.version === b.version && a.kdf === b.kdf && a.salt === b.salt && a.iterations === b.iterations &&
    a.wrappedByPassphrase === b.wrappedByPassphrase && a.wrappedByRecovery === b.wrappedByRecovery && (a.createdAt ?? 0) === (b.createdAt ?? 0)
}

/**
 * The seal check (e2ee-rollback D9), for a device that holds the key: a served
 * record that differs from the cached one and carries a valid seal is older
 * when its counter is lower than the mark's, which the server cannot change.
 * Without a valid seal, from the writer release and once this device has seen
 * a seal under its key, a record that would keep this device's key (its
 * enablement, or a wrap the cached record has) is an older record relabelled.
 * A record that claims another enablement still locks the device, as before.
 */
async function sealSaysOlder(record: KeyRecord, cached: KeyRecord): Promise<boolean> {
  const key = await currentKey()
  if (!key || sameRecord(record, cached)) return false
  const hw = await getMeta<RecordMark | null>(K_RECORD_HW, null)
  const counter = await openKeyRecordSeal(key, record)
  if (counter !== null) return counter < (hw?.sealCounter ?? 0)
  if (!recordSeals.required || !hw?.sealCounter) return false
  const sameEnablement = (await getMeta<number | null>(K_KEY_FOR, null)) === (record.createdAt ?? null)
  return sameEnablement || record.wrappedByPassphrase === cached.wrappedByPassphrase || record.wrappedByRecovery === cached.wrappedByRecovery
}

function servedOf(record: KeyRecord): ServedRecord {
  return { version: record.version, createdAt: record.createdAt ?? 0, wrappedByPassphrase: record.wrappedByPassphrase, wrappedByRecovery: record.wrappedByRecovery }
}

/** The older record this device refused, served again (D9): refused again, without locking over it. */
async function refusedBefore(record: KeyRecord): Promise<boolean> {
  const s = await getMeta<ServedRecord | null>(K_SERVED, null)
  return !!s?.wrappedByPassphrase && s.version === record.version && s.createdAt === (record.createdAt ?? 0) &&
    s.wrappedByPassphrase === record.wrappedByPassphrase && s.wrappedByRecovery === record.wrappedByRecovery
}

const KEY_CHECK_TEXT = 'key'

/** Whether key is the key this device held last (its check value opens), or failing that opens the kept record's seal. */
async function isLastKey(key: CryptoKey, kept: KeyRecord): Promise<boolean> {
  const check = await getMeta<string | null>(K_KEY_CHECK, null)
  if (check) {
    try {
      return (await decryptValue(key, 'meta', 'keyCheck', 'check', check)) === KEY_CHECK_TEXT
    } catch {
      return false
    }
  }
  return (await openKeyRecordSeal(key, kept)) !== null
}

/** Before adopting a record this device cannot check: keep its record and mark, once, while it has a seal counter. */
async function keepBeforeLock(): Promise<void> {
  const cached = await cachedRecord()
  const mark = await getMeta<RecordMark | null>(K_RECORD_HW, null)
  if (!cached || !mark?.sealCounter || (await getMeta<BeforeLock | null>(K_BEFORE_LOCK, null))) return
  await setMeta(K_BEFORE_LOCK, { record: cached, mark } satisfies BeforeLock)
}

/**
 * After an unlock. When the device adopted a record it could not check and
 * the key that unlocked it also opens the seal of the record kept from before,
 * it is the same key: a different record with a lower counter, or (writer
 * release) without a valid seal, is an older record, and the device goes back
 * to its own record with the D6 warning. Otherwise a valid seal of the record
 * the mark names sets the mark's counter.
 */
async function markSeal(key: CryptoKey, record: KeyRecord): Promise<void> {
  const before = await getMeta<BeforeLock | null>(K_BEFORE_LOCK, null)
  await db.meta.delete(K_BEFORE_LOCK)
  const sameKey = !!before && (await isLastKey(key, before.record))
  let sealCounter = await openKeyRecordSeal(key, record)
  if (before && sameKey && !sameRecord(before.record, record)) {
    if (sealCounter === null ? recordSeals.required : sealCounter < (before.mark.sealCounter ?? 0)) {
      await setMeta(K_RECORD, before.record)
      await setMeta(K_RECORD_HW, before.mark)
      await setMeta(K_KEY_FOR, before.record.createdAt ?? null)
      const served = servedOf(record)
      await setMeta(K_SERVED, served)
      publishEncryption({ olderRecord: true, olderRecordDetail: olderDetail(served, before.record), keyVersion: before.record.version })
      return
    }
  }
  // An unsealed record of the same key keeps the counter from before.
  if (sealCounter === null && sameKey) sealCounter = before!.mark.sealCounter ?? null
  const hw = await getMeta<RecordMark | null>(K_RECORD_HW, null)
  if (!hw || hw.version !== record.version || hw.createdAt !== (record.createdAt ?? 0)) return
  if (sealCounter && sealCounter > (hw.sealCounter ?? 0)) await setMeta(K_RECORD_HW, { ...hw, sealCounter })
}

/**
 * The record with this device's seal (D9). `replaced` is the record it
 * replaces, made under the same account key: the counter goes one past the
 * higher of its seal's and this device's mark. Without `replaced`, a new
 * enablement: a new account key, counted from 1.
 */
async function withSeal(record: KeyRecord, key: CryptoKey | null, replaced?: KeyRecord): Promise<KeyRecord> {
  const { seal: _old, ...rest } = record
  if (!key) return rest
  const hw = await getMeta<RecordMark | null>(K_RECORD_HW, null)
  const before = await getMeta<BeforeLock | null>(K_BEFORE_LOCK, null)
  const counter = replaced ? Math.max((await openKeyRecordSeal(key, replaced)) ?? 0, hw?.sealCounter ?? 0, before?.mark.sealCounter ?? 0) + 1 : 1
  return { ...rest, seal: await sealKeyRecord(key, rest, counter) }
}

/**
 * Settings → Upload this device's key record, after the server served an older
 * one (D6): this device's record replaces it on the server, under the next
 * version number. It wraps the same account key, so other devices keep
 * decrypting and adopt it on their next refresh. 409 when the record changed
 * meanwhile (EncryptionConflictError): the user tries again.
 */
export async function reuploadKeyRecord(): Promise<void> {
  const cached = await cachedRecord()
  const served = await getMeta<{ version: number } | null>(K_SERVED, null)
  if (!cached || !served) return
  const { updatedAt: _updated, ...rest } = cached
  // createdAt tells the server which enablement this record belongs to: a later
  // one than the stored record gets a fresh creation time (e2ee/keys.go Put).
  const key = await currentKey()
  if (!key) throw new Error(t('Unlock this device first: content can only be decrypted with the key.'))
  const stored = (await putOrConflict(await withSeal({ ...rest, version: served.version + 1 }, key, cached))).keys
  await keepKeyFor(stored)
  await setEnabled(true, stored)
}

/** The device's key belongs to a record it uploaded itself, whatever creation time the server gave it. */
async function keepKeyFor(stored: KeyRecord): Promise<void> {
  const key = await currentKey()
  if (key) await storeKey(key, stored)
}

// ---- older versions of content (e2ee-rollback D4) ----

/** One op this device refused because it carried an older version of a value. */
export interface OlderVersion {
  entity: Entity
  entityId: string
  field: string
  /** The refused op's id and server sequence number, for diagnostics. */
  op: string
  seq?: number
  /** When this device refused it (Unix ms). */
  at: number
}

/** How many values (entity, id and field) the refusals are about: what Settings counts. */
export function olderCount(list: readonly OlderVersion[]): number {
  return new Set(list.map((o) => `${o.entity}\u0000${o.entityId}\u0000${o.field}`)).size
}

/** The refusals Settings lists, newest last. */
export async function olderVersions(): Promise<OlderVersion[]> {
  return getMeta<OlderVersion[]>(K_OLDER, [])
}

/** The refusals for Settings → Details, one per value, newest first, with the item's name on this device. */
export async function olderVersionItems(): Promise<(OlderVersion & { name: string })[]> {
  const seen = new Set<string>()
  const list = [...(await olderVersions())].reverse().filter((o) => {
    const k = `${o.entity}\u0000${o.entityId}\u0000${o.field}`
    return !seen.has(k) && !!seen.add(k)
  })
  return Promise.all(list.map(async (o) => {
    const row = await tableOf(o.entity).get(o.entityId).catch(() => undefined)
    const name = row?.title ?? row?.name
    return { ...o, name: typeof name === 'string' && name ? name : t('Untitled') }
  }))
}

/** Record refused ops (once each, at most MAX_OLDER_VERSIONS) and publish the count. */
export async function recordOlderVersions(list: OlderVersion[]): Promise<void> {
  if (list.length === 0) return
  const cur = await olderVersions()
  const seen = new Set(cur.map((o) => o.op))
  const next = [...cur, ...list.filter((o) => !seen.has(o.op) && seen.add(o.op))].slice(-MAX_OLDER_VERSIONS)
  await setMeta(K_OLDER, next)
  publishEncryption({ olderVersions: olderCount(next) })
}

/** Settings → Clear: forget the list (nothing else changes). */
export async function clearOlderVersions(): Promise<void> {
  await db.meta.delete(K_OLDER)
  publishEncryption({ olderVersions: 0 })
}

/**
 * Adopt the profile's encryption status (App start). A changed key version
 * refreshes the cached record so an offline unlock uses the current wrap; the
 * account key itself never changes, so an unlocked device stays unlocked.
 */
export async function adoptProfile(status: EncryptionStatus | undefined, minClientVersion?: number): Promise<void> {
  if (minClientVersion !== undefined) publishEncryption({ updateRequired: minClientVersion > CLIENT_VERSION })
  await loadEncryptionState()
  if (!status) return
  const record = await cachedRecord()
  if (status.enabled && record?.version === status.keyVersion) {
    if (!(await isEnabled())) await setEnabled(true, record)
    return
  }
  if (!status.enabled && !(await isEnabled())) return
  try {
    await refreshFromServer()
  } catch {
    // Offline or a transient error: the next sync re-checks.
    if (status.enabled && !(await isEnabled())) await turnOnHere()
  }
}

// ---- unlock throttling ----

async function checkThrottle(now: number): Promise<number[]> {
  const recent = (await getMeta<number[]>(K_FAILURES, [])).filter((item) => now - item < FAILURE_WINDOW_MS)
  if (recent.length >= MAX_FAILURES) throw new UnlockThrottledError(recent[0] + FAILURE_WINDOW_MS)
  return recent
}

async function attempt<T>(fn: () => Promise<T>, now = Date.now()): Promise<T> {
  const recent = await checkThrottle(now)
  try {
    const out = await fn()
    await setMeta(K_FAILURES, [])
    return out
  } catch (err) {
    await setMeta(K_FAILURES, [...recent, now])
    throw err
  }
}

// ---- account actions ----

async function recordForUnlock(): Promise<KeyRecord> {
  try {
    const r = await refreshFromServer()
    if (r) return r
  } catch (err) {
    // A record this client refuses keeps the device locked, with that reason.
    if (err instanceof KeyRecordParamsError) throw err
    // Offline: fall back to the cached record (offline unlock).
  }
  const cached = await cachedRecord()
  if (!cached) throw new Error(t('Encryption is not enabled for this account, or the key record is not available offline.'))
  return cached
}

/**
 * Unlock this device with the passphrase or the recovery key. The key is kept
 * non-extractable in IndexedDB so the device works offline afterwards.
 */
export async function unlock(secret: string, kind: 'passphrase' | 'recovery', opts: { now?: number } = {}): Promise<void> {
  const record = await recordForUnlock()
  const key = await attempt(() => (kind === 'passphrase' ? unlockWithPassphrase(record, secret) : unlockWithRecoveryKey(record, secret)), opts.now)
  await storeKey(key, record)
}

/** Lock: forget the key on this device and pause sync until unlocked (local data stays). */
export async function lock(): Promise<void> {
  await storeKey(null)
}

/**
 * Enable encryption (design D1): the key record is created on the server first
 * (409 when another device was faster), then the device keeps the key and the
 * caller starts the re-write job. Returns the recovery key to show once.
 * @internal
 */
export async function enableEncryption(passphrase: string, opts: { iterations?: number } = {}): Promise<{ recoveryKey: string }> {
  const prepared = await prepareEnable(passphrase, opts)
  await commitEnable(prepared)
  return { recoveryKey: prepared.recoveryKey }
}

/** A key record generated on this device, not yet stored on the server (the wizard shows its recovery key first). */
export interface PreparedEnable {
  record: KeyRecord
  key: CryptoKey
  recoveryKey: string
}

/** Step 1 of enabling: derive and wrap locally; nothing leaves the device. */
export function prepareEnable(passphrase: string, opts: { iterations?: number } = {}): Promise<PreparedEnable> {
  return createKeyRecord(passphrase, opts)
}

/**
 * Step 2, after the user saved the recovery key and acknowledged the risk: store the record and keep the key.
 * `digestDisabled`: the server turned the weekly email digest off (stats-and-review), since it would carry titles.
 * `issueConnectionsStopped`: the names of the issue connections the server stopped (issue-import D11).
 */
export async function commitEnable({ record, key }: PreparedEnable): Promise<{ digestDisabled: boolean; issueConnectionsStopped: string[] }> {
  let stored: KeyRecord
  let digestDisabled = false
  let issueConnectionsStopped: string[] = []
  try {
    const res = await api.putEncryptionKeys(await withSeal(record, key))
    stored = res.keys
    digestDisabled = !!res.digestDisabled
    issueConnectionsStopped = res.issueConnectionsStopped ?? []
  } catch (err) {
    if (err instanceof ApiError && err.code === 'encryption_conflict') {
      await refreshFromServer().catch(() => undefined)
      throw new EncryptionConflictError()
    }
    throw err
  }
  await storeKey(key, stored)
  await setEnabled(true, stored)
  await db.meta.delete(K_DISCARD)
  return { digestDisabled, issueConnectionsStopped }
}

/** Change the passphrase: re-wrap only, no content op (design D1). Needs the current passphrase. */
export async function changePassphrase(current: string, next: string, opts: { iterations?: number } = {}): Promise<void> {
  await forgetBiometric()
  const record = await refreshFromServer()
  if (!record) throw new Error(t('Encryption is not enabled for this account.'))
  const rewrapped = await attempt(() => rewrapWithPassphrase(record, current, next, opts))
  // The seal needs the key; a locked device has just proved the passphrase.
  const key = (await currentKey()) ?? (await unlockWithPassphrase(record, current))
  // The record's createdAt names its enablement (an older record served, D6).
  const stored = (await putOrConflict(await withSeal({ ...rewrapped, createdAt: record.createdAt }, key, record))).keys
  await keepKeyFor(stored)
  await setEnabled(true, stored)
}

/** Reset a forgotten passphrase with the recovery key; returns the new recovery key (the old one stops working). */
export async function resetPassphrase(recoveryKey: string, next: string, opts: { iterations?: number } = {}): Promise<{ recoveryKey: string }> {
  await forgetBiometric()
  const record = await refreshFromServer()
  if (!record) throw new Error(t('Encryption is not enabled for this account.'))
  const reset = await attempt(() => resetWithRecoveryKey(record, recoveryKey, next, opts))
  const stored = (await putOrConflict(await withSeal({ ...reset.record, createdAt: record.createdAt }, reset.key, record))).keys
  await storeKey(reset.key, stored)
  await setEnabled(true, stored)
  return { recoveryKey: reset.recoveryKey }
}

async function putOrConflict(record: KeyRecord): Promise<{ keys: KeyRecord }> {
  try {
    return await api.putEncryptionKeys(record)
  } catch (err) {
    if (err instanceof ApiError && err.code === 'encryption_conflict') throw new EncryptionConflictError()
    throw err
  }
}

/**
 * Disable (design D7): delete the key record on the server first, so other
 * devices stop encrypting, then the caller re-writes content as plaintext. The
 * key stays on this device so ciphertext that still arrives can be decrypted
 * and re-written; lock() forgets it.
 */
export async function disableEncryption(): Promise<void> {
  if (!(await currentKey())) throw new Error(t('Unlock this device first: content can only be decrypted with the key.'))
  await api.deleteEncryptionKeys().catch((err) => {
    if (!(err instanceof ApiError && err.status === 404)) throw err
  })
  await setEnabled(false, null)
}

/**
 * The server lost the key record while this device encrypts (encryption-state-integrity):
 * upload the record this device cached as a new record (version 1). It wraps the
 * same account key, so other devices keep decrypting with the same passphrase. A
 * device without the key proves the passphrase against the cached record first.
 * When another device was faster (409), its record is adopted instead.
 */
export async function restoreKeyRecord(passphrase?: string): Promise<void> {
  const cached = await cachedRecord()
  if (!cached) throw new Error(t('This device has no copy of the key record. Turn encryption off on this device, or unlock another device that still has it.'))
  let key = await currentKey()
  if (!key) {
    if (!passphrase) throw new Error(t('Enter your encryption passphrase to restore the key record.'))
    key = await attempt(() => unlockWithPassphrase(cached, passphrase))
  }
  const { createdAt: _created, updatedAt: _updated, ...rest } = cached
  let stored: KeyRecord
  try {
    stored = (await api.putEncryptionKeys(await withSeal({ ...rest, version: 1 }, key, cached))).keys
  } catch (err) {
    if (err instanceof ApiError && err.code === 'encryption_conflict') {
      await refreshFromServer()
      return
    }
    throw err
  }
  await storeKey(key, stored)
  await setEnabled(true, stored)
}

/**
 * The user's explicit choice after the server lost the key record: stop
 * encrypting on this device. No server call (there is no record to delete). The
 * key stays, as with disableEncryption, so ciphertext that still arrives is
 * re-written as plaintext; the caller starts the decrypt job when unlocked.
 */
export async function turnOffAfterMissingRecord(): Promise<void> {
  await setEnabled(false, null)
}

/**
 * Both passphrase and recovery key lost: delete the key record and discard the
 * encrypted content, which nobody can read any more. Undecryptable content is
 * tombstoned as it arrives (e2eeSync).
 */
export async function disableWithoutKey(): Promise<void> {
  await api.deleteEncryptionKeys().catch((err) => {
    if (!(err instanceof ApiError && err.status === 404)) throw err
  })
  await setMeta(K_DISCARD, true)
  await storeKey(null)
  await setEnabled(false, null)
}

/** Delete superseded content operations on the server (design D7). */
export async function purgeHistory(): Promise<{ purged: number; notice: string }> {
  return api.purgeEncryptionHistory()
}

/** Settings → Sign out clears local data; forget the in-memory key as well. */
export function forgetMemoryKeys(): void {
  memKeys.clear()
  publishEncryption({ enabled: false, unlocked: false, keyVersion: 0, migration: null, recordMissing: false, olderVersions: 0, olderRecord: false })
}

/** A content value the UI should mark: plaintext on the server while the account encrypts. */
export function notYetEncrypted(row: { _e2ee?: { wire?: Record<string, string> } } & Record<string, unknown>, entity: Entity, personal = true): boolean {
  if (!snap.get().enabled || !personal) return false
  const values = entity === 'task' ? Object.entries((row.fields ?? {}) as Record<string, unknown>).map(([id, v]) => [`fields.${id}`, v] as const) : []
  for (const [f, v] of [...(CONTENT_FIELDS[entity] ?? []).map((f) => [f, row[f]] as const), ...values]) {
    const text = contentToString(entity, f, v)
    if (!text || isEnvelope(v)) continue
    const w = row._e2ee?.wire?.[f]
    if (w !== 'c' && w !== 'x') return true
  }
  return false
}

// ---- REST reads shown in the UI (history, activity, feed) ----

/**
 * Decrypt a value read from the server outside sync (revision history, server
 * activity pages) for display. Plaintext passes through; an envelope that does
 * not open with this device's key, or with no key, shows UNDECRYPTABLE. With
 * `ts`, the timestamp of the op that wrote the value, a v2 value sealed for
 * another timestamp shows UNDECRYPTABLE too (e2ee-rollback D4). With `before`,
 * for a value replaced by a change at that timestamp (its `from`), a v2 value
 * stamped after it shows UNDECRYPTABLE: it cannot be the earlier value.
 */
export async function displayValue(entity: Entity, entityId: string, field: string, value: unknown, ts?: number, before?: number): Promise<unknown> {
  if (!isContentField(entity, field) || !isEnvelope(value)) return value
  const key = await currentKey()
  if (!key) return UNDECRYPTABLE
  const stamp = stampOf(value)
  if (before !== undefined && stamp !== null && stamp > before) return UNDECRYPTABLE
  try {
    return contentFromString(entity, field, await decryptValue(key, entity, entityId, field, value, ts))
  } catch {
    return UNDECRYPTABLE
  }
}

/** Decrypt the from/to values of history or activity changes; `ts` is the timestamp of the change (its `to` value's op). */
export async function decryptChanges<T extends { field: string; from: unknown; to: unknown }>(entity: Entity, entityId: string, changes: T[], ts?: number): Promise<T[]> {
  return Promise.all(changes.map(async (c) => ({
    ...c, from: await displayValue(entity, entityId, c.field, c.from, undefined, ts), to: await displayValue(entity, entityId, c.field, c.to, ts),
  })))
}

type ActivityLike = { entity: 'task' | 'project' | 'comment' | 'time_entry'; entityId: string; taskId?: string; taskTitle?: string; taskTitleThen?: string; changes: { field: string; from: unknown; to: unknown }[] }

/** A title at the time as shown (activity-title-then D6): one that does not decrypt is unknown, so the view falls back. */
async function titleThenShown(taskId: string, v: string): Promise<string | undefined> {
  const shown = await displayValue('task', taskId, 'title', v)
  return typeof shown === 'string' && shown !== '' && shown !== UNDECRYPTABLE ? shown : undefined
}

/** Decrypt the values and resolved task titles of a page of server activity events. */
export async function decryptActivityPage<P extends { events: ActivityLike[] }>(page: P): Promise<P> {
  const events = await Promise.all(page.events.map(async (e) => ({
    ...e,
    changes: await decryptChanges(e.entity, e.entityId, e.changes),
    ...(e.taskTitle !== undefined && e.taskId ? { taskTitle: (await displayValue('task', e.taskId, 'title', e.taskTitle)) as string } : {}),
    ...(e.taskTitleThen !== undefined && e.taskId ? { taskTitleThen: await titleThenShown(e.taskId, e.taskTitleThen) } : {}),
  })))
  return { ...page, events }
}

// ---- biometric unlock in a native shell (OpenSpec change native-shells, design D7) ----

/** The key record (its creation time) the key stored behind the biometrics belongs to. */
const K_BIOMETRIC = 'e2ee:biometricFor'

/** Whether this device can offer, and has, biometric unlock. */
export async function biometricUnlockState(): Promise<{ available: boolean; enabled: boolean }> {
  if (!shellHas('biometric')) return { available: false, enabled: false }
  return { available: true, enabled: (await getMeta<number | null>(K_BIOMETRIC, null)) != null }
}

/**
 * After a successful unlock with `secret`: unwrap the account key once more as
 * extractable, hand its raw bytes to the shell to keep behind the device's
 * biometrics, and drop the extractable copy. Returns false when the shell refused.
 */
export async function enableBiometricUnlock(secret: string, kind: 'passphrase' | 'recovery'): Promise<boolean> {
  if (!shellHas('biometric')) return false
  const record = await recordForUnlock()
  const key = kind === 'passphrase' ? await unlockWithPassphrase(record, secret, true) : await unlockWithRecoveryKey(record, secret, true)
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key))
  try {
    if (!(await biometricStore(b64url(raw)))) return false
  } finally {
    raw.fill(0)
  }
  await setMeta(K_BIOMETRIC, record.createdAt ?? 0)
  return true
}

/**
 * Unlocks with the key kept behind the device's biometrics: the shell shows its
 * prompt and returns the raw key, imported here as non-extractable. False when the
 * prompt was cancelled, the key was invalidated (biometrics changed) or belongs to
 * an older account key (encryption turned off and on again); the passphrase remains.
 */
export async function unlockWithBiometrics(): Promise<boolean> {
  const stored = await getMeta<number | null>(K_BIOMETRIC, null)
  if (stored == null || !shellHas('biometric')) return false
  const record = await recordForUnlock()
  if (stored !== (record.createdAt ?? 0)) {
    await forgetBiometric()
    return false
  }
  const raw = await biometricRead()
  if (!raw) return false
  const key = await crypto.subtle.importKey('raw', fromB64url(raw), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  await storeKey(key, record)
  return true
}

/** Forgets the key kept behind the biometrics (sign-out, passphrase change, encryption off). */
export async function forgetBiometric(): Promise<void> {
  biometricForget()
  await db.meta.delete(K_BIOMETRIC)
}
