import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { createTask, resetDeviceId } from './ops'
import { deletePerson, updatePerson } from './personActions'
import { importPeopleFile, readPeopleFile, type FilePerson, type PeopleFile } from './peopleFile'
import { setCurrentUserId } from './sharing'
import { undoBatch } from './undo'

const TODAY = '2026-12-28'
const BIRTHDAY = { kind: 'birthday', month: 2, day: 9 }
const CIRCLES = [{ id: 1, name: 'Family', hue: 'red', rhythm: 7 }, { id: 2, name: 'Friends', hue: 'teal', rhythm: 60 }, { id: 3, name: 'Choir', hue: 'nope', rhythm: 0 }]
const FIELDS = [{ id: 1, name: 'Eats', kind: 'choice' }, { id: 2, name: 'Drives', kind: 'yesno' }]
const MARTA = {
  id: 1, name: 'Marta Ferri', nickname: 'Marti', pronouns: 'she/her', role: 'Potter', work: 'Studio Ferri', about: 'Loves the sea.', place: 'Lisbon', timezone: 'Europe/Lisbon',
  howMet: 'Shared a flat', metOn: '2009', interests: ['jazz', 'sailing'], starred: true, rhythm: null, restUntil: '2027-01-10', circles: [1, 2], last: '2026-12-02',
  ways: [{ kind: 'phone', label: 'mobile', value: '+39 02 5550 0142' }, { kind: 'handle', label: 'signal', value: 'marta.42' }],
  fields: { 1: 'Vegetarian', 2: 'no' },
  dates: [{ ...BIRTHDAY, year: 1986 }, { kind: 'anniversary', month: 9, day: 12 }, { kind: 'other', label: 'Moved', month: 2, day: 31 }],
  notes: [
    { kind: 'remember', text: 'Allergic to hazelnuts', topic: 'Food' },
    { kind: 'gift', text: 'A record', url: 'https://example.org/1', topic: 'birthday', who: 'me', done: null },
    { kind: 'gift', text: 'A scarf', who: 'me', done: '2025-12-24T10:00:00Z' },
    { kind: 'gift', text: 'A bowl', who: 'them', done: '2025-12-24T10:00:00Z' },
    { kind: 'next', text: 'The jazz festival?', who: 'me', done: null },
    { kind: 'next', text: 'Old news', who: 'me', done: '2026-01-01T10:00:00Z' },
    { kind: 'promise', text: 'Send the book', who: 'me', day: '2026-12-30', done: null },
    { kind: 'promise', text: 'A mug', who: 'them', done: null },
  ],
  ties: [{ person: 2, kind: 'partner' }, { person: 3, kind: 'grandparent' }, { person: 99, kind: 'friend' }],
}
const CARLO = { id: 2, name: 'Carlo', circles: [3], rhythm: 14, notes: [{ kind: 'remember', text: 'A secret', private: true }], ties: [{ person: 1, kind: 'partner' }] }
const ROSA = { id: 3, name: 'Rosa', circles: [1], rhythm: 7, diedOn: '2021', dates: [BIRTHDAY], ties: [{ person: 1, kind: 'grandchild' }] }
const file = (...people: unknown[]) => JSON.stringify({ app: 'OpenTodo People', version: '0.1.0', circles: CIRCLES, fields: FIELDS, cards: { 1: 'uid-marta', 2: 'uid-carlo' }, people, moments: [{ id: 1, text: 'Lunch' }] })
const read = (...people: unknown[]): PeopleFile => readPeopleFile(file(...people), 'u1', TODAY)!
const bring = (f: PeopleFile, chosen: readonly FilePerson[] = f.people) => importPeopleFile(f, chosen)
const named = async (name: string) => (await db.people.toArray()).find((p) => p.name === name && !p.deleted_at)!

