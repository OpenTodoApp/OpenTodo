// @vitest-environment happy-dom
// OpenSpec change people: All people, a person's page, and the switch.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../lib/api'
import { addDaysISO, logicalToday } from '../../lib/dates'
import { readString } from '../../lib/deviceStorage'
import { db, useDatabase } from '../../lib/db'
import { createTask, mutate, resetDeviceId } from '../../lib/ops'
import { archivePerson, addTaskWith, createPerson, removeLine, tiePeople } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { waysOf } from '../../lib/persons'
import { setCurrentUserId } from '../../lib/sharing'
import type { CalendarConnection, CalendarEvent } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { click, render, type, waitFor } from '../../ui/test-utils'
import EventPeople from '../calendar/EventPeople'
import { ImportPeople } from './ImportPeople'
import { PersonForm } from './PersonForm'
import { closePanel, usePanel } from '../panel'
import { LoanForm } from './LoanForm'
import PeopleScreen from './PeopleScreen'
import { PEOPLE_ORDER_KEY, setPeopleOrder, setPeopleView } from './peopleViewStore'
import { createNote } from '../../lib/noteOps'
import TodayPeople from './TodayPeople'

/** The shell's panel slot, as PanelHost draws a custom occupant. */
function Slot() {
  const o = usePanel()
  return o?.kind === 'custom' ? <>{o.render()}</> : null
}

