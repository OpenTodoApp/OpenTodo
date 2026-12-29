import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { resetDeviceId } from './ops'
import { importPeopleFile, readPeopleFile, type PeopleFile } from './peopleFile'
import { setCurrentUserId } from './sharing'

const TODAY = '2026-12-29'
const at = (day: string) => `${day}T00:00:00.000000Z`
const of = (type: string, ...values: unknown[]) => ({ count: values.length, type, values })
const has = (properties: unknown, uuid = 'x') => ({ uuid, properties })
const read = (file: unknown): PeopleFile => readPeopleFile(JSON.stringify(file), 'u1', TODAY)!

const EUR = { id: 1, iso: 'EUR', name: 'Euro' }
const marta = has({
  first_name: 'Marta', last_name: 'Ferri', nickname: 'Marti', job: 'Potter', company: 'Studio Ferri', description: 'Loves the sea.', is_starred: true, is_active: true, is_dead: false,
  gender: 'g1', food_preferences: 'No nuts', tags: ['Close friends', 'choir'], last_talked_to: '2026-11-01', stay_in_touch_frequency: 30, stay_in_touch_trigger_date: at('2027-01-10'),
  birthdate: { date: at('1986-02-09') }, first_met_date: { date: at('2009-01-01'), is_age_based: true }, first_met_through: 'carlo',
}, 'marta')
const data = [
  of('contact_field', has({ type: 't1', data: 'marta@example.org' }), has({ type: 't2', data: 'tel:+351 912 000 142' }), has({ type: 't3', data: 'marta.42' }), has({ type: 't4', data: 'https://example.org/marta' })),
  of('address', has({ name: 'Home', street: 'Rua do Sol 1', city: 'Lisbon', postal_code: '1200', country: 'PT' })),
  of('note', has({ body: 'Allergic to hazelnuts' })),
  of('gift', has({ name: 'A record', status: 'idea', url: 'https://example.org/1' }), has({ name: 'A scarf', status: 'offered' }), has({ name: 'A bowl', status: 'received' })),
  of('debt', has({ in_debt: false, status: 'inprogress', amount: '20.00', currency: EUR }), has({ in_debt: true, status: 'inprogress', amount: '5' }), has({ in_debt: true, status: 'complete', amount: '9' })),
  of('task', has({ title: 'Send the photos', description: 'All of them', completed: false }), has({ title: 'Old', completed: true })),
  of('reminder', has({ title: 'Wish happy birthday', initial_date: at('2020-02-09'), frequency_type: 'year', frequency_number: 1 }), has({ title: 'Wedding', initial_date: at('2015-06-20'), frequency_type: 'year', frequency_number: 1 }),
    has({ title: 'Call her', initial_date: at('2026-11-05'), frequency_type: 'month', frequency_number: 2 }), has({ title: 'Long ago', initial_date: at('2020-01-01'), frequency_type: 'one_time', frequency_number: 1 }),
    has({ title: 'Kiln opening', initial_date: at('2027-03-01'), frequency_type: 'one_time', frequency_number: 1 }), has({ title: 'Off', initial_date: at('2027-03-01'), frequency_type: 'one_time', inactive: true })),
  of('pet', has({ name: 'Fido', category: 'dog' })),
  of('activity', 'a1', 'a2'),
]
const FOUR = {
  version: '1.0-preview.1', app_version: '4.1.2', account: {
    data: [
      of('user', has({ me_contact: 'me' })),
      of('contact', { ...marta, data }, has({ first_name: 'Carlo', is_dead: true, deceased_date: { date: at('2021-03-04') }, is_active: false }, 'carlo'), has({ first_name: 'Elio', is_partial: true }, 'elio'), has({ first_name: 'Ada' }, 'me')),
      of('relationship', has({ type: 'stepchild', contact_is: 'marta', of_contact: 'elio' }), has({ type: 'stepparent', contact_is: 'elio', of_contact: 'marta' }), has({ type: 'uncle', contact_is: 'marta', of_contact: 'carlo' }), has({ type: 'friend', contact_is: 'marta', of_contact: 'me' })),
      of('activity', has({ happened_at: '2026-12-02' }, 'a1'), has({ happened_at: '2027-12-02' }, 'a2')),
    ],
    instance: { genders: [has({ name: 'Woman' }, 'g1')], contact_field_types: [has({ name: 'Email', type: 'email' }, 't1'), has({ name: 'Phone', type: 'phone' }, 't2'), has({ name: 'Telegram' }, 't3'), has({ name: 'Website' }, 't4')] },
  },
}

