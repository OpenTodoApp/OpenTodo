import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setDayReminder } from './dayReminders'
import { db, useDatabase } from './db'
import { mergePeople } from './peopleMergeActions'
import { archivePerson, createPerson, updatePerson } from './personActions'
import { resetDeviceId } from './ops'
import { completeTask } from './ops'
import { setCurrentUserId } from './sharing'
import type { Person, PersonDate } from './types'
import { undoBatch } from './undo'

let n = 0
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00') })
  useDatabase(`day-reminders-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
  return () => vi.useRealTimers()
})

const birthday = (date: string): PersonDate => ({ kind: 'birthday', label: '', date })
const input = (name: string, dates: PersonDate[]) => ({ name, nickname: '', ways: [], about: '', remember: '', dates })
const now = async (id: string): Promise<Person> => (await db.people.get(id))!
const add = async (name: string, dates: PersonDate[]) => now((await createPerson(input(name, dates))).id)
const tasks = async () => (await db.tasks.toArray()).filter((x) => !x.deleted_at && !x.completed_at)
const reminder = async () => (await db.reminders.toArray()).find((r) => !r.deleted_at)!

describe('a reminder of a birthday (people-day-reminders)', () => {
  it('is a yearly task that comes some days before, and one step of Undo', async () => {
    const marta = await add('Marta Ferri', [birthday('1986-01-20')])
    const r = await setDayReminder(marta, birthday('1986-01-20'), 7)
    const [task] = await tasks()
    expect([task.title, task.due, task.recurrence, task.description]).toEqual(['Marta Ferri’s birthday', { date: '2027-01-20' }, 'every year', `[Marta Ferri](?person=${marta.id})`])
    expect((await reminder()).fire_at).toBe(new Date('2027-01-13T09:00:00').getTime())
    await setDayReminder(marta, birthday('1986-01-20'), 1)
    expect(await tasks()).toHaveLength(1)
    expect((await reminder()).fire_at).toBe(new Date('2027-01-19T09:00:00').getTime())
    await setDayReminder(marta, birthday('1986-01-20'), null)
    expect(await tasks()).toHaveLength(0)
    await undoBatch(r.entry!.id)
  })

  it('waits for next year when its moment has passed', async () => {
    const marta = await add('Marta', [birthday('--01-02')])
    await setDayReminder(marta, birthday('--01-02'), 7)
    const r = await reminder()
    expect(r.dismissed_at! >= r.fire_at!).toBe(true)
    await completeTask((await tasks())[0].id)
    const [next] = await tasks()
    expect(next.due?.date).toBe('2028-01-02')
    expect([(await reminder()).fire_at, (await reminder()).dismissed_at]).toEqual([new Date('2027-12-26T09:00:00').getTime(), null])
  })

  it('follows the day and the name, and goes with the day or an archived person', async () => {
    const wedding: PersonDate = { kind: 'other', label: 'Wedding', date: '2015-06-20' }
    const marta = await add('Marta', [birthday('1986-01-20'), wedding])
    await setDayReminder(marta, birthday('1986-01-20'), 7)
    await setDayReminder(marta, wedding, 0)
    await updatePerson(await now(marta.id), input('Marta Ferri', [birthday('1986-02-03'), wedding]))
    expect((await tasks()).map((x) => [x.title, x.due?.date]).sort()).toEqual([['Marta Ferri: Wedding', '2027-06-20'], ['Marta Ferri’s birthday', '2027-02-03']])
    expect((await db.reminders.toArray()).map((r) => r.fire_at).sort()).toEqual([new Date('2027-01-27T09:00:00').getTime(), new Date('2027-06-20T09:00:00').getTime()])
    await updatePerson(await now(marta.id), input('Marta Ferri', [birthday('1986-02-03')]))
    expect(await tasks()).toHaveLength(1)
    const r = await archivePerson(await now(marta.id), true)
    expect(await tasks()).toHaveLength(0)
    await undoBatch(r.entry!.id)
    expect(await tasks()).toHaveLength(1)
  })

  it('goes along when two people become one', async () => {
    const [a, b] = [await add('Marta', []), await add('Marta', [birthday('1986-01-20')])]
    await setDayReminder(b, birthday('1986-01-20'), 7)
    await mergePeople(a, b)
    await updatePerson(await now(a.id), input('Marta', [birthday('1986-01-21')]))
    expect((await tasks()).map((x) => x.due?.date)).toEqual(['2027-01-21'])
  })
})
