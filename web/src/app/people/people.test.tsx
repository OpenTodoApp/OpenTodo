// @vitest-environment happy-dom
// OpenSpec change people: All people, a person's page, and the switch.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { addTaskWith, createPerson } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { setCurrentUserId } from '../../lib/sharing'
import type { CalendarEvent } from '../../lib/types'
import { click, render, type, waitFor } from '../../ui/test-utils'
import EventPeople from '../calendar/EventPeople'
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

  it('says when the person is gone', async () => {
    await setPeopleOn(true)
    const r = await render(<PeopleScreen id="nobody" />)
    await waitFor(() => !!r.container.querySelector('[data-person-missing]'), 'missing')
    await r.unmount()
  })
})
