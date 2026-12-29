import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, resetDeviceId, updateTask } from './ops'
import { maybeSame } from './peopleMerge'
import { differentPeople, mergePeople } from './peopleMergeActions'
import { addTaskWith, createPerson, setPersonRole, tiePeople, updatePerson } from './personActions'
import { personOf, Persons } from './persons'
import { setCurrentUserId } from './sharing'
import { tiesOf } from './ties'
import type { Person } from './types'
import { undoBatch } from './undo'

let n = 0
beforeEach(async () => {
  useDatabase(`people-merge-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

const input = (name: string) => ({ name, nickname: '', ways: [], about: '', remember: '' })
const now = async (id: string): Promise<Person> => (await db.people.get(id))!
const add = async (name: string): Promise<Person> => now((await createPerson(input(name))).id)
const live = async () => new Persons(await db.people.toArray(), await db.personLinks.toArray())
const groups = async (id: string) => { const o = (await live()).open(await db.tasks.toArray()).get(id); return [o?.waiting.length ?? 0, o?.talk.length ?? 0, o?.about.length ?? 0] }
const ties = async (id: string) => tiesOf(id, await db.personTies.toArray(), new Map((await live()).people.map((p) => [p.id, p]))).map((x) => [x.person.name, x.kind])

describe('making two people one (people-merge D2)', () => {
  it('moves the tasks and ties, and one Undo takes everything back', async () => {
    const [marta, twin, mum, luca] = [await add('Marta Ferri'), await add('Marta F.'), await add('Mum'), await add('Luca')]
    await updatePerson(twin, { ...input('Marta F.'), about: 'Potter' })
    await setPersonRole(await createTask({ title: 'Picked' }), twin, 'waiting')
    await updateTask(await createTask({ title: 'Typed' }), { waiting_on: 'marta f.' })
    await addTaskWith(twin, 'talk', 'Glaze')
    const both = await createTask({ title: 'On both' })
    await setPersonRole(both, twin, 'about')
    await setPersonRole(both, marta, 'talk')
    await tiePeople(twin, mum, 'parent')
    await tiePeople(twin, luca, 'friend')
    await tiePeople(luca, marta, 'sibling')
    await tiePeople(marta, twin, 'friend')
    expect([await groups(marta.id), await groups(twin.id)]).toEqual([[0, 1, 0], [2, 1, 1]])

    const r = await mergePeople(await now(marta.id), await now(twin.id))
    const merged = await now(marta.id)
    expect([merged.name, merged.nickname, merged.about, merged.merged_ids]).toEqual(['Marta Ferri', 'Marta F.', 'Potter', [twin.id]])
    expect(personOf((await live()).people, twin.id)?.id).toBe(marta.id)
    expect(await groups(marta.id)).toEqual([2, 2, 0])
    expect(await ties(marta.id)).toEqual([['Luca', 'sibling'], ['Mum', 'parent']])

    await undoBatch(r!.entry!.id)
    expect((await now(twin.id)).deleted_at).toBeNull()
    expect([await groups(marta.id), await groups(twin.id)]).toEqual([[0, 1, 0], [2, 1, 1]])
    expect(await ties(twin.id)).toEqual([['Luca', 'friend'], ['Marta Ferri', 'friend'], ['Mum', 'parent']])
  })

  it('remembers who is somebody else', async () => {
    const [a, b] = [await add('Dario Neri'), await add('Dario Neri')]
    expect(maybeSame(await db.people.toArray())).toHaveLength(1)
    await differentPeople(a, b)
    expect(maybeSame(await db.people.toArray())).toHaveLength(0)
  })
})