let n = 0
beforeEach(async () => {
  // The People view is kept on the device (#3935): each test starts on Everyone.
  setPeopleView('all')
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

  it('says on a row how long it has been, and notes today, yesterday or a pause from there', async () => {
    await setPeopleOn(true)
    const today = logicalToday()
    await mutate('circle', 'close', { name: 'Close friends', every: 30, position: 1 })
    const marta = (await add('Marta')).id
    await mutate('person', marta, { circle_ids: ['close'], heard_on: addDaysISO(today, -42) })
    await add('Tom')
    const r = await render(<PeopleScreen />)
    const row = (id: string) => r.container.querySelector(`[data-person-row="${id}"]`)!.closest('li')!
    const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
    await waitFor(() => !!r.container.querySelector('[data-person-under]'), 'the row')
    expect(row(marta).querySelector('[data-person-under]')!.textContent).toBe('6 weeks ago · Close friends')
    expect(row(marta).querySelector('[data-person-due]')).toBeTruthy()
    expect(r.container.querySelectorAll('[data-person-under]')).toHaveLength(1)

    await click(row(marta).querySelector('[data-person-menu]')!)
    await click(at('[data-heard-yesterday]'))
    await waitFor(() => row(marta).textContent!.includes('yesterday'), 'yesterday')
    expect(row(marta).querySelector('[data-person-due]')).toBeNull()

    await click(row(marta).querySelector('[data-person-menu]')!)
    expect(at('[data-heard-yesterday]')).toBeNull()
    await click(at('[data-menu-pause]'))
    await click(at('[data-pause-choice="week"]'))
    await waitFor(async () => (await db.people.get(marta))!.quiet_until === addDaysISO(today, 7), 'paused')

    await click(row(marta).querySelector('[data-row-heard]')!)
    await waitFor(() => row(marta).textContent!.includes('Today'), 'today')
    expect(row(marta).querySelector('[data-row-heard]')).toBeNull()
    await click(row(marta).querySelector('[data-person-menu]')!)
    expect(at('[data-menu-heard]')).toBeNull()
    expect(at('[data-menu-pause]')).toBeNull()
    expect(row(marta).querySelector('[data-person-under]')!.textContent).toMatch(/^Today · Paused until /)
    await click(at('[data-menu-resume]'))
    await waitFor(() => row(marta).textContent!.includes('Today · Close friends'), 'resumed')
    expect((await db.personTouches.toArray()).map((x) => x.on).sort()).toEqual([addDaysISO(today, -42), addDaysISO(today, -1), today])
    await r.unmount()
  })

  it('swipes to today or to a pause on touch, and stays still where there is nothing to do', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)', media: q, addEventListener() {}, removeEventListener() {} }))
    try {
      await setPeopleOn(true)
      const id = (await add('Tom')).id
      const r = await render(<PeopleScreen />)
      const row = () => r.container.querySelector<HTMLElement>(`[data-person-row="${id}"]`)!
      await waitFor(() => !!row(), 'the row')
      const send = (on: EventTarget, type: string, x: number) => act(async () => { on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: x, clientY: 10 })) })
      const swipe = async (from: number, to: number) => { await send(row(), 'pointerdown', from); await send(window, 'pointermove', (from + to) / 2); await send(window, 'pointermove', to); const moved = row().style.transform; await send(window, 'pointerup', to); return moved }
      expect(await swipe(250, 130)).toBe('')
      expect(document.querySelector('[data-pause-choice]')).toBeNull()
      await mutate('person', id, { every: 7 })
      await waitFor(async () => { await swipe(250, 130); return !!document.querySelector('[data-pause-choice="tomorrow"]') }, 'the pause')
      await click(document.querySelector('[data-pause-choice="tomorrow"]')!)
      expect(await swipe(100, 220)).toContain('120px')
      await waitFor(async () => (await db.people.get(id))!.heard_on === logicalToday(), 'today')
      await r.unmount()
    } finally { vi.unstubAllGlobals() }
  })

  it('orders by the longest silence, the pinned in their place, and remembers it', async () => {
    await setPeopleOn(true)
    const today = logicalToday()
    for (const [name, ago] of [['Ada', 0], ['Bo', 5], ['Cy', 90], ['Di', 0], ['Ed', 0], ['Flo', 0], ['Gus', 0], ['Hal', 0], ['Ivy', 30]] as const) {
      const p = await add(name)
      if (ago) await mutate('person', p.id, { heard_on: addDaysISO(today, -ago), pinned: name === 'Cy' })
    }
    const r = await render(<PeopleScreen />)
    const names = () => [...r.container.querySelectorAll('[data-people-list] [data-person-row]')].map((x) => x.textContent!.match(/Ada|Bo|Cy|Di|Ed|Flo|Gus|Hal|Ivy/)![0]).join(' ')
    await waitFor(() => names() === 'Ada Bo Di Ed Flo Gus Hal Ivy', 'by name, the pinned above')
    await click(r.container.querySelector('[data-people-order]')!)
    await click([...document.querySelectorAll('[role="menuitemradio"]')].find((x) => x.textContent!.includes('Longest silence'))!)
    await waitFor(() => names() === 'Cy Ivy Bo Ada Di Ed Flo Gus Hal', 'the longest silence first')
    expect(r.container.querySelector('[data-people-pinned]')).toBeNull()
    expect(readString(PEOPLE_ORDER_KEY)).toBe('quiet')
    setPeopleOrder('name')
    await r.unmount()
  })

  it('the add line offers open tasks that match and links one (#4236)', async () => {
    await setPeopleOn(true)
    const marco = await add('Marco Bianchi')
    const id = await createTask({ title: 'Book the summer house' })
    const r = await render(<PeopleScreen id={marco.id} />)
    const group = (key: string) => r.container.querySelector<HTMLElement>(`[data-group="${key}"]`)
    await waitFor(() => !!r.container.querySelector('[data-person-add-menu]'), 'the page')
    await click(r.container.querySelector('[data-person-add-menu]')!)
    await click(document.querySelector('[data-person-add="about"]')!)
    await waitFor(() => !!group('about')?.querySelector('[data-person-add-line]'), 'the add line')
    await type(group('about')!.querySelector<HTMLInputElement>('[data-person-add-line]')!, 'summer')
    await waitFor(() => !!r.container.querySelector(`[data-person-link-task="${id}"]`), 'the match')
    await click(r.container.querySelector<HTMLElement>(`[data-person-link-task="${id}"]`)!)
    await waitFor(async () => !!(await db.personLinks.filter((l) => l.person_id === marco.id && l.task_id === id && !l.deleted_at).first()), 'linked')
    expect(await db.tasks.count()).toBe(1)
    await r.unmount()
  })

  it('shows the groups that hold something, adds to one from the one Add, and says how long instead of the name again', async () => {
    await setPeopleOn(true)
    const marco = await add('Marco Bianchi')
    await addTaskWith(marco, 'waiting', 'Boiler quote')
    const r = await render(<PeopleScreen id={marco.id} />)
    const group = (key: string) => r.container.querySelector<HTMLElement>(`[data-group="${key}"]`)
    await waitFor(() => !!group('waiting')?.textContent?.includes('Boiler quote'), 'the waiting task')
    expect(group('waiting')!.querySelector('[data-waiting-words]')?.textContent).toBe('today')
    expect(group('talk')).toBeNull()
    await click(r.container.querySelector('[data-person-add-menu]')!)
    await click(document.querySelector('[data-person-add="talk"]')!)
    await waitFor(() => !!group('talk'), 'the group, to add to')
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

  // people-briefing D1, D2 and D3
  it('shows in Today who the user meets, and before it what is good to know', async () => {
    await setPeopleOn(true)
    const today = logicalToday()
    const marta = await add('Marta')
    const soon = addDaysISO(today, 9)
    await db.people.update(marta.id, { remember: 'Allergic to nuts', gifts: 'Tea', heard_on: addDaysISO(today, -35), dates: [{ kind: 'birthday', label: '', date: `1986${soon.slice(4)}` }] })
    await addTaskWith(marta, 'talk', 'The summer house')
    await createNote({ title: 'Kiln opening', description: `With [Marta](?person=${marta.id})` })
    const at = (id: string, from: string, to: string, patch: Partial<CalendarEvent> = {}) => meeting(id, { start: { date: today, time: from }, end: { date: addDaysISO(today, 1), time: to }, ...patch })
    await db.calendarSubscriptions.put({ id: 's', name: 'Work', color: '', enabled: true, lastSuccessAt: 1 })
    await db.calendarEvents.bulkPut([
      at('Lunch with Marta', '00:00', '01:00'),
      at('Marta is away', '00:00', '01:00', { allDay: true, start: { date: today }, end: { date: addDaysISO(today, 1) } }),
      at('Budget', '00:00', '01:00'),
      meeting('Marta tomorrow', {}),
    ])
    const r = await render(<TodayPeople today={today} />)
    const pills = () => [...r.container.querySelectorAll<HTMLElement>('[data-today-meeting]')]
    await waitFor(() => pills().length > 0, 'the meeting')
    expect(pills().map((x) => x.dataset.todayMeeting)).toEqual(['Lunch with Marta'])
    await click(pills()[0].querySelector('button')!)
    const here = () => document.querySelector<HTMLElement>(`[data-event-person="${marta.id}"]`)
    await waitFor(() => !!here()?.querySelector('[data-event-note]') && !!here()?.querySelector('[data-event-task]'), 'her note and her task')
    for (const text of ['Allergic to nuts', 'Birthday', 'in 9 days', 'Tea', '5 weeks ago', 'The summer house', 'Kiln opening']) expect(here()!.textContent).toContain(text)
    await click(here()!.querySelector<HTMLElement>('[data-event-heard]')!)
    await waitFor(() => !here()!.querySelector('[data-event-heard]'), 'in touch')
    expect((await db.people.get(marta.id))?.heard_on).toBe(today)
    await click(document.querySelector<HTMLElement>('[data-event-take-notes]')!)
    await waitFor(async () => (await db.notes.toArray()).some((n) => n.title.startsWith('Lunch with Marta, ') && n.description.includes(`[Marta](?person=${marta.id})`)), 'the note')
    await r.unmount()
  })

  // people-one-design D1
  // people-history D2
  it('keeps the days in touch: one tap today, a line opened to say more, another day, and back again', async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    const before = addDaysISO(logicalToday(), -40)
    await db.people.update(marta.id, { heard_on: before })
    const r = await render(<PeopleScreen id={marta.id} />)
    const lines = () => [...r.container.querySelectorAll<HTMLElement>('[data-person-line]')]
    await waitFor(() => lines().length === 1, 'the day kept from before')
    await click(r.container.querySelector('[data-person-heard]')!)
    await waitFor(() => lines().length === 2 && lines()[0].textContent!.includes('Today'), 'today, beside the day before')
    await click(lines()[0])
    await click(document.querySelector('[data-line-how] [data-segment="call"]')!)
    await type(document.querySelector<HTMLTextAreaElement>('[data-line-what]')!, 'The new job starts in March')
    await click(document.querySelector('[data-line-save]')!)
    await waitFor(() => lines()[0].textContent!.includes('The new job'), 'what about')
    expect(lines()[0].querySelector('[aria-label="Phone call"]')).toBeTruthy()
    expect((await db.personTouches.toArray()).map((x) => [x.on, x.how]).sort()).toEqual([[before, ''], [logicalToday(), 'call']])
    await click(lines()[0])
    await click(document.querySelector('[data-line-remove]')!)
    await waitFor(() => lines().length === 1, 'only the day before')
    expect((await db.people.get(marta.id))!.heard_on).toBe(before)
    await r.unmount()
  })

  // people-history D3
  it('asks after a meeting whether they met, notes it only when told, and asks no more', async () => {
    await setPeopleOn(true)
    const [marta, teo] = [await add('Marta'), await add('Teo')]
    const day = addDaysISO(logicalToday(), -1)
    await db.calendarSubscriptions.put({ id: 's', name: 'Work', color: '', enabled: true, lastSuccessAt: 1 })
    const over = (id: string, patch: Partial<CalendarEvent> = {}) => meeting(id, { start: { date: day, time: '10:00' }, end: { date: day, time: '11:00' }, ...patch })
    const old = addDaysISO(logicalToday(), -3)
    await db.calendarEvents.bulkPut([
      over('Lunch with Marta'), over('Walk with Teo'), over('Budget'),
      over('Marta is away', { allDay: true, start: { date: day }, end: { date: logicalToday() } }),
      over('Marta last week', { start: { date: old, time: '10:00' }, end: { date: old, time: '11:00' } }),
    ])
    const r = await render(<TodayPeople today={logicalToday()} />)
    const asked = () => [...r.container.querySelectorAll<HTMLElement>('[data-today-over]')]
    await waitFor(() => asked().length === 2, 'two meetings')
    expect(await db.personTouches.count()).toBe(0)
    const of = (id: string) => asked().find((x) => x.dataset.todayOver === id)!
    await click(of('Walk with Teo').querySelector('[data-today-not-met]')!)
    await waitFor(() => asked().length === 1, 'Teo let go')
    expect((await db.people.get(teo.id))!.heard_on ?? null).toBeNull()
    await click(of('Lunch with Marta').querySelector('[data-today-met]')!)
    await waitFor(() => asked().length === 0, 'nothing left to ask')
    expect((await db.people.get(marta.id))!.heard_on).toBe(day)
    const rows = (await db.personTouches.toArray()).filter((x) => !x.deleted_at)
    expect(rows.map((x) => [x.person_id, x.on, x.how, x.what])).toEqual([[marta.id, day, 'met', 'Lunch with Marta']])
    // Taken away again, it is still not asked about.
    await removeLine((await db.people.get(marta.id))!, rows[0].id)
    await waitFor(async () => !(await db.people.get(marta.id))!.heard_on, 'the line gone')
    expect(asked()).toHaveLength(0)
    await r.unmount()
  })

  it('notes a meeting of three only for who was there, as one step of undo', async () => {
    await setPeopleOn(true)
    const [marta, teo] = [await add('Marta'), await add('Teo')]
    const day = addDaysISO(logicalToday(), -1)
    await db.calendarSubscriptions.put({ id: 's', name: 'Work', color: '', enabled: true, lastSuccessAt: 1 })
    await db.calendarEvents.put(meeting('Dinner with Marta and Teo', { start: { date: day, time: '19:00' }, end: { date: day, time: '22:00' } }))
    const r = await render(<TodayPeople today={logicalToday()} />)
    const name = () => r.container.querySelector<HTMLElement>('[data-today-over] button[aria-haspopup]')
    await waitFor(() => !!name(), 'the dinner')
    await click(name()!)
    const boxes = [...document.querySelectorAll<HTMLInputElement>('[data-testid="line-form"] input[type="checkbox"]')]
    expect(boxes).toHaveLength(2)
    await click(boxes[1])
    await click(document.querySelector('[data-line-save]')!)
    await waitFor(async () => (await db.personTouches.count()) === 1, 'one line')
    const met = (await db.personTouches.toArray())[0].person_id
    expect([marta.id, teo.id]).toContain(met)
    // Teo is still asked about, alone.
    await waitFor(() => !!name(), 'the other')
    await r.unmount()
  })

  it('opens on what is kept where nothing is open, and says the short of it under the name', async () => {
    await setPeopleOn(true)
    const okafor = await add('Dr Okafor')
    await db.people.update(okafor.id, { about: 'Dentist\nMondays', remember: 'Fear of needles' })
    const r = await render(<PeopleScreen id={okafor.id} />)
    await waitFor(() => !!r.container.querySelector('[data-person-short]'), 'the short of it')
    expect(r.container.querySelector('[data-person-short]')!.textContent).toBe('Dentist')
    expect(r.container.querySelector('aside')!.className).not.toMatch(/(^| )hidden/)
    const details = r.container.querySelector('aside')!.textContent!
    expect(details.indexOf('Fear of needles')).toBeLessThan(details.indexOf('Dentist'))
    await r.unmount()
  })

  // people-loans D1, D2
  it('keeps what was lent with the day it should be back, in a group that stands there only meanwhile', async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    const r = await render(<LoanForm person={marta} onClose={() => {}} />)
    await type(document.querySelector<HTMLInputElement>('[data-loan-what]')!, 'Bosch drill')
    await click(document.querySelector('[data-loan-save]')!)
    await waitFor(async () => (await db.personLinks.toArray()).some((l) => l.role === 'lent'), 'the link')
    await r.unmount()
    const page = await render(<PeopleScreen id={marta.id} />)
    const group = (key: string) => page.container.querySelector(`[data-group="${key}"]`)
    await waitFor(() => !!group('lent')?.querySelector('[data-row-title]'), 'what was lent')
    expect(group('lent')!.querySelector('[data-row-title]')!.textContent).toBe('Bosch drill')
    expect((await db.tasks.toArray())[0].title).toBe('Bosch drill, back from Marta Ferri')
    expect(group('borrowed')).toBeNull()
    await page.unmount()
  })

  // people-merge D4
  it('asks whether two are one, merges into the name tapped, and asks no more once they are different', async () => {
    await setPeopleOn(true)
    const [first, second] = [await add('Dario Neri'), await add('dario neri')]
    // Saved in the same millisecond, the pair's order falls to the ids, which are random: one is saved later.
    await db.people.update(second.id, { created_at: (first.created_at ?? 0) + 1 })
    await add('Rosa Greco')
    await add('Rosa Greco')
    const r = await render(<PeopleScreen />)
    const note = () => r.container.querySelector('[data-maybe-same]')
    await waitFor(() => !!note()?.textContent?.includes('2 pairs'), 'the two pairs')
    await click(note()!.querySelector<HTMLElement>('[data-compare]')!)
    const side = (id: string) => document.querySelector<HTMLInputElement>(`[data-merge-keep="${id}"]`)
    await waitFor(() => !!side(second.id), 'the two side by side')
    expect([side(first.id)!.checked, side(second.id)!.checked]).toEqual([true, false])
    await click(side(second.id)!)
    await click(document.querySelector<HTMLElement>('[data-merge]')!)
    await waitFor(async () => !!(await db.people.get(first.id))?.deleted_at, 'the other gone')
    expect((await db.people.get(second.id))?.deleted_at ?? null).toBeNull()
    await waitFor(() => !!document.querySelector('[data-merge-different]') && !side(second.id), 'the next pair')
    await click(document.querySelector<HTMLElement>('[data-merge-different]')!)
    await waitFor(() => !note() && !document.querySelector('[data-testid="merge-people"]'), 'nothing left to ask')
    expect(r.container.querySelectorAll('[data-person-row]')).toHaveLength(3)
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
    expect(books().map((b) => b.textContent)).toEqual(['iCloud', 'Other address book…', 'vCard file (.vcf)…', 'Monica or OpenTodo People (.json)…'])
    await click(books()[0])
    await waitFor(() => !!document.querySelector('[data-testid="import-people"]')?.textContent?.includes('no address book'), 'why it failed')
    await click(books()[0])
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('[data-people-found] input')]
    await waitFor(() => boxes().length === 3, 'the contacts')
    expect(read).toHaveBeenLastCalledWith({ connection_id: 'c1' })
    expect(boxes().some((b) => b.checked)).toBe(false)
    expect([...document.querySelectorAll('[data-people-found] li')].at(-1)!.textContent).toContain('Already in People')
    expect(boxes().map((b) => b.disabled)).toEqual([false, false, true])
    await click(boxes()[0])
    await click(document.querySelector<HTMLElement>('[data-people-import]')!)
    await waitFor(async () => (await db.people.count()) === 2, 'Ada')
    expect((await db.people.toArray()).find((p) => p.id !== marco.id)?.name).toBe('Ada')
    await r.unmount()
  })

  // people-update D3
  it('shows what changed for who is already here, and takes over only what is chosen, as one undo', async () => {
    await setPeopleOn(true)
    vi.spyOn(api.calendarSyncSwitch, 'get').mockResolvedValue({ enabled: true, google: false, max_connections: 3 })
    vi.spyOn(api, 'listCalendarConnections').mockResolvedValue({ connections: [{ id: 'c1', name: 'iCloud', provider: 'caldav' }] as CalendarConnection[] })
    const contact = (name: string, value: string, about = '') => ({ name, nickname: '', about, remember: '', ways: [{ kind: 'phone' as const, label: 'mobile', value }] })
    const marta = await createPerson({ ...contact('Marta Ferri', '+39 333 555 0142'), remember: 'Tea' })
    vi.spyOn(api, 'readContacts').mockResolvedValue({ contacts: [contact('Ada', '+44 20 5550 1234'), contact('Marta Ferri', '+39 340 777 0199', 'Potter')] })
    const r = await render(<ImportPeople people={await db.people.toArray()} onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-import-from] button')?.textContent?.includes('iCloud'), 'the account')
    await click(document.querySelector<HTMLElement>('[data-import-from] button')!)
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('[data-people-changed] fieldset input')]
    await waitFor(() => boxes().length === 2, 'what changed')
    const button = () => document.querySelector<HTMLButtonElement>('[data-people-import]')!
    expect(document.querySelector('[data-people-changed]')!.textContent).toContain('mobile, instead of +39 333 555 0142')
    expect(document.querySelectorAll('[data-people-found] li')).toHaveLength(1)
    expect(button().disabled).toBe(true)
    await click(boxes()[0])
    expect(boxes().map((b) => b.checked)).toEqual([true, false])
    expect(button().textContent).toBe('Update 1 person')
    await click(document.querySelector<HTMLElement>('[data-people-found] input')!)
    expect(button().textContent).toBe('Add 1 and update 1')
    await click(button())
    await waitFor(async () => (await db.people.count()) === 2, 'Ada')
    const is = async () => { const p = (await db.people.get(marta.id))!; return [waysOf(p).map((w) => w.value).join(), p.about ?? '', p.remember] }
    expect(await is()).toEqual(['+39 340 777 0199', '', 'Tea'])
    const steps = await db.assistantUndo.toArray()
    await undoBatch(steps.find((x) => x.label === '1 person added · 1 person updated')!.id)
    expect(await is()).toEqual(['+39 333 555 0142', '', 'Tea'])
    await r.unmount()
    // Somebody else of her name is added, and she stays as she is.
    const again = await render(<ImportPeople people={await db.people.toArray()} onClose={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-import-from] button')?.textContent?.includes('iCloud'), 'the account again')
    await click(document.querySelector<HTMLElement>('[data-import-from] button')!)
    await waitFor(() => !!document.querySelector('[data-people-apart]'), 'the same changes')
    await click(boxes()[0])
    await click(document.querySelector<HTMLElement>('[data-people-apart]')!)
    expect(document.querySelector('[data-people-changed]')).toBeNull()
    expect(button().textContent).toBe('Add 1 person')
    await click(button())
    await waitFor(async () => (await db.people.toArray()).filter((p) => p.name === 'Marta Ferri').length === 2, 'the other Marta')
    expect(await is()).toEqual(['+39 333 555 0142', '', 'Tea'])
    await again.unmount()
  })

  // people-import D3
  it('reads the export of OpenTodo People, with everybody new chosen, and refuses another file', async () => {
    await setPeopleOn(true)
    vi.spyOn(api.calendarSyncSwitch, 'get').mockResolvedValue({ enabled: false, google: false, max_connections: 3 })
    const export_ = JSON.stringify({ app: 'OpenTodo People', people: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }], cards: { 1: 'a', 2: 'b' } })
    const pick = async (text: string) => {
      const input = document.querySelector<HTMLInputElement>('[data-people-own-file]')!
      Object.defineProperty(input, 'value', { configurable: true, writable: true, value: '' })
      Object.defineProperty(input, 'files', { configurable: true, value: [new File([text], 'people.json')] })
      await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    }
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>('[data-people-found] input')]
    const first = await render(<ImportPeople people={[]} onClose={() => {}} />)
    await pick('{"tasks":[]}')
    await waitFor(() => !!document.querySelector('[data-testid="import-people"]')?.textContent?.includes('JSON export of Monica'), 'the refusal')
    await pick(export_)
    await waitFor(() => boxes().length === 2, 'the people')
    expect(boxes().map((b) => b.checked)).toEqual([true, true])
    await click(boxes()[1])
    await click(document.querySelector<HTMLElement>('[data-people-import]')!)
    await waitFor(async () => (await db.people.count()) === 1, 'Ada')
    await first.unmount()
    const again = await render(<ImportPeople people={await db.people.toArray()} onClose={() => {}} />)
    await pick(export_)
    await waitFor(() => boxes().length === 2, 'the same people')
    expect(boxes().map((b) => b.checked)).toEqual([true, false])
    expect([...document.querySelectorAll('[data-people-found] li')].at(-1)!.textContent).toContain('Already in People')
    await click(document.querySelector<HTMLElement>('[data-people-import]')!)
    await waitFor(async () => (await db.people.count()) === 2, 'Bo')
    await again.unmount()
    const third = await render(<ImportPeople people={await db.people.toArray()} onClose={() => {}} />)
    await pick(export_)
    await waitFor(() => !!document.querySelector('[data-testid="import-people"]')?.textContent?.includes('already in People'), 'nobody left')
    expect(document.querySelector('[data-people-import]')).toBeNull()
    await third.unmount()
  })

  it('says when the person is gone', async () => {
    await setPeopleOn(true)
    const r = await render(<PeopleScreen id="nobody" />)
    await waitFor(() => !!r.container.querySelector('[data-person-missing]'), 'missing')
    await r.unmount()
  })
})

