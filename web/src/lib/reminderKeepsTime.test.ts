// A reminder typed as a time of day stays at that time when its task's due
// changes on this device (OpenSpec change reminder-keeps-time, D1-D3).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { createTask, resetDeviceId, updateTask } from './ops'
import { updateReminder } from './reminders'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const wall = (ms: number | null) => (ms === null ? null : new Date(ms).toTimeString().slice(0, 5))
const only = async () => (await db.reminders.toArray())[0]

describe('remind me at 14:00 on a dated task', () => {
  it('keeps 14:00 when the due gets a time, changes it or moves; an offset follows the due', async () => {
    const id = await createTask({ title: 'Tax office', due: { date: '2027-01-02' }, reminders: [{ kind: 'moment', date: null, time: '14:00' }, { kind: 'offset', minutes: -60 }] })
    const all = await db.reminders.toArray()
    const typed = all.find((r) => r.at_time)!
    const offset = all.find((r) => !r.at_time)!
    expect(typed.at_time).toBe('14:00')
    expect(offset.at_time ?? null).toBeNull()
    expect(wall(typed.fire_at)).toBe('14:00')

    await updateTask(id, { due: { date: '2027-01-02', time: '10:00' } })
    expect(wall((await db.reminders.get(typed.id))!.fire_at)).toBe('14:00')
    expect(wall((await db.reminders.get(offset.id))!.fire_at)).toBe('09:00')

    await updateTask(id, { due: { date: '2027-01-05', time: '16:30' } })
    const moved = (await db.reminders.get(typed.id))!
    expect(wall(moved.fire_at)).toBe('14:00')
    expect(new Date(moved.fire_at!).getDate()).toBe(5)
  })

  it('a time set by hand afterwards follows the due again', async () => {
    const id = await createTask({ title: 'Tax office', due: { date: '2027-01-02' }, reminders: [{ kind: 'moment', date: null, time: '14:00' }] })
    await updateReminder((await only()).id, { kind: 'relative', offset_minutes: -30 })
    expect((await only()).at_time).toBeNull()
    await updateTask(id, { due: { date: '2027-01-02', time: '10:00' } })
    expect(wall((await only()).fire_at)).toBe('09:30')
  })
})
