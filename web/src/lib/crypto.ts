import { t } from './i18n'
import { b64url, fromB64url } from './base64'
// End-to-end encryption primitives (OpenSpec change `e2ee`, design D1 and D3).
// Only the browser's built-in Web Crypto API is used: no dependency, no
// home-grown primitive. Everything here is pure (no storage, no network) so it
// can be tested with known-answer vectors.
//
// Key hierarchy (all client-side):
//   account key (DEK)   AES-256-GCM, 256 random bits from crypto.getRandomValues
//   passphrase key      PBKDF2-HMAC-SHA-256(passphrase, 16-byte salt, 600,000) -> AES-KW-256
//   recovery key        256 random bits, shown once as 56 base32 characters
//                       (52 for the key + 4 checksum), HKDF-SHA-256 -> AES-KW-256
// The DEK is wrapped (AES-KW, RFC 3394) under both; only the wrapped blobs and
// the derivation parameters reach the server (the key record).
//
// Content value format, carried as an ordinary string through the op log:
//   "enc:v1:" + base64url(nonce(12) || AES-256-GCM(utf8(plaintext)) incl. 16-byte tag)
//   additional authenticated data = utf8(entity + "\0" + entityId + "\0" + field)
// The binding makes a value moved to another field or entity fail authentication.
//
// Format version 2 (OpenSpec change e2ee-rollback) adds the timestamp of the op
// that carries the value, so an older ciphertext cannot come back as a newer op:
//   "enc:v2:" + base64url(stamp(8, big-endian) || nonce(12) || AES-256-GCM(...) incl. tag)
//   additional authenticated data = utf8("opentodo/e2ee/v2\0" + entity + "\0" + entityId + "\0" + field + "\0") || stamp(8)
// The stamp is in the clear (the server checks it equals the op's timestamp)
// and authenticated. Both versions are read; which one is written is WRITE_V2
// in e2eeEnvelope.ts.
// Nonces are 96 random bits per encryption; with a single key per account the
// collision probability stays negligible far beyond any realistic number of
// edits (NIST SP 800-38D's 2^32 bound for random nonces).

export const PREFIX = 'enc:'
export const PREFIX_V1 = 'enc:v1:'
export const PREFIX_V2 = 'enc:v2:'
/** The largest v2 stamp: Number.MAX_SAFE_INTEGER, as internal/e2ee MaxStamp. */
export const MAX_STAMP = Number.MAX_SAFE_INTEGER
const STAMP_BYTES = 8
const V2_LABEL = 'opentodo/e2ee/v2'
export const KDF_PBKDF2_SHA256 = 1
export const PBKDF2_ITERATIONS = 600_000
export const MIN_PASSPHRASE_LENGTH = 12
/**
 * PBKDF2 iteration counts a key record may carry (encryption-state-integrity,
 * e2ee-iteration-floor): the same range the server stores, so the floor is the
 * count this client writes. Every record a server ever accepted is in it.
 */
export const ACCEPTED_ITERATIONS = Object.freeze({ min: PBKDF2_ITERATIONS, max: 10_000_000 })
/**
 * The range checkRecordParams applies: ACCEPTED_ITERATIONS. A record outside it
 * came from a broken or hostile server (too few: cheap to brute-force; too
 * many: the device hangs). Mutable only so tests can derive keys quickly.
 */
export const ITERATION_LIMITS: { min: number; max: number } = { ...ACCEPTED_ITERATIONS }
/**
 * Largest plaintext (UTF-8 bytes) a content field may hold on an encrypted
 * account: its envelope is 64,047 bytes of JSON, under the
 * server's unchanged 64 KiB value limit (design D3).
 */
export const MAX_PLAINTEXT_BYTES = 48_000
const NONCE_BYTES = 12
const RECOVERY_INFO = 'opentodo/e2ee/recovery-kek/v1'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** A value failed to decrypt: wrong key, tampered ciphertext, or moved to another field. */
export class DecryptError extends Error {
  constructor(message = t('cannot decrypt this value')) {
    super(message)
  }
}

