// base64url without padding (RFC 4648 §5), as Go's base64.RawURLEncoding writes it:
// the one encoding of binary values in encryption code (crypto.ts envelopes and key
// records, the relay's boxes, task page fragments, the biometric key) and the
// revoked-device proof.

type Bytes = Uint8Array<ArrayBuffer>

/** True when `s` uses only the URL alphabet: no `+`, `/`, `=` or whitespace. */
export function isB64url(s: string): boolean {
  return /^[A-Za-z0-9_-]*$/.test(s)
}

export function b64url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Decodes unpadded base64url; throws on any other character and on a length of 4n + 1. */
export function fromB64url(s: string): Bytes {
  if (!isB64url(s)) throw new Error('not base64url')
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
