// A relayed write the server refused as stale_ciphertext comes back with the
// field's current timestamp in `after`: this device stamps past it
// (OpenSpec change e2ee-rollback, task 4.6).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from './db'
import { generateAccountKey } from './crypto'

const key = vi.hoisted(() => ({ current: null as CryptoKey | null }))
const stamps = vi.hoisted(() => [] as number[])
vi.mock('./e2ee', async (orig) => ({ ...(await orig<typeof import('./e2ee')>()), currentKey: async () => key.current }))
vi.mock('./e2eeEnvelope', async (orig) => {
  const real = await orig<typeof import('./e2eeEnvelope')>()
  return { ...real, sealText: (...a: Parameters<typeof real.sealText>) => { stamps.push(a[5]); return real.sealText(...a) } }
})

const { answer } = await import('./relay')

beforeEach(async () => {
  await db.delete()
  await db.open()
  key.current = await generateAccountKey()
  stamps.length = 0
})

describe('encrypt answers', () => {
  const req = (after?: number) => ({ op: 'encrypt' as const, items: [{ entity: 'task', id: 't1', field: 'title', value: 'Call the plumber', ...(after ? { after } : {}) }],
    call: { tool: 'update_tasks', write: true }, deadline: Date.now() + 10_000 })

  it('stamps with this device clock, or past `after` when the server asks again', async () => {
    const ahead = Date.now() + 120_000
    expect('results' in (await answer(req()))).toBe(true)
    expect('results' in (await answer(req(ahead)))).toBe(true)
    expect(stamps[0]).toBeLessThan(ahead)
    expect(stamps[1]).toBe(ahead + 1)
  })

  it('refuses an `after` far ahead of this device', async () => {
    const out = await answer(req(Date.now() + 3_600_000))
    expect(out).toEqual({ results: [{ error: 'encrypt_failed' }] })
    expect(stamps).toHaveLength(0)
  })
})