const value = (field: string, v: unknown, more: object = {}) => ({ section: 's', field, row: null, parent_field: null, value: v, label: null, label_wording: null, year_is_unknown: false, month_is_unknown: false, file: null, related_contact: null, list_items: [], ...more })
const contact = (uuid: string, name: string, more: object = {}) => ({ uuid, is_me: false, is_favourite: false, is_archived: false, is_deceased: false, nickname: null, maiden_name: null, name_representations: [{ is_display: true, formatted_name: name }], avatar_file: null, values: [], ...more })
const NEXT = {
  version: '2.0-preview.1', app_version: '5.0.0', account: {
    structures: [{ template: 't', document: { template: { pages: [{ key: 'p', label: 'P', sections: [{ fields: [{ key: 'shoe', type: 'number', label: 'Shoe size' }, { key: 'wedding', type: 'recurring_date', label: 'Wedding' }] }] }] } } }],
    relationship_types: [{ uuid: 'own', key: null, name: 'Rent', role_a: 'Landlord', role_b: 'Tenant', is_symmetric: false }],
    vaults: [{
      name: 'Personal',
      contacts: [
        contact('marta', 'Marta Ferri', {
          nickname: 'Marti', maiden_name: 'Rossi', is_favourite: true, avatar_file: 'f', values: [
            value('birthday', '1986-02-09', { year_is_unknown: true }), value('email', 'marta@example.org', { row: 0, parent_field: 'emails', label: 'work' }), value('address', { street: 'Rua do Sol 1', city: 'Lisbon', country: 'PT' }, { row: 0, parent_field: 'addresses', label_wording: 'Studio' }),
            value('category', null, { list_items: ['close_friend'] }), value('job_role', 'Potter'), value('organisation', 'Studio Ferri'), value('note', 'Allergic to hazelnuts', { row: 0, parent_field: 'notes' }),
            value('gift_idea', 'A record', { row: 0, parent_field: 'gift_ideas' }), value('gift_idea_note', 'the jazz one', { row: 0, parent_field: 'gift_ideas' }), value('topics_to_discuss', 'The summer house\nElio'),
            value('met_on', '2009-05-01'), value('introduced_by', null, { related_contact: 'carlo' }), value('shoe', 39), value('wedding', '2015-06-20'), value('hobbies', null, { list_items: ['rock_climbing', 'jazz'] }),
            value('school', 'FBAUL', { row: 0, parent_field: 'education' }), value('field_of_study', 'Ceramics', { row: 0, parent_field: 'education' }),
          ],
        }),
        contact('carlo', 'Carlo', { is_deceased: true, deceased_on: { day: null, month: null, year: 2021 } }), contact('me', 'Ada', { is_me: true }),
      ],
      groups: [{ name: 'Choir', ended_on: null, members: [{ contact: 'marta', left_on: null }, { contact: 'carlo', left_on: '2020-01-01' }] }],
      relationships: [{ type: 'parent_child', contact: 'carlo', other_contact: 'marta', status: 'current' }, { type: 'spouse', contact: 'marta', other_contact: 'carlo', status: 'ended' }, { type: 'own', contact: 'marta', other_contact: 'carlo', status: 'current' }],
      life_events: [{ happened_on: '2026-12-02', user_was_there: true, participants: ['marta'] }, { happened_on: '2026-12-20', user_was_there: false, participants: ['marta'] }],
      reminders: [{ record: 'marta', name: 'Call her', source: 'manual', starts_on: '2026-12-21', cadence: 'weekly', frequency_interval: 1, is_active: true }, { record: 'marta', name: 'Birthday', source: 'field_value', starts_on: '2026-02-09', cadence: 'yearly', is_active: true }],
      files: [],
    }],
  },
}