/**
 * An authentic v2 value arrived in an op with another timestamp than the one it
 * was sealed for: an older value served again (e2ee-rollback, design D4).
 */
export class StampMismatchError extends DecryptError {
  constructor(public stamp: number, public ts: number) {
    super()
  }
}

/** The passphrase or recovery key did not unwrap the account key. */
export class WrongSecretError extends Error {
  constructor(message = t('the passphrase or recovery key is not correct')) {
    super(message)
  }
}

/** A recovery key was mistyped (bad length, characters or checksum). */
export class RecoveryKeyFormatError extends Error {
  constructor(message = t('this is not a valid recovery key; check for typos')) {
    super(message)
  }
}

/** A key record's derivation parameters are outside what this client accepts. */
export class KeyRecordParamsError extends Error {
  constructor(public iterations: number) {
    super(t('The encryption key record from the server uses {n} key derivation iterations, outside the accepted range. This device stays locked; ask the server operator to check the server.', { n: iterations }))
  }
}

/** Throws KeyRecordParamsError when the record's iteration count is out of range or not an integer. */
export function checkRecordParams(record: KeyRecord): void {
  const n = record.iterations
  if (!Number.isInteger(n) || n < ITERATION_LIMITS.min || n > ITERATION_LIMITS.max) throw new KeyRecordParamsError(n)
}

/** What the server stores: wrapped keys and derivation parameters (design D1). */
export interface KeyRecord {
  version: number
  kdf: number
  salt: string
  iterations: number
  wrappedByPassphrase: string
  wrappedByRecovery: string
  createdAt?: number
  updatedAt?: number
  /** counter(8) || nonce(12) || tag(16), base64url: the record's MAC under the account key (e2ee-rollback D9). */
  seal?: string
}

// ---- encoding ----

const enc = new TextEncoder()
const dec = new TextDecoder('utf-8', { fatal: true })

type Bytes = Uint8Array<ArrayBuffer>

export function utf8(s: string): Bytes {
  return enc.encode(s)
}

function random(n: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(n))
}

/** True for a string that starts like a ciphertext envelope (the server's loose check). */
export function isCiphertext(v: unknown): v is string {
  return typeof v === 'string' && v.startsWith(PREFIX)
}

const ENVELOPE = /^enc:v[0-9]+:[A-Za-z0-9_-]{38,}$/

/**
 * True for a well-formed envelope: "enc:vN:" and at least nonce + tag of
 * base64url. Stricter than isCiphertext so a title someone typed as "enc: …"
 * is still treated (and encrypted) as text.
 */
export function isEnvelope(v: unknown): v is string {
  return typeof v === 'string' && ENVELOPE.test(v)
}

// ---- keys ----

/** A fresh account key. Extractable only so it can be wrapped once; callers keep a non-extractable copy. */
export function generateAccountKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
}

export function randomSalt(): Bytes {
  return random(16)
}

/** The passphrase key (design D1): PBKDF2-SHA-256 into a non-extractable AES-KW key. */
export async function derivePassphraseKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', utf8(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as Bytes, iterations },
    base, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey'],
  )
}

/** The recovery key's wrapping key: HKDF-SHA-256 with a fixed context, so a passphrase change never touches it. */
export async function deriveRecoveryKey(raw: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', raw as Bytes, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8(RECOVERY_INFO) },
    base, { name: 'AES-KW', length: 256 }, false, ['wrapKey', 'unwrapKey'],
  )
}

export async function wrapAccountKey(dek: CryptoKey, kek: CryptoKey): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.wrapKey('raw', dek, kek, 'AES-KW')))
}

