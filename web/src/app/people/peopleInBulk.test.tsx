// @vitest-environment happy-dom
// Several people at once, the first circles after an import and the keys of the list (OpenSpec
// change people-in-bulk).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { mutate, resetDeviceId } from '../../lib/ops'
import { createPerson, importPeople } from '../../lib/personActions'
import { archivePeople, setAllInCircle, setAllRhythm } from '../../lib/personBulk'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { setCurrentUserId } from '../../lib/sharing'
import { logicalToday } from '../../lib/dates'
import type { Person } from '../../lib/types'
import { undoBatch } from '../../lib/undo'
import { click, render, waitFor } from '../../ui/test-utils'
import { useShortcutDispatcher } from '../shortcuts'
import { FirstCircles } from './FirstCircles'
import PeopleScreen from './PeopleScreen'
import { setPeopleView } from './peopleViewStore'
import { usePeopleModel, useTouch } from './usePeopleModel'

let n = 0
beforeEach(async () => {
  setPeopleView('all')
  useDatabase(`people-bulk-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
  await setPeopleOn(true)
  await mutate('circle', 'family', { name: 'Family', every: 14, position: 1 })
  await mutate('circle', 'work', { name: 'Work', every: 0, position: 2 })
})
const input = (name: string) => ({ name, nickname: '', ways: [], about: '', remember: '' })
const add = async (name: string) => (await db.people.get((await createPerson(input(name))).id))!
const again = async (people: readonly Person[]) => (await db.people.bulkGet(people.map((p) => p.id))) as Person[]
const row = (id: string) => document.querySelector<HTMLElement>(`[data-person-row="${id}"]`)!
const press = (key: string, o: KeyboardEventInit = {}) => act(async () => { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o })) })
const ticked = () => document.querySelectorAll('[data-ticked]').length

function Screen() {
  useShortcutDispatcher()
  return <PeopleScreen />
}

describe('the same change to several people', () => {
  it('puts them in a circle beside the ones they have, and one Undo takes it back', async () => {
    const people = [await add('Ada'), await add('Bea')]
    await mutate('person', people[0].id, { circle_ids: ['work'] })
    const r = await setAllInCircle(await again(people), (await db.circles.get('family'))!, true)
    expect((await again(people)).map((p) => p.circle_ids)).toEqual([['work', 'family'], ['family']])
    expect(r.label).toBe('Family · 2 people updated')
    await undoBatch(r.entry!.id)
    expect((await again(people)).map((p) => p.circle_ids ?? [])).toEqual([['work'], []])
  })

  it('gives them a rhythm, archives them, and leaves alone who is so already', async () => {
    const people = [await add('Ada'), await add('Bea')]
    expect((await setAllRhythm(people, 7)).label).toBe('2 people updated')
    expect((await setAllRhythm(await again(people), 7)).entry).toBeNull()
    expect((await archivePeople(await again(people))).label).toBe('2 people archived')
    expect((await again(people)).map((p) => [p.every, p.archived])).toEqual([[7, true], [7, true]])
  })
})

describe('Everyone', () => {
  it('selects from the menu, a tap ticks, also a pinned face, and the bar puts them in a circle', async () => {
    const people = [await add('Ada'), await add('Bea'), await add('Cleo')]
    await mutate('person', people[2].id, { pinned: true })
    const face = () => document.querySelector<HTMLElement>(`[data-pinned-person="${people[2].id}"]`)
    const r = await render(<Screen />)
    await waitFor(() => !!row(people[0].id) && !!face(), 'the list and the pinned')
    await click(document.querySelector<HTMLElement>('[data-people-page] header button[aria-haspopup="menu"]')!)
    await click(document.querySelector<HTMLElement>('[data-people-select]')!)
    await click(row(people[0].id))
    await click(face()!)
    expect(document.querySelector('[data-selection-bar]')!.textContent).toContain('2 selected')
    await click(document.querySelector<HTMLElement>('[data-bulk-circle]')!)
    await click(document.querySelector<HTMLElement>('[data-menu-label="Family"]')!)
    await waitFor(async () => (await again(people)).filter((p) => p.circle_ids?.includes('family')).length === 2, 'the circle')
    expect((await again(people))[1].circle_ids ?? []).toEqual([])
    await waitFor(() => ticked() === 0 && !!document.querySelector('[data-selection-bar]'), 'ready for the next')
    await click(document.querySelector<HTMLElement>('[data-select-done]')!)
    expect(document.querySelector('[data-selection-bar]')).toBeNull()
    await r.unmount()
  })

  it('moves with j, k and the arrows, says in touch with c and ticks with x', async () => {
    const people = [await add('Ada'), await add('Bea'), await add('Cleo')]
    const r = await render(<Screen />)
    await waitFor(() => !!row(people[0].id), 'the list')
    await press('j')
    expect(document.activeElement).toBe(row(people[0].id))
    await press('ArrowDown')
    await press('j')
    await press('k')
    expect(document.activeElement).toBe(row(people[1].id))
    await press('c')
    await waitFor(async () => (await again(people))[1].heard_on === logicalToday(), 'in touch')
    await press('x')
    await press('ArrowDown', { shiftKey: true })
    expect(ticked()).toBe(2)
    expect(document.activeElement).toBe(row(people[2].id))
    await press('Escape')
    expect(ticked()).toBe(0)
    await r.unmount()
  })
})

describe('after an import', () => {
  function Flow({ ids, onClose }: { ids: readonly string[]; onClose: (changed: boolean) => void }) {
    const model = usePeopleModel()
    const today = logicalToday()
    const touch = useTouch(model.persons, today)
    return model.loaded && touch ? <FirstCircles ids={ids} people={model.people} around={{ circles: touch.circles, open: model.open, today }} onClose={onClose} /> : null
  }
  const button = (words: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === words)!
  const asked = () => document.querySelector('[data-first-person]')?.textContent

  it('asks about one person at a time, and a second thought replaces the first', async () => {
    const { added } = await importPeople([input('Ada'), input('Bea')])
    let closed: boolean | undefined
    const r = await render(<Flow ids={added} onClose={(c) => { closed = c }} />)
    await waitFor(() => asked() === 'Ada', 'the first')
    await click(document.querySelector<HTMLElement>('[data-first-circle="family"]')!)
    await waitFor(async () => (await db.people.get(added[0]))!.circle_ids?.join() === 'family', 'Ada in Family')
    expect(asked()).toBe('Bea')
    await click(button('Back'))
    await waitFor(() => document.querySelector('[data-first-circle="family"]')?.getAttribute('aria-pressed') === 'true', 'Ada again')
    await click(document.querySelector<HTMLElement>('[data-first-circle="work"]')!)
    await waitFor(async () => (await db.people.get(added[0]))!.circle_ids?.join() === 'work', 'Ada in Work instead')
    await click(button('Skip'))
    expect(closed).toBe(true)
    expect((await db.people.get(added[1]))!.circle_ids ?? []).toEqual([])
    await r.unmount()
  })
})