let n = 0
beforeEach(async () => {
  useDatabase(`people-file-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

describe('reading the file (people-import D1)', () => {
  it('takes nothing but an export of OpenTodo People', () => {
    for (const other of ['', '[]', 'null', '{"people":[]}', '{"app":"OpenTodo People"}', 'BEGIN:VCARD']) expect(readPeopleFile(other, 'u1')).toBeNull()
  })

  it('puts everything where it belongs', () => {
    const [marta] = read(MARTA, CARLO, ROSA).people
    expect(marta).toMatchObject({
      name: 'Marta Ferri', nickname: 'Marti', about: 'Potter, Studio Ferri\nLoves the sea.', lives_in: 'Lisbon', timezone: 'Europe/Lisbon',
      pinned: true, private: false, quiet_until: '2027-01-10', heard_on: '2026-12-02', circles: ['Family', 'Friends'], every: 0,
      ways: [{ kind: 'phone', label: 'mobile', value: '+39 02 5550 0142' }],
      remember: 'Food: Allergic to hazelnuts\nGift given: A scarf\nGift from them: A bowl', gifts: 'A record https://example.org/1 (birthday)',
      dates: [{ kind: 'birthday', label: '', date: '1986-02-09' }, { kind: 'other', label: 'Anniversary', date: '--09-12' }],
      details: [
        { label: 'Pronouns', value: 'she/her' }, { label: 'Interests', value: 'jazz, sailing' }, { label: 'How you met', value: 'Shared a flat, 2009' },
        { label: 'Eats', value: 'Vegetarian' }, { label: 'Drives', value: 'No' }, { label: 'signal', value: 'marta.42' },
      ],
      open: [
        { role: 'talk', title: 'The jazz festival?', day: null, task: '' }, { role: 'about', title: 'Send the book', day: '2026-12-30', task: '' },
        { role: 'waiting', title: 'A mug', day: null, task: '' },
      ],
    })
    expect(marta.ties.map((x) => x.kind)).toEqual(['partner', 'grandparent'])
  })

  it('says when there is a diary or a photo', () => {
    expect(read(CARLO).more).toBe(true)
    const bare = { app: 'OpenTodo People', people: [CARLO] }
    expect(readPeopleFile(JSON.stringify(bare), 'u1')!.more).toBe(false)
    expect(readPeopleFile(JSON.stringify({ ...bare, people: [{ ...CARLO, photo: 'ab12' }] }), 'u1')!.more).toBe(true)
  })

  it('hides whoever has a private note, and keeps a rhythm no circle covers', () => {
    expect(read(CARLO).people[0]).toMatchObject({ private: true, every: 14, circles: ['Choir'] })
    expect(read({ ...CARLO, circles: [1] }).people[0].every).toBe(0)
    expect(read({ ...CARLO, notes: [{ kind: 'next', text: 'The surgery', private: true, done: null }] }).people[0]).toMatchObject({ private: true, remember: 'The surgery', open: [] })
  })

  it('never brings round the days of someone who died, or asks to hear from them', () => {
    expect(read(ROSA).people[0]).toMatchObject({ dates: [], circles: [], every: 0, details: [{ label: 'Died', value: '2021' }, { label: 'Birthday', value: '02-09' }] })
    expect(read({ ...MARTA, archived: true }).people[0]).toMatchObject({ circles: [], every: 0 })
  })

  it('leaves out what has the wrong shape, and cuts what is too long', () => {
    const [p] = read({ id: 1, name: ` ${'x'.repeat(200)} `, about: 7, ways: 'no', notes: [null, { kind: 'next' }], dates: [{ kind: 'birthday', month: '__proto__' }], circles: { 1: 1 }, ties: [{}], interests: [1], timezone: 'Mars/Base', last: '2027-01-01', rhythm: 1.5, restUntil: '--02-09', fields: { 1: 'y'.repeat(600) } }, { id: 2 }, 'x').people
    expect(p).toMatchObject({ about: '', ways: [], dates: [], circles: [], ties: [], open: [], timezone: '', heard_on: null, every: 0, quiet_until: null, details: [], remember: `Eats: ${'y'.repeat(600)}` })
    expect(p.name).toHaveLength(80)
  })
})

describe('bringing them in (people-import D2)', () => {
  it('adds people, circles, ties and tasks in one step, and one Undo takes them back', async () => {
    const { entry } = await bring(read(MARTA, CARLO, ROSA))
    const [marta, carlo, rosa] = await Promise.all(['Marta Ferri', 'Carlo', 'Rosa'].map(named))
    const circles = new Map((await db.circles.toArray()).map((c) => [c.id, c]))
    expect(marta.circle_ids!.map((id) => [circles.get(id)!.name, circles.get(id)!.every, circles.get(id)!.color])).toEqual([['Family', 7, '#ef4444'], ['Friends', 60, '#14b8a6']])
    expect(carlo.circle_ids!.map((id) => [circles.get(id)!.name, circles.get(id)!.every])).toEqual([['Choir', 0]])
    expect([marta.every, carlo.every]).toEqual([null, 14])
    expect((await db.personTies.toArray()).map((x) => [x.person_id, x.other_id, x.kind])).toEqual(expect.arrayContaining([[marta.id, carlo.id, 'partner'], [marta.id, rosa.id, 'grandparent']]))
    expect(await db.personTies.count()).toBe(2)
    const tasks = new Map((await db.tasks.toArray()).map((x) => [x.id, x]))
    expect((await db.personLinks.toArray()).map((l) => [l.role, tasks.get(l.task_id!)!.title, tasks.get(l.task_id!)!.waiting_on || '', tasks.get(l.task_id!)!.due?.date ?? null]).sort()).toEqual([
      ['about', 'Send the book', '', '2026-12-30'], ['talk', 'The jazz festival?', '', null], ['waiting', 'A mug', 'Marta Ferri', null],
    ])
    await undoBatch(entry!.id)
    for (const table of [db.people, db.circles, db.personTies, db.personLinks, db.tasks]) expect((await table.toArray()).filter((r) => !r.deleted_at)).toEqual([])
  })

  it('knows the same people again, and brings back one deleted here as the file has them', async () => {
    const first = read(MARTA, CARLO)
    await bring(first)
    expect(read(MARTA, CARLO).people.map((p) => p.id)).toEqual(first.people.map((p) => p.id))
    expect(readPeopleFile(file(MARTA), 'u2', TODAY)!.people[0].id).not.toBe(first.people[0].id)
    await deletePerson(await named('Marta Ferri'))
    await bring(read({ id: 1, name: 'Marta' }))
    expect(await named('Marta')).toMatchObject({ about: '', ways: [], pinned: false, deleted_at: null })
    expect((await db.circles.toArray()).filter((c) => c.name === 'Family')).toHaveLength(1)
  })

  it('never writes over someone who is here', async () => {
    const f = read({ id: 1, name: 'Marta', about: 'Old' })
    await bring(f)
    await updatePerson(await named('Marta'), { name: 'Marta', nickname: '', ways: [], about: 'New', remember: '' })
    expect((await bring(f)).entry).toBeNull()
    expect((await named('Marta')).about).toBe('New')
  })

  it('ties only people who are here', async () => {
    const all = read(MARTA, CARLO, ROSA)
    await bring(all, [all.people[0]])
    expect(await db.personTies.count()).toBe(0)
    await bring(all, [all.people[1]])
    expect(await db.personTies.count()).toBe(1)
  })

  it('gives a task that is here already its person and changes nothing else', async () => {
    const id = await createTask({ title: 'Send the book' })
    const { entry } = await bring(read({ id: 1, name: 'Marta', notes: [{ kind: 'promise', text: 'Send', who: 'me', task: id, done: null }] }))
    expect(await db.tasks.count()).toBe(1)
    expect((await db.tasks.get(id))!.title).toBe('Send the book')
    expect((await db.personLinks.toArray()).map((l) => [l.task_id, l.role])).toEqual([[id, 'about']])
    await undoBatch(entry!.id)
    expect((await db.tasks.get(id))!.deleted_at).toBeFalsy()
  })
})