/** Unwrap the account key; `extractable` only for the moment a re-wrap needs it. */
export async function unwrapAccountKey(wrapped: string, kek: CryptoKey, extractable = false): Promise<CryptoKey> {
  try {
    return await crypto.subtle.unwrapKey('raw', fromB64url(wrapped), kek, 'AES-KW', { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt'])
  } catch {
    // AES-KW's integrity check fails for a wrong key-encryption key.
    throw new WrongSecretError()
  }
}

// ---- recovery key text ----

function base32(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const b of bytes) {
    value = (value << 8) | b
    bits += 8
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31]
  return out
}

function fromBase32(s: string): Uint8Array {
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const c of s) {
    const v = BASE32.indexOf(c)
    if (v < 0) throw new RecoveryKeyFormatError()
    value = ((value << 5) | v) & 0xffff
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

async function checksum(raw: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', raw as Bytes))
  // 20 bits of the hash as four base32 characters.
  return base32(h.slice(0, 3)).slice(0, 4)
}

/** 32 random bytes as 14 groups of four base32 characters, the last group a checksum. */
export async function formatRecoveryKey(raw: Uint8Array): Promise<string> {
  if (raw.length !== 32) throw new Error('a recovery key is 32 bytes')
  const text = base32(raw) + (await checksum(raw))
  return text.match(/.{4}/g)!.join('-')
}

/**
 * Parse a typed recovery key: case, spaces and dashes are ignored and the digits
 * 0, 1 and 8 read as O, I and B (they are not in the alphabet). Throws
 * RecoveryKeyFormatError on a wrong length, character or checksum.
 */
export async function parseRecoveryKey(text: string): Promise<Uint8Array> {
  const s = text.toUpperCase().replace(/[\s-]/g, '').replace(/0/g, 'O').replace(/1/g, 'I').replace(/8/g, 'B')
  if (s.length !== 56) throw new RecoveryKeyFormatError()
  const raw = fromBase32(s.slice(0, 52)).slice(0, 32)
  if (raw.length !== 32 || base32(raw) !== s.slice(0, 52)) throw new RecoveryKeyFormatError()
  if ((await checksum(raw)) !== s.slice(52)) throw new RecoveryKeyFormatError()
  return raw
}

export function generateRecoveryBytes(): Bytes {
  return random(32)
}

// ---- key record lifecycle ----

/** Import a raw DEK as the non-extractable key a device keeps. */
async function nonExtractable(dek: CryptoKey): Promise<CryptoKey> {
  const raw = await crypto.subtle.exportKey('raw', dek)
  try {
    return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  } finally {
    new Uint8Array(raw).fill(0)
  }
}

/**
 * Enablement (design D1): a new account key wrapped under the passphrase and a
 * new recovery key. Returns the record for the server, the device's
 * non-extractable key and the recovery key text to show once.
 */
export async function createKeyRecord(passphrase: string, opts: { iterations?: number } = {}): Promise<{ record: KeyRecord; key: CryptoKey; recoveryKey: string }> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) throw new Error(t('the passphrase must have at least {n} characters', { n: MIN_PASSPHRASE_LENGTH }))
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS
  const dek = await generateAccountKey()
  const salt = randomSalt()
  const recovery = generateRecoveryBytes()
  const record: KeyRecord = {
    version: 1, kdf: KDF_PBKDF2_SHA256, salt: b64url(salt), iterations,
    wrappedByPassphrase: await wrapAccountKey(dek, await derivePassphraseKey(passphrase, salt, iterations)),
    wrappedByRecovery: await wrapAccountKey(dek, await deriveRecoveryKey(recovery)),
  }
  const recoveryKey = await formatRecoveryKey(recovery)
  recovery.fill(0)
  return { record, key: await nonExtractable(dek), recoveryKey }
}

