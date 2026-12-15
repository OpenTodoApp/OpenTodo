// One-time suggestions (OpenSpec change start-guide-discovery, first-run "One-time suggestions").
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { applyOps, completeTask, createTask, mutate, resetDeviceId } from './ops'
import { habitTipFor, markTipOffered, offeredTips, repeatRule, repeatTipFor } from './tips'
import { USER_PREFS_ID } from './userPrefs'
import { storeWorkspaces } from './workspaces'

let n = 0
beforeEach(() => {
  useDatabase(`tips-${Date.now()}-${n++}`)
  resetDeviceId()
})

const DAY = 86_400_000

async function daily(title: string, runs: number): Promise<string> {
  const id = await createTask({ title, due: { date: '2026-12-01' }, recurrence: 'every day' })
  for (let i = 0; i < runs; i++) await completeTask(id, { today: `2026-12-0${i + 1}` })
  return id
}

describe('tips (D4)', () => {
  it('marking keeps the ids already there, unknown ones included, and writes one op', async () => {
    await applyOps([{ id: 'r1', entity: 'user_prefs', entityId: USER_PREFS_ID, field: 'tips', value: 'later-tip', ts: 10, device: 'newer' }])
    const before = await db.outbox.count()
    await markTipOffered('habit')
    await markTipOffered('habit')
    expect(offeredTips(await db.userPrefs.get(USER_PREFS_ID))).toEqual(['later-tip', 'habit'])
    expect(await db.outbox.count()).toBe(before + 1)
  })
})

describe('Track as a habit (D3)', () => {
  it('is offered on the third completion of a daily task, once', async () => {
    expect(await habitTipFor(await daily('Stretch', 2))).toBeNull()
    const run = await daily('Run', 3)
    expect((await habitTipFor(run))?.title).toBe('Run')
    await markTipOffered('habit')
    expect(await habitTipFor(run)).toBeNull()
  })

  it('is not offered for a habit, with Habits off, or where the workspace has Habits off', async () => {
    const run = await daily('Run', 3)
    await mutate('user_prefs', USER_PREFS_ID, { habits: 'off' })
    expect(await habitTipFor(run)).toBeNull()
    await mutate('user_prefs', USER_PREFS_ID, { habits: '' })
    await storeWorkspaces([{ id: 'w', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u', features: { habits: false }, members: [], groups: [] }])
    expect(await habitTipFor(run)).toBeNull()
    await storeWorkspaces([{ id: 'w', name: 'Personal', icon: '', color: '', default: true, role: 'owner', ownerId: 'u', features: {}, members: [], groups: [] }])
    expect(await habitTipFor(run)).not.toBeNull()
    await mutate('task', run, { habit: true })
    expect(await habitTipFor(run)).toBeNull()
  })
})

describe('Repeat (D3)', () => {
  const now = Date.UTC(2026, 11, 15, 12)
  async function done(title: string, at: number) {
    const id = await createTask({ title })
    await mutate('task', id, { completed_at: at })
  }

  it('a title completed twice in the last five weeks offers every week, or every day when close together', async () => {
    await done('Water the plants', now - 14 * DAY)
    await done('water the plants', now - 7 * DAY)
    const added = await db.tasks.get(await createTask({ title: ' Water the plants ' }))
    expect(await repeatTipFor(added!, now)).toBe('every week')
    expect(repeatRule([0, DAY, 2 * DAY])).toBe('every day')
  })

  it('not with one match, an old one, a date, or once offered', async () => {
    await done('Call mum', now - 40 * DAY)
    await done('Call mum', now - 3 * DAY)
    const added = (await db.tasks.get(await createTask({ title: 'Call mum' })))!
    expect(await repeatTipFor(added, now)).toBeNull()
    await done('Call mum', now - 1 * DAY)
    expect(await repeatTipFor(added, now)).toBe('every day')
    expect(await repeatTipFor({ ...added, due: { date: '2026-12-16' } }, now)).toBeNull()
    await markTipOffered('repeat')
    expect(await repeatTipFor(added, now)).toBeNull()
  })
})