// people-in-touch
describe('In touch', () => {
  const today = logicalToday()
  const say = (name: string, patch: Record<string, unknown>) => add(name).then((p) => mutate('person', p.id, patch).then(() => p.id))

  it('makes a circle that fills itself, and keeps who was chosen (people-smart)', async () => {
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Friends', every: 30, position: 1 })
    const lena = await say('Lena', { lives_in: 'Berlin', heard_on: addDaysISO(today, -100) })
    const tom = await say('Tom', { lives_in: 'berlin', circle_ids: ['c1'], heard_on: today })
    setPeopleView('circles')
    const r = await render(<PeopleScreen />)
    await waitFor(() => !!r.container.querySelector('[data-circle="c1"]'), 'Friends')
    const form = () => document.querySelector<HTMLElement>('[data-testid="circle-form"]')
    await click(r.container.querySelector('[data-circle="c1"] button[aria-haspopup]')!)
    await click([...document.querySelectorAll('[role=menuitem]')].find((x) => x.textContent === 'Edit')!)
    await waitFor(() => !!form(), 'the form')
    const choose = async (at: string, value: string) => {
      const el = form()!.querySelector<HTMLSelectElement>(at)!
      el.value = value
      await act(async () => { el.dispatchEvent(new Event('change', { bubbles: true })) })
    }
    const tab = (name: string) => [...form()!.querySelectorAll('[data-circle-who] button, [data-circle-who] [role=radio]')].find((x) => x.textContent === name)!
    await click(tab('By conditions'))
    const save = () => form()!.querySelector<HTMLButtonElement>('[data-circle-save]')!
    expect(save().disabled).toBe(true)
    await choose('[data-circle-place]', 'Berlin')
    expect(form()!.querySelector('[data-circle-found]')!.getAttribute('data-circle-found')).toBe('2')
    await choose('[data-circle-quiet]', '90')
    await click(save())
    const inside = () => [...r.container.querySelectorAll('[data-circle="c1"] [data-circle-person]')].map((x) => x.getAttribute('data-circle-person'))
    await waitFor(() => inside().join() === lena, 'only Lena')
    expect(r.container.querySelector('[data-circle-rule]')!.textContent).toBe('Berlin · Not in touch: 3 months')
    expect((await db.people.get(tom))!.circle_ids).toEqual(['c1'])
    // Heard from: she leaves by herself.
    await mutate('person', lena, { heard_on: today })
    await waitFor(() => inside().length === 0, 'nobody')
    setPeopleView('all')
    await r.unmount()
  })

  it('adds one task for a circle, a subtask for each but who was unticked (people-circle-task)', async () => {
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Friends', position: 1 })
    const [lena, tom] = [await say('Lena', { circle_ids: ['c1'] }), await say('Tom', { circle_ids: ['c1'] })]
    await say('Ada', { circle_ids: ['c1'], archived: true })
    setPeopleView('circles')
    const r = await render(<><PeopleScreen /><Slot /></>)
    await waitFor(() => !!r.container.querySelector('[data-circle="c1"]'), 'Friends')
    await click(r.container.querySelector('[data-circle="c1"] button[aria-haspopup]')!)
    await click(document.querySelector('[data-circle-task]')!)
    // A drawer beside the page, not a dialog over it.
    const form = () => document.querySelector<HTMLElement>('[data-panel-frame="circle-task-form"] [data-circle-task-form="panel"]')
    await waitFor(() => !!form(), 'the panel')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(form()!.querySelector('[data-circle-task-count]')!.textContent).toBe('2/2')
    await type(form()!.querySelector<HTMLInputElement>('[data-circle-task-title]')!, 'Happy new year')
    const boxes = [...form()!.querySelectorAll<HTMLInputElement>('[data-circle-task-people] input')]
    await click(boxes.find((b) => b.closest('li')!.textContent === 'Tom')!)
    expect(form()!.querySelector('[data-circle-task-count]')!.textContent).toBe('1/2')
    form()!.closest('form')!.requestSubmit()
    await waitFor(async () => (await db.tasks.count()) === 2, 'two tasks')
    const tasks = await db.tasks.toArray()
    const parent = tasks.find((x) => !x.parent_id)!
    expect([parent.title, parent.due?.date]).toEqual(['Happy new year', today])
    expect(tasks.filter((x) => x.parent_id === parent.id).map((x) => x.title)).toEqual(['Lena'])
    const links = await db.personLinks.toArray()
    expect(links.map((l) => [l.person_id, l.role])).toEqual([[lena, 'about']])
    expect(links.some((l) => l.person_id === tom)).toBe(false)
    await waitFor(() => !document.querySelector('[data-panel-frame]'), 'closed')
    await r.unmount()
    closePanel()
  })

  it('on a phone, asks in a sheet from the bottom (people-circle-task)', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Friends', position: 1 })
    await say('Lena', { circle_ids: ['c1'] })
    setPeopleView('circles')
    const r = await render(<PeopleScreen />)
    await waitFor(() => !!r.container.querySelector('[data-circle="c1"]'), 'Friends')
    await click(r.container.querySelector('[data-circle="c1"] button[aria-haspopup]')!)
    await click(document.querySelector('[data-circle-task]')!)
    await waitFor(() => !!document.querySelector('[data-testid="circle-task-form"][data-placement="sheet"] [data-circle-task-form="sheet"]'), 'the sheet')
    await r.unmount()
    vi.unstubAllGlobals()
  })

  it('shows by circle, and makes one with who is in it as one step', async () => {
    await setPeopleOn(true)
    const mum = await say('Mum', { heard_on: addDaysISO(today, -9) })
    await add('Yusuf')
    setPeopleView('circles')
    const r = await render(<PeopleScreen />)
    await waitFor(() => !!r.container.querySelector('[data-empty-action]'), 'no circles')
    await click(r.container.querySelector('[data-empty-action]')!)
    const form = () => document.querySelector<HTMLElement>('[data-testid="circle-form"]')
    await waitFor(() => !!form(), 'the form')
    await type(form()!.querySelector<HTMLInputElement>('[data-circle-name]')!, 'Family')
    await click(form()!.querySelector('[data-circle-people] input')!)
    form()!.querySelector('form')!.requestSubmit()
    await waitFor(() => !!r.container.querySelector(`[data-circle] [data-circle-person="${mum}"]`), 'Mum in Family')
    expect(r.container.querySelector('[data-circle]')!.textContent).toContain('Every month')
    expect(r.container.querySelector('[data-circle]')!.textContent).toContain('9 days ago')
    expect(r.container.textContent).toContain('In no circle')
    await r.unmount()
  })

  it('Today shows whose day it is and who to hear from, until they are', async () => {
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Family', every: 7, position: 1 })
    const mum = await say('Mum', { circle_ids: ['c1'], heard_on: addDaysISO(today, -9) })
    const marta = await say('Marta', { dates: [{ kind: 'birthday', label: '', date: `1985${today.slice(4)}` }] })
    await say('Tom', { circle_ids: ['c1'], heard_on: today })
    const r = await render(<TodayPeople today={today} />)
    const shown = () => [...r.container.querySelectorAll<HTMLElement>('[data-today-person]')].map((x) => x.dataset.todayPerson)
    await waitFor(() => shown().length === 2, 'two pills')
    expect(shown()).toEqual([marta, mum])
    expect(r.container.textContent).toContain(`turns ${Number(today.slice(0, 4)) - 1985}`)
    await click(r.container.querySelector('[data-today-heard]')!)
    await waitFor(() => shown().length === 1, 'Mum is gone')
    expect((await db.people.get(mum))!.heard_on).toBe(today)
    await r.unmount()
  })

  // today-talk-topic: what to talk about instead of how long it has been
  it('Today says what to talk about with someone it is time to hear from', async () => {
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Friends', every: 7, position: 1 })
    const marta = await say('Marta', { circle_ids: ['c1'], heard_on: addDaysISO(today, -90) })
    const luca = await say('Luca', { circle_ids: ['c1'], heard_on: addDaysISO(today, -35) })
    await addTaskWith((await db.people.get(marta))!, 'talk', 'Ask how the move went')
    await addTaskWith((await db.people.get(marta))!, 'talk', 'The wedding photos')
    await addTaskWith((await db.people.get(luca))!, 'about', 'Return his drill')
    const move = (await db.tasks.toArray()).find((x) => x.title === 'Ask how the move went')!
    const r = await render(<TodayPeople today={today} />)
    const pill = (id: string) => r.container.querySelector<HTMLElement>(`[data-today-person="${id}"]`)
    await waitFor(() => !!pill(marta)?.querySelector('[data-today-topic]'), 'her topic')
    expect(pill(marta)!.querySelector('[data-today-topic]')!.textContent).toBe('Ask how the move went+1')
    expect(pill(marta)!.textContent).not.toContain('months ago')
    pill(marta)!.querySelector('button')!.focus()
    await waitFor(() => !!document.querySelector('[role="tooltip"]')?.textContent?.includes('3 months ago'), 'how long it has been, on focus')
    expect(pill(luca)!.querySelector('[data-today-topic]')).toBeNull()
    expect(pill(luca)!.textContent).toContain('5 weeks ago')
    await mutate('task', move.id, { completed_at: Date.now() })
    await waitFor(() => pill(marta)?.querySelector('[data-today-topic]')?.textContent === 'The wedding photos', 'the next topic')
    await r.unmount()
  })

  it("a person's page says what is kept, and takes a rhythm of their own and a pause", async () => {
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Family', every: 7, position: 1 })
    const mum = await say('Mum', { circle_ids: ['c1'], heard_on: addDaysISO(today, -9), gifts: 'A book', dates: [{ kind: 'other', label: 'Wedding', date: '--06-10' }] })
    const r = await render(<PeopleScreen id={mum} />)
    await waitFor(() => !!r.container.querySelector('[data-person-rhythm]'), 'the page')
    for (const words of ['9 days ago', 'Every week', 'Family', 'A book', 'Wedding']) expect(r.container.textContent).toContain(words)
    const pick = async (menu: string, item: string) => {
      await click(r.container.querySelector(menu)!)
      await waitFor(() => !!document.querySelector(`[data-menu-label="${item}"]`), item)
      await click(document.querySelector(`[data-menu-label="${item}"]`)!)
    }
    await pick('[data-person-rhythm]', 'Every month')
    await waitFor(() => !!r.container.querySelector('[data-person-rhythm="30"]'), 'a rhythm of her own')
    await pick('[data-person-rhythm]', 'No rhythm')
    await waitFor(() => !!r.container.querySelector('[data-person-rhythm="0"]'), 'never')
    expect((await db.people.get(mum))!.every).toBe(0)
    await pick('[data-person-rhythm]', 'Same as circles')
    await waitFor(() => !!r.container.querySelector('[data-person-rhythm="7"]'), 'the circle again')
    await pick('[data-person-rhythm]', 'Pause…')
    await click(document.querySelector('[data-pause-choice="week"]')!)
    await waitFor(() => !!r.container.querySelector('[data-person-paused]'), 'paused')
    expect((await db.people.get(mum))!.quiet_until).toBe(addDaysISO(today, 7))
    await pick('[data-person-rhythm]', 'Resume')
    await waitFor(() => !r.container.querySelector('[data-person-paused]'), 'no longer paused')
    await click(r.container.querySelector('[data-person-heard]')!)
    await waitFor(() => !!r.container.querySelector('[data-person-heard-today]:disabled'), 'heard today, said in the same place')
    await r.unmount()
  })

  // person-page D3
  it('corrects one section in its place, adds what is missing, and leaves the rest', async () => {
    await setPeopleOn(true)
    const mum = await say('Mum', { remember: 'Allergic to nuts', about: 'Teacher' })
    const r = await render(<PeopleScreen id={mum} />)
    const at = <T extends Element>(q: string) => r.container.querySelector<T>(q)!
    await waitFor(() => !!at('[data-person-correct="remember"]'), 'her page')
    await click(at('[data-person-correct="remember"]'))
    expect(at('[data-person-form="remember"]')).toBeTruthy()
    expect(at('[data-person-correct]')).toBeNull()
    await type(at<HTMLTextAreaElement>('[data-person-remember]'), 'Nothing')
    await act(async () => { at('[data-person-remember]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    await waitFor(() => !at('[data-person-form]'), 'given up')
    expect((await db.people.get(mum))!.remember).toBe('Allergic to nuts')
    await click(at('[data-person-correct="remember"]'))
    await type(at<HTMLTextAreaElement>('[data-person-remember]'), 'Allergic to walnuts')
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(() => !!r.container.textContent?.includes('Allergic to walnuts') && !at('[data-person-form]'), 'saved in its place')
    expect((await db.people.get(mum))!.about).toBe('Teacher')
    expect([...r.container.querySelectorAll('[data-person-extra-one]')].map((x) => x.textContent)).toEqual(['Phone', 'Birthday', 'Email'])
    await click(at('[data-person-extra-one="phone"]'))
    await waitFor(() => !!at('[data-person-way]'), 'a line for it')
    await type(at<HTMLInputElement>('[data-person-way] input[type="tel"]'), '+351 912')
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(() => !!at('a[href="tel:+351912"]'), 'one tap to call')
    await r.unmount()
  })

  it('archives somebody out of the lists and back, and asks nothing of who has died', async () => {
    await setPeopleOn(true)
    await say('Tom', {})
    const mum = await say('Mum', { every: 7, heard_on: addDaysISO(today, -9), dates: [{ kind: 'birthday', label: '', date: `1950${today.slice(4)}` }] })
    await archivePerson((await db.people.get(mum))!, true)
    const r = await render(<PeopleScreen />)
    const rows = () => [...r.container.querySelectorAll('[data-person-row]')].map((x) => x.textContent)
    await waitFor(() => !!r.container.querySelector('[data-people-archived]'), 'the list')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toContain('Tom')
    await click(r.container.querySelector('[data-people-archived]')!)
    await waitFor(() => rows().length === 2, 'archived too')
    expect(rows()[1]).toContain('Mum')
    await r.unmount()
    const page = await render(<PeopleScreen id={mum} />)
    await waitFor(() => !!page.container.querySelector('[data-person-unarchive]'), 'her page')
    expect(page.container.querySelector('[data-person-heard]')).toBeNull()
    await click(page.container.querySelector('[data-person-unarchive]')!)
    await waitFor(() => !!page.container.querySelector('[data-person-heard]'), 'back')
    await mutate('person', mum, { died_on: '2021' })
    await waitFor(() => !!page.container.textContent?.includes('Died 2021'), 'died')
    expect(page.container.querySelector('[data-person-heard]')).toBeNull()
    await page.unmount()
    const day = await render(<TodayPeople today={today} />)
    expect(day.container.querySelector('[data-today-person]')).toBeNull()
    await day.unmount()
  })

  it('edits a person in the side panel, not in a dialog (person-edit-panel)', async () => {
    await setPeopleOn(true)
    const tom = await say('Tom', {})
    const r = await render(<><PeopleScreen id={tom} /><Slot /></>)
    const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
    await waitFor(() => !!at('[aria-label="More actions"]'), 'his page')
    await click(at('[aria-label="More actions"]'))
    await waitFor(() => !!at('[data-person-edit]'), 'the menu')
    await click(at('[data-person-edit]'))
    await waitFor(() => !!at('[data-panel-frame="person-form"] [data-person-form="panel"]'), 'the panel')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await type(at<HTMLInputElement>('[data-person-name]'), 'Tom Rossi')
    await click(at('[data-person-save]'))
    await waitFor(async () => (await db.people.get(tom))!.name === 'Tom Rossi', 'saved')
    await waitFor(() => !at('[data-panel-frame]'), 'closed')
    await r.unmount()
    closePanel()
  })

  it('keeps a birthday without a year, and does not save a day that is none', async () => {
    const mum = (await db.people.get(await say('Mum', {})))!
    const r = await render(<PersonForm person={mum} onClose={() => {}} />)
    const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
    await click(at('[data-person-add-birthday]'))
    await type(at<HTMLInputElement>('[data-date-day]'), '32')
    expect(at<HTMLButtonElement>('[data-person-save]').disabled).toBe(true)
    await type(at<HTMLInputElement>('[data-date-day]'), '5')
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(async () => !!(await db.people.get(mum.id))!.dates?.length, 'saved')
    expect((await db.people.get(mum.id))!.dates).toEqual([{ kind: 'birthday', label: '', date: '--01-05' }])
    await r.unmount()
  })
})

// people-orbit
describe('Around you', () => {
  const at = <T extends Element>(q: string) => document.querySelector<T>(q)!
  const choose = async (q: string, value: string) => {
    const el = at<HTMLSelectElement>(q)
    el.value = value
    await act(async () => { el.dispatchEvent(new Event('change', { bubbles: true })) })
  }
  const say = async (name: string, patch: Record<string, unknown> = {}) => { const p = await add(name); await mutate('person', p.id, patch); return p.id }

  it('says what is missing, then has everyone with a rhythm in the picture and the list', async () => {
    await setPeopleOn(true)
    await say('Yusuf')
    setPeopleView('orbit')
    const r = await render(<PeopleScreen />)
    await waitFor(() => !!r.container.querySelector('[data-empty-action]'), 'nobody has a rhythm')
    await mutate('circle', 'c1', { name: 'Family', every: 7, position: 1 })
    await mutate('circle', 'c2', { name: 'Work', every: 90, position: 2 })
    const mum = await say('Mum', { circle_ids: ['c1'], heard_on: addDaysISO(logicalToday(), -9) })
    const lena = await say('Lena', { circle_ids: ['c2'] })
    await tiePeople((await db.people.get(mum))!, (await db.people.get(lena))!, 'friend')
    const faces = () => [...r.container.querySelectorAll<HTMLElement>('[data-orbit-person]')].map((x) => x.dataset.orbitPerson)
    await waitFor(() => faces().length === 2 && !!r.container.querySelector('[data-orbit-tie]'), 'two faces and a line')
    expect(at(`[data-orbit-person="${mum}"]`).getAttribute('aria-label')).toBe('Mum, 9 days ago')
    expect([...r.container.querySelectorAll('[data-orbit-list] li')].map((x) => x.textContent)).toEqual(['Mum9 days ago · Every week', 'LenaEvery 3 months'])
    await choose('[data-orbit-circle]', 'c2')
    await waitFor(() => faces().length === 1, 'one circle')
    expect(faces()).toEqual([lena])
    await r.unmount()
  })

  // The phone's width (people-on-a-phone).
  const narrow = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  afterEach(() => { vi.unstubAllGlobals() })

  it('has a line of faces for each circle on a phone, and its rows when opened', async () => {
    narrow()
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Family', every: 7, position: 1 })
    for (const [i, name] of ['Ada', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gil'].entries()) await say(name, { circle_ids: ['c1'], heard_on: addDaysISO(logicalToday(), -9 - i) })
    await say('Yusuf')
    setPeopleView('circles')
    const r = await render(<PeopleScreen />)
    const card = () => r.container.querySelector<HTMLElement>('[data-circle="c1"]')!
    await waitFor(() => card()?.querySelectorAll('[data-circle-person]').length === 4, 'four faces')
    expect(card().querySelector('[data-circle-more]')!.textContent).toBe('+3')
    // Those it has been longest with.
    expect([...card().querySelectorAll('[data-circle-person]')].map((x) => x.textContent)).toEqual(['Dan', 'Eva', 'Finn', 'Gil'])
    await click(card().querySelector('[data-circle-more]')!)
    await waitFor(() => card().querySelectorAll('[data-person-row]').length === 7, 'everybody as rows')
    expect(card().textContent).toContain('9 days ago')
    expect(card().querySelector('[data-circle-open]')!.getAttribute('aria-expanded')).toBe('true')
    await click(card().querySelector('[data-circle-open]')!)
    await waitFor(() => !card().querySelector('[data-person-row]'), 'closed again')
    expect(r.container.querySelector('[data-circle=""]')!.textContent).toContain('Yusuf')
    await r.unmount()
  })

  it('lists the people of a tapped ring on a phone', async () => {
    narrow()
    await setPeopleOn(true)
    await mutate('circle', 'c1', { name: 'Family', every: 7, position: 1 })
    await mutate('circle', 'c2', { name: 'Work', every: 90, position: 2 })
    for (let i = 0; i < 9; i++) await say(`Kin ${i}`, { circle_ids: ['c1'] })
    await say('Lena', { circle_ids: ['c2'] })
    setPeopleView('orbit')
    const r = await render(<PeopleScreen />)
    const rows = () => r.container.querySelectorAll('[data-orbit-list] [data-person-row]').length
    await waitFor(() => rows() === 10, 'everybody')
    await click(at('[data-orbit-ring="months"]'))
    await waitFor(() => rows() === 1, 'the outer ring')
    await click(at('[data-orbit-more="weeks"]'))
    await waitFor(() => rows() === 9, 'the inner ring')
    await click(at('[data-orbit-ring="weeks"]'))
    await waitFor(() => rows() === 10, 'everybody again')
    await click(at('[data-orbit-circle]'))
    await click(at('[data-menu-label="Work"]'))
    await waitFor(() => rows() === 1, 'one circle')
    await r.unmount()
  })

  it('lists people by place', async () => {
    await setPeopleOn(true)
    for (const [name, lives_in] of [['Jonas', 'Berlin'], ['Marta', 'Lisbon'], ['Tom', 'lisbon']]) await say(name, { lives_in })
    setPeopleView('places')
    const r = await render(<PeopleScreen />)
    const places = () => [...r.container.querySelectorAll('[data-place]')].map((x) => x.textContent)
    await waitFor(() => places().length === 2, 'two places')
    expect(places()).toEqual(['LisbonMartaTom', 'BerlinJonas'])
    await r.unmount()
  })

  it('ties two people once, seen from both sides, and takes it away', async () => {
    await setPeopleOn(true)
    const giulia = await say('Giulia'), mum = await say('Mum')
    const r = await render(<PeopleScreen id={giulia} />)
    await waitFor(() => !!at('[data-person-extra-more]'), 'what can be added')
    await click(at('[data-person-extra-more]'))
    await click(at('[data-menu-label="New tie"]'))
    await click(at('[data-tie-person]'))
    await waitFor(() => !!at('[role="option"]'), 'who there is')
    await click(at('[role="option"]'))
    await waitFor(() => at('[data-tie-person]').textContent!.includes('Mum'), 'Mum')
    await choose('[data-tie-kind]', 'parent')
    await click(at('[data-tie-save]'))
    await waitFor(() => !!at(`[data-person-tie="${mum}"]`)?.textContent?.includes('Parent'), 'Mum is the parent')
    await r.rerender(<PeopleScreen id={mum} />)
    await waitFor(() => !!at(`[data-person-tie="${giulia}"]`)?.textContent?.includes('Child'), 'Giulia is the child')
    const [g, m] = [(await db.people.get(giulia))!, (await db.people.get(mum))!]
    await tiePeople(m, g, 'penfriend')
    await waitFor(() => !!at('[data-person-tie]')?.textContent?.includes('penfriend'), 'a word of their own')
    expect(await db.personTies.count()).toBe(1)
    await tiePeople(g, m, '')
    await waitFor(() => !at('[data-person-tie]'), 'no tie')
    await r.unmount()
  })

  it('keeps a place, finds its time zone, and offers a label used before', async () => {
    const marta = (await db.people.get(await say('Marta', { details: [{ label: 'Shoe size', value: '39' }] })))!
    const tom = (await db.people.get(await say('Tom')))!
    const r = await render(<PersonForm person={tom} people={[marta, tom]} onClose={() => {}} />)
    const place = at<HTMLInputElement>('[data-person-place]')
    await type(place, 'Lisbon, Portugal')
    await act(async () => { place.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
    expect(at<HTMLSelectElement>('[data-person-zone]').value).toBe('Europe/Lisbon')
    await click(at('[data-person-add-detail]'))
    expect(at<HTMLOptionElement>('datalist option').value).toBe('Shoe size')
    const [label, value] = document.querySelectorAll<HTMLInputElement>('[data-person-detail] input')
    await type(value, 'Flat white')
    expect(at<HTMLButtonElement>('[data-person-save]').disabled).toBe(true)
    await type(label, 'Coffee')
    at<HTMLFormElement>('form').requestSubmit()
    await waitFor(async () => !!(await db.people.get(tom.id))!.lives_in, 'saved')
    expect(await db.people.get(tom.id)).toMatchObject({ lives_in: 'Lisbon, Portugal', timezone: 'Europe/Lisbon', details: [{ label: 'Coffee', value: 'Flat white' }] })
    await r.unmount()
  })
})