export async function unlockWithPassphrase(record: KeyRecord, passphrase: string, extractable = false): Promise<CryptoKey> {
  if (record.kdf !== KDF_PBKDF2_SHA256) throw new Error(t('unsupported key derivation {kdf}; update the app', { kdf: record.kdf }))
  checkRecordParams(record)
  const kek = await derivePassphraseKey(passphrase, fromB64url(record.salt), record.iterations)
  return unwrapAccountKey(record.wrappedByPassphrase, kek, extractable)
}

export async function unlockWithRecoveryKey(record: KeyRecord, recoveryKey: string, extractable = false): Promise<CryptoKey> {
  const raw = await parseRecoveryKey(recoveryKey)
  return unwrapAccountKey(record.wrappedByRecovery, await deriveRecoveryKey(raw), extractable)
}

/**
 * Passphrase change: re-wrap the same account key under a new passphrase and a
 * new salt; content is not re-encrypted and the recovery wrap is kept.
 */
export async function rewrapWithPassphrase(record: KeyRecord, currentPassphrase: string, newPassphrase: string, opts: { iterations?: number } = {}): Promise<KeyRecord> {
  if (newPassphrase.length < MIN_PASSPHRASE_LENGTH) throw new Error(t('the passphrase must have at least {n} characters', { n: MIN_PASSPHRASE_LENGTH }))
  const dek = await unlockWithPassphrase(record, currentPassphrase, true)
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS
  const salt = randomSalt()
  return {
    version: record.version + 1, kdf: KDF_PBKDF2_SHA256, salt: b64url(salt), iterations,
    wrappedByPassphrase: await wrapAccountKey(dek, await derivePassphraseKey(newPassphrase, salt, iterations)),
    wrappedByRecovery: record.wrappedByRecovery,
  }
}

/**
 * Forgotten passphrase: the recovery key unwraps the account key, which is
 * re-wrapped under a new passphrase and a new recovery key (the old one stops
 * working). Returns the new record, the device key and the new recovery key text.
 */
export async function resetWithRecoveryKey(record: KeyRecord, recoveryKey: string, newPassphrase: string, opts: { iterations?: number } = {}): Promise<{ record: KeyRecord; key: CryptoKey; recoveryKey: string }> {
  if (newPassphrase.length < MIN_PASSPHRASE_LENGTH) throw new Error(t('the passphrase must have at least {n} characters', { n: MIN_PASSPHRASE_LENGTH }))
  const dek = await unlockWithRecoveryKey(record, recoveryKey, true)
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS
  const salt = randomSalt()
  const recovery = generateRecoveryBytes()
  const next: KeyRecord = {
    version: record.version + 1, kdf: KDF_PBKDF2_SHA256, salt: b64url(salt), iterations,
    wrappedByPassphrase: await wrapAccountKey(dek, await derivePassphraseKey(newPassphrase, salt, iterations)),
    wrappedByRecovery: await wrapAccountKey(dek, await deriveRecoveryKey(recovery)),
  }
  const text = await formatRecoveryKey(recovery)
  recovery.fill(0)
  return { record: next, key: await nonExtractable(dek), recoveryKey: text }
}

// ---- the key record's seal (e2ee-rollback D9) ----

const SEAL_LABEL = 'opentodo/e2ee/record/v1\0'
const SEAL_BYTES = 36
const MAX_SEAL_COUNTER = 2 ** 53 - 1

function u64(n: number): Bytes {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, BigInt(n))
  return b
}

/** The seal's additional data: its label, then fixed-length numbers and raw wraps, or null for a malformed record. */
function sealAAD(record: KeyRecord, counter: number): Bytes | null {
  let parts: Uint8Array[]
  try {
    parts = [fromB64url(record.salt), fromB64url(record.wrappedByPassphrase), fromB64url(record.wrappedByRecovery)]
  } catch {
    return null
  }
  const nums = [counter, record.version, record.kdf, record.iterations]
  if (parts[0].length !== 16 || parts[1].length !== 40 || parts[2].length !== 40 || record.version < 1 ||
    !nums.every((n) => Number.isSafeInteger(n) && n >= 0) || counter < 1 || counter > MAX_SEAL_COUNTER) return null
  const out = [utf8(SEAL_LABEL), ...nums.map(u64), ...parts]
  const all = new Uint8Array(out.reduce((n, b) => n + b.length, 0))
  let at = 0
  for (const b of out) { all.set(b, at); at += b.length }
  return all
}

