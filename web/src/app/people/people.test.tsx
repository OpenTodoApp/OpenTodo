// @vitest-environment happy-dom
// OpenSpec change people: All people, a person's page, and the switch.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../lib/api'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { createMoment } from '../../lib/momentActions'
import { addTaskWith, createPerson } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { setCurrentUserId } from '../../lib/sharing'
import type { CalendarConnection, CalendarEvent } from '../../lib/types'
import { click, render, type, waitFor } from '../../ui/test-utils'
import EventPeople from '../calendar/EventPeople'
import { ImportPeople } from './ImportPeople'
import PeopleScreen from './PeopleScreen'

let n = 0
beforeEach(async () => {
  useDatabase(`people-screen-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})
const add = async (name: string) => (await db.people.get((await createPerson({ name, nickname: '', ways: [], about: '', remember: '' })).id))!

describe('People', () => {
  it('says so while the feature is off', async () => {
    const r = await render(<PeopleScreen />)
    await waitFor(() => !!r.container.querySelector('[data-people-off]'), 'off')
    await r.unmount()
  })

  it('lists everybody by name, with what you wait for', async () => {
    await setPeopleOn(true)
    await add('Yusuf Kaya')
    await addTaskWith(await add('Marco Bianchi'), 'waiting', 'Boiler quote')
    const r = await render(<PeopleScreen />)
    const rows = () => [...r.container.querySelectorAll('[data-person-row]')].map((x) => x.textContent)
    await waitFor(() => rows().length === 2, 'two people')
    expect(rows()[0]).toContain('Marco Bianchi')
    expect(rows()[0]).toContain('1 open task')
    await r.unmount()
  })

  it('shows the three groups, adds to one, and says how long instead of the name again', async () => {
    await setPeopleOn(true)
    const marco = await add('Marco Bianchi')
    await addTaskWith(marco, 'waiting', 'Boiler quote')
    const r = await render(<PeopleScreen id={marco.id} />)
    const group = (key: string) => r.container.querySelector<HTMLElement>(`[data-group="${key}"]`)
    await waitFor(() => !!group('waiting')?.textContent?.includes('Boiler quote'), 'the waiting task')
    expect(group('waiting')!.querySelector('[data-waiting-words]')?.textContent).toBe('today')
    await click(group('talk')!.querySelector('button[aria-label="Add to To talk about"]')!)
    const line = group('talk')!.querySelector<HTMLInputElement>('[data-person-add-line]')!
    await type(line, 'Dates for the summer house')
    line.closest('form')?.requestSubmit()
    line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await waitFor(() => !!group('talk')?.querySelector('[data-task-id]'), 'the task to talk about')
    expect(await db.personLinks.toArray()).toHaveLength(2)
    await r.unmount()
  })

  // people-in-meetings D4
  const meeting = (id: string, patch: Partial<CalendarEvent>): CalendarEvent => {
    const day = addDaysISO(logicalToday(), 1)
    return { id, subscriptionId: 's', uid: id, summary: id, location: '', allDay: false, free: false, start: { date: day, time: '10:00' }, end: { date: day, time: '11:00' }, ...patch }
  }

  it('shows the next meetings, not what is over, and in one of them what is open', async () => {
    await setPeopleOn(true)
    const marco = await add('Marco Bianchi')
    await addTaskWith(marco, 'talk', 'Which tiles')
    for (let i = 0; i < 6; i++) await addTaskWith(marco, 'about', `Errand ${i}`)
    const past = addDaysISO(logicalToday(), -2)
    await db.calendarSubscriptions.put({ id: 's', name: 'Work', color: '', enabled: true, lastSuccessAt: 1 })
    await db.calendarEvents.bulkPut([
      meeting('Site visit', { guests: [{ name: 'marco bianchi', email: '' }] }),
      meeting('Budget', { guests: [{ name: 'Somebody', email: 's@example.org' }] }),
      meeting('Lunch with Marco Bianchi', { start: { date: past }, end: { date: past } }),
    ])
    const r = await render(<PeopleScreen id={marco.id} />)
    const rows = () => [...r.container.querySelectorAll<HTMLElement>('[data-person-meeting]')]
    await waitFor(() => rows().length > 0, 'a meeting')
    expect(rows().map((x) => x.dataset.personMeeting)).toEqual(['Site visit'])
    await click(rows()[0])
    const here = () => document.querySelector(`[data-event-person="${marco.id}"]`)
    await waitFor(() => (here()?.querySelectorAll('[data-event-task]').length ?? 0) > 0, 'what is open with Marco')
    expect(here()!.querySelectorAll('[data-event-task]')).toHaveLength(3)
    expect(here()!.textContent).toContain('Which tiles')
    expect(here()!.textContent).toContain('4 more')
    await r.unmount()
  })

  it('names nobody in an event while People is off', async () => {
    await setPeopleOn(true)
    await add('Marco')
    await setPeopleOn(false)
    const r = await render(<EventPeople ev={meeting('Lunch with Marco', {})} />)
    const here = () => r.container.querySelectorAll('[data-event-person]').length
    expect(here()).toBe(0)
    await setPeopleOn(true)
    await waitFor(() => here() === 1, 'Marco once People is on')
    await setPeopleOn(false)
    await waitFor(() => here() === 0, 'nobody once it is off')
    await r.unmount()
  })

  // people-address-book D5
  it('reads a connected address book, marks who is there, and saves only who is chosen', async () => {
    await setPeopleOn(true)
    const way = (value: string) => [{ kind: 'email' as const, label: '', value }]
    const contact = (name: string, value: string) => ({ name, nickname: '', about: '', remember: '', ways: way(value) })
    const marco = await createPerson(contact('Marco', 'marco@example.org'))
    vi.spyOn(api.calendarSyncSwitch, 'get').mockResolvedValue({ enabled: true, google: false, max_connections: 3 })
    vi.spyOn(api, 'listCalendarConnections').mockResolvedValue({ connections: [{ id: 'c1', name: 'iCloud', provider: 'caldav' }, { id: 'g1', name: 'Google', provider: 'google' }] as CalendarConnection[] })
    const read = vi.spyOn(api, 'readContacts').mockRejectedValueOnce(new ApiError(400, 'no_address_book', 'this account has no address book'))
      .mockResolvedValue({ contacts: [contact('Marco', 'marco@example.org'), contact('Ada', 'ada@example.org'), contact('Bo', 'bo@example.org')] })
    const r = await render(<ImportPeople people={await db.people.toArray()} onClose={() => {}} />)
    const books = () => [...document.querySelectorAll<HTMLElement>('[data-import-from] button')]
    await waitFor(() => books().length > 1, 'the accounts')
    expect(books().map((b) => b.textContent)).toEqual(['iCloud', 'Other address book…', 'vCard file (.vcf)…'])
    await click(books()[0])
    await waitFor(() => !!document.querySelector('[data-testid="import-people"]')?.textContent?.includes('no address book'), 'why it failed')
    await click(books()[0])
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('[data-people-found] input')]
    await waitFor(() => boxes().length === 3, 'the contacts')
    expect(read).toHaveBeenLastCalledWith({ connection_id: 'c1' })
    expect(boxes().some((b) => b.checked)).toBe(false)
    expect(document.querySelector('[data-people-found] li')!.textContent).toContain('Already in People')
    await click(boxes()[1])
    await click(document.querySelector<HTMLElement>('[data-people-import]')!)
    await waitFor(async () => (await db.people.count()) === 2, 'Ada')
    expect((await db.people.toArray()).find((p) => p.id !== marco.id)?.name).toBe('Ada')
    await r.unmount()
  })

  it('says when the person is gone', async () => {
    await setPeopleOn(true)
    const r = await render(<PeopleScreen id="nobody" />)
    await waitFor(() => !!r.container.querySelector('[data-person-missing]'), 'missing')
    await r.unmount()
  })
})

// people-diary
describe('Diary', () => {
  const keep = (date: string, text: string, ids: string[]) => createMoment({ date, kind: 'together', text, place: '', person_ids: ids })

  it('opens with this day in another year, then lists every moment, and a name opens the page', async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    const today = logicalToday()
    await keep(`${Number(today.slice(0, 4)) - 4}${today.slice(4)}`, 'The river from the roof', [marta.id])
    await keep(addDaysISO(today, -2), 'Lentils', [marta.id])
    const r = await render(<PeopleScreen id="diary" />)
    const rows = () => [...r.container.querySelectorAll<HTMLElement>('[data-moment]')]
    await waitFor(() => rows().length === 2, 'two moments')
    expect(rows()[0].textContent).toContain('Lentils')
    const year = r.container.querySelector<HTMLElement>('[data-moment-year]')!
    expect(year.textContent).toContain('4 years ago today')
    expect(year.textContent).toContain('The river from the roof')
    await click([...rows()[0].querySelectorAll('button')].find((b) => b.textContent?.includes('Marta Ferri'))!)
    expect(location.pathname).toBe(`/people/${marta.id}`)
    await r.unmount()
  })

  it('keeps a moment from a person’s story with them already chosen', async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    const r = await render(<PeopleScreen id={marta.id} />)
    const side = () => [...r.container.querySelectorAll<HTMLElement>('[data-person-sides] [role="radio"], [data-person-sides] button')].find((x) => x.textContent === 'Story')
    await waitFor(() => !!side(), 'the switch')
    await click(side()!)
    await waitFor(() => !!r.container.querySelector('[data-person-story] button'), 'the empty story')
    await click(r.container.querySelector('[data-person-story] button')!)
    await waitFor(() => !!document.querySelector('[data-moment-person]'), 'Marta in the form')
    await type(document.querySelector<HTMLTextAreaElement>('[data-moment-text]')!, 'Sunday lunch')
    const keep = document.querySelector<HTMLButtonElement>('[data-moment-save]')!
    await act(async () => { keep.click(); keep.click() })
    await waitFor(() => !!r.container.querySelector('[data-moment]'), 'the moment')
    expect(await db.moments.count()).toBe(1)
    expect((await db.moments.toArray())[0]).toMatchObject({ date: logicalToday(), kind: 'together', text: 'Sunday lunch', person_ids: [marta.id] })
    await r.unmount()
  })
})