let n = 0
beforeEach(async () => {
  useDatabase(`monica-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})

describe('reading an export of Monica (people-monica D1)', () => {
  it('puts what Monica 4 says where it belongs', () => {
    const file = read(FOUR)
    expect(file).toMatchObject({ from: 'monica', more: true })
    expect(file.people.map((p) => p.name)).toEqual(['Marta Ferri', 'Carlo', 'Elio'])
    const [marta, carlo, elio] = file.people
    expect(marta).toMatchObject({
      nickname: 'Marti', about: 'Potter, Studio Ferri\nLoves the sea.', pinned: true, archived: false, lives_in: 'Lisbon', heard_on: '2026-12-02', every: 30, quiet_until: '2027-01-10', circles: ['Close friends', 'choir'],
      remember: 'Allergic to hazelnuts\nGift given: A scarf\nGift from them: A bowl', gifts: 'A record https://example.org/1', cut: false,
      ways: [{ kind: 'email', label: '', value: 'marta@example.org' }, { kind: 'phone', label: '', value: '+351 912 000 142' }, { kind: 'link', label: 'Website', value: 'https://example.org/marta' }, { kind: 'address', label: 'Home', value: 'Rua do Sol 1, 1200 Lisbon, PT' }],
      dates: [{ kind: 'birthday', label: '', date: '1986-02-09' }, { kind: 'other', label: 'Wedding', date: '2015-06-20' }],
      details: [{ label: 'Telegram', value: 'marta.42' }, { label: 'Gender', value: 'Woman' }, { label: 'Food', value: 'No nuts' }, { label: 'Pet', value: 'Fido, dog' }, { label: 'How you met', value: '2009, Carlo' }],
      ties: [{ other: elio.id, kind: 'stepchild' }, { other: carlo.id, kind: 'auntuncle' }],
    })
    expect(marta.open).toEqual([
      { role: 'lent', title: '20.00 EUR, back from Marta Ferri', day: null, task: '' }, { role: 'borrowed', title: '5, back to Marta Ferri', day: null, task: '' },
      { role: 'about', title: 'Send the photos', day: null, task: '', note: 'All of them' },
      { role: 'about', title: 'Call her', day: '2027-01-05', task: '', rule: 'every 2 months' }, { role: 'about', title: 'Kiln opening', day: '2027-03-01', task: '' },
    ])
    expect(carlo).toMatchObject({ died_on: '2021-03-04', archived: true })
  })

  it('and what the newer one says in its own fields and the user’s', () => {
    const file = read(NEXT)
    const [marta, carlo] = file.people
    expect(file.people).toHaveLength(2)
    expect(marta).toMatchObject({
      name: 'Marta Ferri', nickname: 'Marti', about: 'Potter, Studio Ferri', pinned: true, lives_in: 'Lisbon', heard_on: '2026-12-02', circles: ['Close friend', 'Choir'], remember: 'Allergic to hazelnuts', gifts: 'A record the jazz one',
      ways: [{ kind: 'email', label: 'Work', value: 'marta@example.org' }, { kind: 'address', label: 'Studio', value: 'Rua do Sol 1, Lisbon, PT' }],
      dates: [{ kind: 'birthday', label: '', date: '--02-09' }, { kind: 'other', label: 'Wedding', date: '2015-06-20' }],
      details: [{ label: 'Name at birth', value: 'Rossi' }, { label: 'Shoe size', value: '39' }, { label: 'Hobbies', value: 'Rock climbing, Jazz' }, { label: 'Education', value: 'FBAUL, Ceramics' }, { label: 'How you met', value: '2009-05-01, Carlo' }],
      ties: [{ other: carlo.id, kind: 'ex' }, { other: carlo.id, kind: 'Landlord / Tenant' }],
      open: [{ role: 'talk', title: 'The summer house' }, { role: 'talk', title: 'Elio' }, { role: 'about', title: 'Call her', day: '2027-01-04', rule: 'every week' }],
    })
    expect(carlo).toMatchObject({ died_on: '2021', circles: [], ties: [{ other: marta.id, kind: 'child' }] })
  })

  it('takes nothing on trust', () => {
    for (const other of [{ version: '1.0' }, { version: '1.0', app_version: '4' }, { version: '1.0', app_version: '4', account: { data: {} } }, { account: { data: [] } }]) expect(read(other)).toBeNull()
    const odd = { version: '1.0', app_version: '4', account: { data: [of('contact', null, 7, has({ first_name: 7 }, 'a'), { uuid: 'b', properties: { first_name: 'Bo', tags: 'x', birthdate: 'soon', stay_in_touch_frequency: -1 }, data: [of('debt', 3, has(null)), of('reminder', has({ title: 'x', initial_date: '2026-02-31' }))] }), of('relationship', has({ type: 'constructor', contact_is: 'b', of_contact: 'b' }))] } }
    expect(read(odd).people).toMatchObject([{ name: 'Bo', circles: [], dates: [], every: 0 }])
    expect(read({ ...odd, account: { vaults: [3, { contacts: [contact('c', 'Cleo', { values: [1, value('address', 'x'), value('category', null, { list_items: 4 })] })], groups: [{ members: 3 }] }] } }).people).toMatchObject([{ name: 'Cleo' }])
  })
})

describe('bringing it in (people-monica D3)', () => {
  it('makes the loans, the tasks that repeat and the ties, once', async () => {
    const file = read(FOUR)
    await importPeopleFile(file, file.people)
    const tasks = await db.tasks.toArray(), links = await db.personLinks.toArray()
    const role = (title: string) => links.find((l) => l.task_id === tasks.find((x) => x.title === title)?.id)?.role
    expect([role('20.00 EUR, back from Marta Ferri'), role('5, back to Marta Ferri')]).toEqual(['lent', 'borrowed'])
    expect(tasks.find((x) => x.title === 'Call her')).toMatchObject({ recurrence: 'every 2 months', due: { date: '2027-01-05' } })
    expect(tasks.find((x) => x.title === 'Send the photos')).toMatchObject({ description: 'All of them' })
    expect(await db.personTies.count()).toBe(2)
    await importPeopleFile(file, file.people)
    expect([await db.people.count(), await db.tasks.count()]).toEqual([3, tasks.length])
  })
})