/**
 * The record's seal: an AES-GCM tag over an empty plaintext, the additional
 * data the record's numbers, wraps and a counter the devices raise with every
 * upload under this account key. AES-GCM
 * itself is the MAC because the device keeps the account key non-extractable.
 */
export async function sealKeyRecord(key: CryptoKey, record: KeyRecord, counter: number, nonce?: Uint8Array): Promise<string> {
  const aad = sealAAD(record, counter)
  if (!aad) throw new Error('malformed key record')
  const iv = (nonce ? new Uint8Array(nonce) : random(NONCE_BYTES)) as Bytes
  const tag = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, new Uint8Array(0)))
  const out = new Uint8Array(SEAL_BYTES)
  out.set(u64(counter), 0)
  out.set(iv, 8)
  out.set(tag, 8 + NONCE_BYTES)
  return b64url(out)
}

/** The counter of a record's valid seal, or null: no seal, another key, or changed numbers or wraps. */
export async function openKeyRecordSeal(key: CryptoKey, record: KeyRecord): Promise<number | null> {
  if (!record.seal) return null
  let body: Uint8Array
  try {
    body = fromB64url(record.seal)
  } catch {
    return null
  }
  if (body.length !== SEAL_BYTES) return null
  const at = Number(new DataView(body.buffer, body.byteOffset, 8).getBigUint64(0))
  const aad = sealAAD(record, at)
  if (!aad) return null
  try {
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(8, 8 + NONCE_BYTES) as Bytes, additionalData: aad }, key, body.slice(8 + NONCE_BYTES) as Bytes)
    return at
  } catch {
    return null
  }
}

// ---- content values ----

/** The additional authenticated data binding a value to where it belongs. */
export function bindingOf(entity: string, entityId: string, field: string): Bytes {
  return utf8(`${entity}\u0000${entityId}\u0000${field}`)
}

/**
 * Encrypt one content value. `nonce` is for known-answer tests only; production
 * calls always draw a fresh random one.
 */
export async function encryptValue(key: CryptoKey, entity: string, entityId: string, field: string, plaintext: string, nonce?: Uint8Array): Promise<string> {
  const iv = (nonce ?? random(NONCE_BYTES)) as Bytes
  if (iv.length !== NONCE_BYTES) throw new Error('nonce must be 12 bytes')
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bindingOf(entity, entityId, field), tagLength: 128 }, key, utf8(plaintext)))
  const out = new Uint8Array(NONCE_BYTES + ct.length)
  out.set(iv)
  out.set(ct, NONCE_BYTES)
  return PREFIX_V1 + b64url(out)
}

/** The v2 additional data: a version label, the binding, then the stamp. */
export function bindingV2Of(entity: string, entityId: string, field: string, stamp: number): Bytes {
  const label = utf8(`${V2_LABEL}\u0000${entity}\u0000${entityId}\u0000${field}\u0000`)
  const out = new Uint8Array(label.length + STAMP_BYTES)
  out.set(label)
  new DataView(out.buffer).setBigUint64(label.length, BigInt(stamp))
  return out
}

function validStamp(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 1 && n <= MAX_STAMP
}

