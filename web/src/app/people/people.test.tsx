// @vitest-environment happy-dom
// OpenSpec change people: All people, a person's page, and the switch.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { addTaskWith, createPerson } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { setCurrentUserId } from '../../lib/sharing'
import { click, render, type, waitFor } from '../../ui/test-utils'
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

  it('says when the person is gone', async () => {
    await setPeopleOn(true)
    const r = await render(<PeopleScreen id="nobody" />)
    await waitFor(() => !!r.container.querySelector('[data-person-missing]'), 'missing')
    await r.unmount()
  })
})
