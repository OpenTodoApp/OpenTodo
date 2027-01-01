// Device re-emit paths under the v2 rule (OpenSpec change e2ee-rollback, task
// 4.5): every value a device sends again keeps the invariant "a v2 value's
// stamp is its op's timestamp". The re-seed after a server restore sends each
// field at its own clock: an envelope this device could not open goes back
// unchanged with the timestamp it came with, which is its stamp. Plaintext is
// sealed at upload with the op's timestamp (prepareOutgoing, e2eeRollback tests).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { encryptValueV2, generateAccountKey, stampOf } from './crypto'
import { resetDeviceId } from './ops'
import { setCurrentUserId } from './sharing'
import { reseedAfterRestore } from './sync'

let n = 0
beforeEach(async () => {
  useDatabase(`e2ee-reemit-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

describe('the re-seed after a restore', () => {
  it('sends an envelope it could not open at the timestamp it came with, its stamp', async () => {
    const stamp = 1_798_000_000_123
    const env = await encryptValueV2(await generateAccountKey(), stamp, 'task', 't1', 'title', 'Call the bank')
    await db.tasks.put({ id: 't1', title: '[Cannot decrypt]', priority: 4, labels: [], created_at: 1,
      _clock: { title: { ts: stamp, device: 'phone' }, priority: { ts: 7, device: 'phone' } }, _e2ee: { raw: { title: env } } } as never)
    await reseedAfterRestore('gen-2')
    const title = (await db.outbox.toArray()).find((o) => o.entity === 'task' && o.field === 'title')
    expect(title?.value).toBe(env)
    expect(title?.ts).toBe(stamp)
    expect(stampOf(title?.value)).toBe(title?.ts)
  })
})