/** The v2 envelope's body: stamp || nonce || ciphertext and tag; null when it is not a well-formed v2 envelope. */
function v2Body(value: string): { stamp: number; raw: Uint8Array } | null {
  if (!value.startsWith(PREFIX_V2)) return null
  let raw: Uint8Array
  try {
    raw = fromB64url(value.slice(PREFIX_V2.length))
  } catch {
    return null
  }
  // Canonical unpadded base64url only, as the Go side decodes strictly (no
  // stray trailing bits, no padding): the body must be exactly what its bytes encode to.
  if (b64url(raw) !== value.slice(PREFIX_V2.length) || raw.length < STAMP_BYTES + NONCE_BYTES + 16) return null
  const big = new DataView(raw.buffer, raw.byteOffset).getBigUint64(0)
  if (big > BigInt(MAX_STAMP)) return null
  const stamp = Number(big)
  return validStamp(stamp) ? { stamp, raw } : null
}

/**
 * The stamp of a well-formed v2 envelope, read from its clear header without a
 * key (internal/e2ee Stamp); null for anything else, v1 included.
 */
export function stampOf(value: unknown): number | null {
  return typeof value === 'string' ? (v2Body(value)?.stamp ?? null) : null
}

/** True for a value that starts like a v2 envelope, well formed or not. */
export function isV2(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX_V2)
}

/**
 * Encrypt one content value as a v2 envelope sealed for `stamp`, the timestamp
 * of the op that carries it. `nonce` is for known-answer tests only.
 */
export async function encryptValueV2(key: CryptoKey, stamp: number, entity: string, entityId: string, field: string, plaintext: string, nonce?: Uint8Array): Promise<string> {
  if (!validStamp(stamp)) throw new Error('the stamp must be a positive millisecond timestamp')
  const iv = (nonce ?? random(NONCE_BYTES)) as Bytes
  if (iv.length !== NONCE_BYTES) throw new Error('nonce must be 12 bytes')
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bindingV2Of(entity, entityId, field, stamp), tagLength: 128 }, key, utf8(plaintext)))
  const out = new Uint8Array(STAMP_BYTES + NONCE_BYTES + ct.length)
  new DataView(out.buffer).setBigUint64(0, BigInt(stamp))
  out.set(iv, STAMP_BYTES)
  out.set(ct, STAMP_BYTES + NONCE_BYTES)
  return PREFIX_V2 + b64url(out)
}

/**
 * Decrypt one content value of either version; throws DecryptError when it is
 * not authentic for this key and location. With `ts`, the timestamp of the op
 * it arrived in, an authentic v2 value sealed for another timestamp throws
 * StampMismatchError (an older value served again); without it the stamp is
 * not compared (a reader that has no op, such as a shared page's snapshot).
 */
export async function decryptValue(key: CryptoKey, entity: string, entityId: string, field: string, value: string, ts?: number): Promise<string> {
  if (value.startsWith(PREFIX_V2)) {
    const body = v2Body(value)
    if (!body) throw new DecryptError()
    let text: string
    try {
      const pt = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: body.raw.slice(STAMP_BYTES, STAMP_BYTES + NONCE_BYTES), additionalData: bindingV2Of(entity, entityId, field, body.stamp), tagLength: 128 },
        key, body.raw.slice(STAMP_BYTES + NONCE_BYTES),
      )
      text = dec.decode(pt)
    } catch {
      throw new DecryptError()
    }
    if (ts !== undefined && ts !== body.stamp) throw new StampMismatchError(body.stamp, ts)
    return text
  }
  if (!value.startsWith(PREFIX_V1)) throw new DecryptError(t('unknown ciphertext format; update the app'))
  let raw: Uint8Array
  try {
    raw = fromB64url(value.slice(PREFIX_V1.length))
  } catch {
    throw new DecryptError()
  }
  if (raw.length < NONCE_BYTES + 16) throw new DecryptError()
  try {
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: raw.slice(0, NONCE_BYTES), additionalData: bindingOf(entity, entityId, field), tagLength: 128 },
      key, raw.slice(NONCE_BYTES),
    )
    return dec.decode(pt)
  } catch {
    throw new DecryptError()
  }
}

/** UTF-8 length of a string, for the plaintext size check. */
export function byteLength(s: string): number {
  return utf8(s).length
}

