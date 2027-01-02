import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, moveTaskAcrossScopes, resetDeviceId, updateTask } from './ops'
import { addTaskForPeople, addTaskWith, heardFrom, personToHearFrom, cleanWays, createPerson, deletePerson, setPersonRole, updatePerson, waitOnNewPerson } from './personActions'
import { Persons } from './persons'
import { setCurrentUserId } from './sharing'
import type { Person } from './types'
import { undoBatch } from './undo'
import { moveManyUndoable } from './undoActions'

let n = 0
beforeEach(async () => {
  useDatabase(`person-actions-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

const input = (name: string) => ({ name, nickname: '', ways: [], about: '', remember: '' })
const add = async (name: string): Promise<Person> => (await db.people.get((await createPerson(input(name))).id))!
const open = async (p: Person) => new Persons(await db.people.toArray(), await db.personLinks.toArray()).open(await db.tasks.toArray()).get(p.id)
const groups = async (p: Person) => { const o = await open(p); return [o?.waiting.length ?? 0, o?.talk.length ?? 0, o?.about.length ?? 0] }

describe('a person', () => {
  it('is added, changed and deleted, each taken back by one Undo', async () => {
    const { id, result } = await createPerson({ ...input(' Marco '), ways: [{ kind: 'phone', label: '', value: ' +49 30 5550 142 ' }, { kind: 'email', label: '', value: ' ' }] })
    const marco = (await db.people.get(id))!
    expect([marco.name, marco.ways]).toEqual(['Marco', [{ kind: 'phone', label: '', value: '+49 30 5550 142' }]])
    expect((await updatePerson(marco, { ...input('Marco'), ways: marco.ways as never })).entry).toBeNull()
    const changed = await updatePerson(marco, { ...input('Marco'), remember: 'Allergic to nuts' })
    await undoBatch(changed.entry!.id)
    expect((await db.people.get(id))?.remember).toBe('')
    const gone = await deletePerson(marco)
    expect((await db.people.get(id))?.deleted_at).toBeTruthy()
    await undoBatch(gone.entry!.id)
    expect((await db.people.get(id))?.deleted_at).toBeNull()
    await undoBatch(result.entry!.id)
    expect((await db.people.get(id))?.deleted_at).toBeTruthy()
  })

  it('keeps each way once, within the limits', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ kind: 'phone' as const, label: 'x'.repeat(60), value: String(i) }))
    expect(cleanWays([{ kind: 'email', label: '', value: 'A@x.org' }, { kind: 'email', label: 'Work', value: 'a@x.org' }])).toHaveLength(1)
    expect(cleanWays(many)).toHaveLength(30)
    expect(cleanWays(many)[0].label).toHaveLength(40)
  })
})

describe('a task and a person', () => {
  it('waits on a picked person in one step, and one Undo takes both back', async () => {
    const marco = await add('Marco')
    const id = await createTask({ title: 'Boiler quote' })
    const r = await setPersonRole(id, marco, 'waiting')
    expect((await db.tasks.get(id))?.waiting_on).toBe('Marco')
    expect(await groups(marco)).toEqual([1, 0, 0])
    await undoBatch(r.entry!.id)
    expect((await db.tasks.get(id))?.waiting_on).toBeFalsy()
    expect((await db.personLinks.toArray()).filter((l) => !l.deleted_at)).toHaveLength(0)
  })

  it('waits on a new name saved in People too, and one Undo takes both back (#3911)', async () => {
    const id = await createTask({ title: 'Boiler quote' })
    const r = await waitOnNewPerson(id, ' Giulia ')
    const giulia = (await db.people.toArray()).find((p) => p.name === 'Giulia')!
    expect(giulia.deleted_at ?? null).toBeNull()
    expect((await db.tasks.get(id))?.waiting_on).toBe('Giulia')
    expect(await groups(giulia)).toEqual([1, 0, 0])
    await undoBatch(r.entry!.id)
    expect((await db.tasks.get(id))?.waiting_on).toBeFalsy()
    expect((await db.people.get(giulia.id))?.deleted_at).toBeTruthy()
  })

  it('moves to the namesake picked instead, though the name stays the same', async () => {
    const [a, b] = [await add('Marco'), await add('Marco')]
    const id = await createTask({ title: 'Boiler quote' })
    await setPersonRole(id, a, 'waiting')
    await setPersonRole(id, b, 'waiting')
    expect([await groups(a), await groups(b)]).toEqual([[0, 0, 0], [1, 0, 0]])
  })

  it('moves between the groups and off the person, also when only the name joined them', async () => {
    const marco = await add('Marco')
    const id = await createTask({ title: 'Tiles' })
    await setPersonRole(id, marco, 'talk')
    expect(await groups(marco)).toEqual([0, 1, 0])
    await setPersonRole(id, marco, 'about')
    expect(await groups(marco)).toEqual([0, 0, 1])
    await setPersonRole(id, marco, null)
    expect(await groups(marco)).toEqual([0, 0, 0])
    await updateTask(id, { waiting_on: 'marco', waiting_since: '2026-10-01' })
    expect(await groups(marco)).toEqual([1, 0, 0])
    await setPersonRole(id, marco, null)
    expect((await db.tasks.get(id))?.waiting_on).toBe('')
    expect(await groups(marco)).toEqual([0, 0, 0])
  })

  it('links a repeating task as one step', async () => {
    const marco = await add('Marco')
    const id = await createTask({ title: 'Call', due: { date: '2026-10-15' }, recurrence: 'every week' })
    const r = await setPersonRole(id, marco, 'waiting')
    expect(await groups(marco)).toEqual([1, 0, 0])
    await undoBatch(r.entry!.id)
    expect(await groups(marco)).toEqual([0, 0, 0])
  })

  it('adds a task in a group to the Inbox, one Undo removes it', async () => {
    const marco = await add('Marco')
    await addTaskWith(marco, 'talk', 'Dates for the summer house')
    const r = await addTaskWith(marco, 'waiting', 'Get the drill back')
    expect(await groups(marco)).toEqual([1, 1, 0])
    expect((await open(marco))?.waiting[0]).toMatchObject({ waiting_on: 'Marco', project_id: null })
    await undoBatch(r.entry!.id)
    expect(await groups(marco)).toEqual([0, 1, 0])
  })
})

describe('a task for several people', () => {
  it('adds one dated task with an undated subtask linked to each, never to who is away, in one Undo', async () => {
    const [marco, lena, tom] = [await add('Marco'), await add('Lena'), await add('Tom')]
    await db.people.update(tom.id, { archived: true })
    const r = await addTaskForPeople([marco, lena, (await db.people.get(tom.id))!], 'Happy new year', '2027-01-01')
    const tasks = await db.tasks.toArray()
    const parent = tasks.find((x) => !x.parent_id)!
    expect([parent.title, parent.due?.date, parent.project_id]).toEqual(['Happy new year', '2027-01-01', null])
    const subs = tasks.filter((x) => x.parent_id === parent.id).sort((a, b) => a.position - b.position)
    expect(subs.map((x) => [x.title, x.due])).toEqual([['Marco', null], ['Lena', null]])
    expect(await groups(marco)).toEqual([0, 0, 1])
    expect((await open(lena))?.about[0].id).toBe(subs[1].id)
    expect(await groups((await db.people.get(tom.id))!)).toEqual([0, 0, 0])
    await undoBatch(r.entry!.id)
    expect((await db.tasks.toArray()).filter((x) => !x.deleted_at)).toEqual([])
    expect(await groups(marco)).toEqual([0, 0, 0])
  })
})

describe('a task done with someone', () => {
  it('offers to say the user was in touch with its one person, until they were today', async () => {
    const [marco, lena] = [await add('Marco'), await add('Lena')]
    await addTaskWith(marco, 'about', 'Happy new year')
    const one = (await db.tasks.toArray())[0].id
    expect((await personToHearFrom(one))?.id).toBe(marco.id)
    await heardFrom(marco)
    expect(await personToHearFrom(one)).toBeNull()
    const both = await createTask({ title: 'Dinner' })
    await setPersonRole(both, lena, 'about')
    await setPersonRole(both, (await db.people.get(marco.id))!, 'talk')
    expect(await personToHearFrom(both)).toBeNull()
  })
})

describe('what a device must not lose or change', () => {
  it('never erases ways it cannot read', async () => {
    const { id } = await createPerson({ ...input('Marco'), ways: [{ kind: 'phone', label: '', value: '1' }] })
    await db.people.update(id, { ways: 'Cannot read' as never, _e2ee: { raw: { ways: 'e2ee' } } })
    await updatePerson((await db.people.get(id))!, { ...input('Marco'), about: 'Plumber' })
    expect((await db.people.get(id))?.ways).toBe('Cannot read')
    expect((await db.people.get(id))?.about).toBe('Plumber')
  })

  it('keeps the people of a task that moves to a shared project, and one Undo puts them back', async () => {
    const marco = await add('Marco')
    await db.memberships.put({ projectId: 'team', role: 'owner', ownerId: 'u1', members: [] })
    const [quote, bill] = [await createTask({ title: 'Quote' }), await createTask({ title: 'Bill' })]
    await setPersonRole(quote, marco, 'talk')
    await setPersonRole(bill, marco, 'waiting')
    const r = await moveManyUndoable([quote], 'team', 'Team')
    expect((await open(marco))?.talk.map((x) => x.project_id)).toEqual(['team'])
    await undoBatch(r.entry!.id)
    expect((await open(marco))?.talk.map((x) => x.id)).toEqual([quote])
    expect((await db.personLinks.toArray()).filter((l) => !l.deleted_at)).toHaveLength(2)
    const copy = await moveTaskAcrossScopes(quote, { project_id: 'team' })
    expect((await open(marco))?.talk.map((x) => x.id)).toEqual([copy])
  })

  it('leaves a task that takes turns, or is only viewed, off Waiting on', async () => {
    const marco = await add('Marco')
    await db.memberships.put({ projectId: 'seen', role: 'viewer', ownerId: 'u2', members: [] })
    const [turns, seen] = [await createTask({ title: 'Bins' }), await createTask({ title: 'Seen' })]
    await db.tasks.update(turns, { rotation: ['u1', 'u2'] })
    await db.tasks.update(seen, { project_id: 'seen' })
    for (const id of [turns, seen]) {
      expect((await setPersonRole(id, marco, 'waiting')).entry).toBeNull()
      expect((await db.tasks.get(id))?.waiting_on).toBeFalsy()
      expect((await setPersonRole(id, marco, 'talk')).entry).toBeTruthy()
    }
  })
})
