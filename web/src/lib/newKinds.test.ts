import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// OpenSpec change new-kinds-after-update: what a device skipped because its build did
// not know the kind arrives after the update that knows it.
const syncCalls = vi.fn()
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  api: {
    sync: (...args: unknown[]) => syncCalls(...args),
    calendarEvents: async () => ({ events: [], subscriptions: [] }),
    listNotifications: async () => ({ notifications: [], unread: 0 }),
  },
}))

import { db, getMeta, setMeta, useDatabase } from './db'
import { resetDeviceId } from './ops'
import { syncNow, UNKNOWN_KINDS_META } from './sync'

let n = 0
beforeEach(() => {
  useDatabase(`new-kinds-${Date.now()}-${n++}`)
  resetDeviceId()
  syncCalls.mockReset()
  vi.stubGlobal('navigator', { onLine: true })
})
afterEach(() => { vi.unstubAllGlobals() })

const op = (entity: string, id = 'x') => ({ id: `${entity}-${id}`, entity, entityId: id, field: 'name', value: 'Giulia', ts: 5, device: 'other' })
const page = (ops: unknown[], cursor: number, more = {}) => async () => ({ applied: 0, ops, cursor, hasMore: false, serverTime: Date.now(), rejected: [], ...more })
const cursors = () => syncCalls.mock.calls.map((c) => c[1])

it('pulls once from zero on a device from before the record was kept, then goes on', async () => {
  await setMeta('cursor', 900)
  syncCalls.mockImplementationOnce(page([op('person')], 900)).mockImplementationOnce(page([], 901))
  await syncNow()
  expect((await db.people.get('x'))?.name).toBe('Giulia')
  await syncNow()
  expect(cursors()).toEqual([0, 900])
})

it('remembers where it first skipped a kind and pulls from there once it knows it', async () => {
  await setMeta(UNKNOWN_KINDS_META, {})
  await setMeta('cursor', 40)
  syncCalls.mockImplementationOnce(page([op('starship')], 50)).mockImplementationOnce(page([op('starship', 'y'), op('person')], 60)).mockImplementationOnce(page([], 60))
  await syncNow()
  await syncNow()
  expect(await getMeta(UNKNOWN_KINDS_META, null)).toEqual({ starship: 40 })
  // The update: a kind skipped at 40 is one this build knows.
  await setMeta(UNKNOWN_KINDS_META, { starship: 40, person: 45 })
  await syncNow()
  expect(cursors()).toEqual([40, 50, 45])
  expect(await getMeta(UNKNOWN_KINDS_META, null)).toEqual({ starship: 40 })
})

it('goes back to zero for a kind skipped in a joined project’s history', async () => {
  await setMeta(UNKNOWN_KINDS_META, {})
  await setMeta('cursor', 40)
  syncCalls.mockImplementationOnce(page([op('starship')], 50, { backfillSeq: 7 })).mockImplementation(page([], 50))
  await syncNow()
  expect(await getMeta(UNKNOWN_KINDS_META, null)).toEqual({ starship: 0 })
})