// ---- attachment files (OpenSpec attachments, design D8) ----

/** The attachment envelope's magic and its chunk size (1 MiB, like backups). */
export const FILE_MAGIC = 'OTAT1'
export const FILE_CHUNK = 1 << 20
const FILE_HEADER = 17
const TAG_BYTES = 16

function fileNonce(prefix: Uint8Array, index: number, final: boolean): Bytes {
  if (index >= 1 << 24) throw new Error('file too large for the envelope')
  const n = new Uint8Array(NONCE_BYTES)
  n.set(prefix)
  n[8] = (index >> 16) & 0xff
  n[9] = (index >> 8) & 0xff
  n[10] = index & 0xff
  n[11] = final ? 1 : 0
  return n
}

function fileAad(id: string, header: Uint8Array): Bytes {
  const label = utf8(`attachment\u0000${id}\u0000`)
  const aad = new Uint8Array(label.length + header.length)
  aad.set(label)
  aad.set(header, label.length)
  return aad
}

/**
 * Encrypt a file for an attachment: a header and AES-GCM chunks read one at a
 * time from the Blob, so the whole plaintext is never in memory at once. The id
 * is bound into every chunk; the last chunk is marked final. `prefix` and
 * `chunkSize` are for known-answer tests only.
 */
export async function encryptFile(key: CryptoKey, id: string, file: Blob, opts: { prefix?: Uint8Array; chunkSize?: number } = {}): Promise<Blob> {
  const chunkSize = opts.chunkSize ?? FILE_CHUNK
  const prefix = opts.prefix ?? random(8)
  const header = new Uint8Array(FILE_HEADER)
  header.set(utf8(FILE_MAGIC))
  new DataView(header.buffer).setUint32(5, chunkSize)
  header.set(prefix, 9)
  const aad = fileAad(id, header)
  const parts: BlobPart[] = [header]
  for (let i = 0; ; i++) {
    const end = Math.min((i + 1) * chunkSize, file.size)
    const final = end === file.size
    const plain = new Uint8Array(await file.slice(i * chunkSize, end).arrayBuffer())
    parts.push(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: fileNonce(prefix, i, final), additionalData: aad, tagLength: 128 }, key, plain)))
    if (final) break
  }
  return new Blob(parts, { type: 'application/octet-stream' })
}

/**
 * Open an attachment envelope chunk by chunk into a Blob of `type`. Throws
 * DecryptError for a wrong key or id, a reordered, altered or missing chunk, or
 * a truncated file.
 */
export async function decryptFile(key: CryptoKey, id: string, envelope: Blob, type = 'application/octet-stream'): Promise<Blob> {
  if (envelope.size < FILE_HEADER + TAG_BYTES) throw new DecryptError()
  const header = new Uint8Array(await envelope.slice(0, FILE_HEADER).arrayBuffer())
  if (dec.decode(header.slice(0, 5)) !== FILE_MAGIC) throw new DecryptError(t('unknown file format; update the app'))
  const chunkSize = new DataView(header.buffer).getUint32(5)
  if (chunkSize === 0) throw new DecryptError()
  const prefix = header.slice(9, FILE_HEADER)
  const aad = fileAad(id, header)
  const sealed = chunkSize + TAG_BYTES
  const body = envelope.size - FILE_HEADER
  const count = Math.max(1, Math.ceil(body / sealed))
  const parts: BlobPart[] = []
  for (let i = 0; i < count; i++) {
    const start = FILE_HEADER + i * sealed
    const chunk = new Uint8Array(await envelope.slice(start, Math.min(start + sealed, envelope.size)).arrayBuffer())
    if (chunk.length < TAG_BYTES) throw new DecryptError()
    try {
      parts.push(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fileNonce(prefix, i, i === count - 1), additionalData: aad, tagLength: 128 }, key, chunk)))
    } catch {
      throw new DecryptError()
    }
  }
  return new Blob(parts, { type })
}
