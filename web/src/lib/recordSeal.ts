// The key record's seal (OpenSpec change e2ee-rollback, design D9): an AES-GCM
// tag over an empty plaintext under the account key, the additional data a
// label, then the record's numbers and raw wraps and a counter the devices
// raise with every upload under that key. AES-GCM itself is the MAC because the
// device keeps the account key non-extractable. Loaded only when a key record
// is checked or uploaded, outside the first load.
import { b64url, fromB64url } from './base64'
import { utf8, type KeyRecord } from './crypto'

const LABEL = 'opentodo/e2ee/record/v1\0'
const NONCE = 12
const SEAL = 36

function u64(n: number): Uint8Array {
  const b = new Uint8Array(8)
  new DataView(b.buffer).setBigUint64(0, BigInt(n))
  return b
}

/** The seal's additional data, or null for a malformed record or counter. */
function aadOf(record: KeyRecord, counter: number): Uint8Array<ArrayBuffer> | null {
  let parts: Uint8Array[]
  try {
    parts = [fromB64url(record.salt), fromB64url(record.wrappedByPassphrase), fromB64url(record.wrappedByRecovery)]
  } catch {
    return null
  }
  const nums = [counter, record.version, record.kdf, record.iterations]
  if (parts[0].length !== 16 || parts[1].length !== 40 || parts[2].length !== 40 || record.version < 1 || counter < 1 ||
    !nums.every((n) => Number.isSafeInteger(n) && n >= 0)) return null
  const all = [utf8(LABEL), ...nums.map(u64), ...parts]
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0))
  let at = 0
  for (const b of all) { out.set(b, at); at += b.length }
  return out
}

/** The seal of record under key with this counter (a fixed nonce only for the shared vectors). */
export async function sealKeyRecord(key: CryptoKey, record: KeyRecord, counter: number, nonce?: Uint8Array): Promise<string> {
  const aad = aadOf(record, counter)
  if (!aad) throw new Error('malformed key record')
  const iv = nonce ? new Uint8Array(nonce) : crypto.getRandomValues(new Uint8Array(NONCE))
  const tag = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, new Uint8Array(0)))
  const out = new Uint8Array(SEAL)
  out.set(u64(counter), 0)
  out.set(iv, 8)
  out.set(tag, 8 + NONCE)
  return b64url(out)
}

/** The counter of a record's valid seal, or null: no seal, another key, or changed numbers or wraps. */
export async function openKeyRecordSeal(key: CryptoKey, record: KeyRecord): Promise<number | null> {
  let body: Uint8Array<ArrayBuffer>
  try {
    body = fromB64url(record.seal ?? '')
  } catch {
    return null
  }
  if (body.length !== SEAL) return null
  const counter = Number(new DataView(body.buffer).getBigUint64(0))
  const aad = aadOf(record, counter)
  if (!aad) return null
  try {
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(8, 8 + NONCE), additionalData: aad }, key, body.slice(8 + NONCE))
    return counter
  } catch {
    return null
  }
}
