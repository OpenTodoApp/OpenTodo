// The key record upload sends the wrapped key material, the enablement's
// createdAt and the seal (e2ee-rollback D6, D9), and nothing else.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { api } from './api'

let sent: unknown
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    sent = JSON.parse(init.body as string)
    return new Response(JSON.stringify({ keys: sent }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => vi.unstubAllGlobals())

const record = { version: 2, kdf: 1, salt: 's', iterations: 600000, wrappedByPassphrase: 'p', wrappedByRecovery: 'r' }

it('sends the seal and createdAt with the record', async () => {
  await api.putEncryptionKeys({ ...record, createdAt: 1760000000000, updatedAt: 5, seal: 'x'.repeat(48) })
  expect(sent).toEqual({ ...record, createdAt: 1760000000000, seal: 'x'.repeat(48) })
})

it('leaves out what the record does not have', async () => {
  await api.putEncryptionKeys(record)
  expect(sent).toEqual(record)
})
