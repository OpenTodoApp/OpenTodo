// @vitest-environment happy-dom
// OpenSpec change task-shows-its-people: a task linked to someone in People shows them
// on its row and on the open task's With line, and nothing while People is off.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { addTaskWith, archivePerson, createPerson, setPersonRole } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { Persons, peopleWords } from '../../lib/persons'
import { setCurrentUserId } from '../../lib/sharing'
import type { Person, PersonLink, Task } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { detailFacts } from '../surfaces/listParts'
import { taskSheetView } from '../surfaces/taskSheetView'
import { TaskRow } from '../TaskRow'
import { WithLine } from '../task-detail/WithLine'
import { ExceptThem, RowPersonsProvider } from './TaskPeople'
import { withPick } from '../signals'
import { createTask } from '../../lib/ops'

let n = 0
beforeEach(async () => {
  useDatabase(`task-people-${Date.now()}-${n++}`)
  resetDeviceId()
  await setCurrentUserId('u1')
})
const add = async (name: string) => (await db.people.get((await createPerson({ name, nickname: '', ways: [], about: '', remember: '' })).id))!
const taskTitled = async (title: string) => (await db.tasks.filter((x) => x.title === title).first())!
const row = (task: Task) => <ul><TaskRow task={task} selected={false} showProject={false} onToggle={() => {}} onOpen={() => {}} /></ul>

const person = (id: string, over: Partial<Person> = {}): Person => ({ id, name: id, _clock: {}, ...over } as Person)
const link = (person_id: string, role: string, created_at: number): PersonLink => ({ id: `${person_id}:t`, person_id, task_id: 't', role, name: '', created_at, _clock: {} } as PersonLink)

describe('Persons.with', () => {
  it('lists who the task is with, the link made last first, without whom it waits on or who is away', () => {
    const people = [person('Marta'), person('Luca'), person('Gone', { archived: true }), person('Ada', { died_on: '2026-01-01' }), person('Wait')]
    const links = [link('Marta', 'about', 1), link('Luca', 'talk', 2), link('Gone', 'about', 3), link('Ada', 'lent', 4), link('Wait', 'waiting', 5)]
    const task = { id: 't', title: 'x', waiting_on: 'Wait' } as Task
    expect(new Persons(people, links).with(task).map((p) => p.id)).toEqual(['Luca', 'Marta'])
    expect(peopleWords([person('Marta')])).toBe('Marta')
    expect(peopleWords([person('Luca'), person('Marta')])).toBe('Luca +1')
    expect(peopleWords([])).toBeNull()
  })
})

describe('A task shows its people', () => {
  it('Added from a person\'s page: the row names them and the With line opens their page', async () => {
    await setPeopleOn(true)
    await addTaskWith(await add('Marta Ferri'), 'about', 'Return the drill')
    const task = await taskTitled('Return the drill')
    const r = await render(<RowPersonsProvider>{row(task)}</RowPersonsProvider>)
    await waitFor(() => r.container.querySelector('[data-row-people]')?.textContent?.includes('Marta Ferri') ?? false, 'Marta on the row')
    expect(r.container.querySelector('[data-row-people]')!.textContent).toContain('With Marta Ferri')
    await r.unmount()

    const line = await render(<WithLine task={task} />)
    await waitFor(() => !!line.container.querySelector('[data-with-person]'), 'the With line')
    const a = line.container.querySelector<HTMLAnchorElement>('[data-with-person]')!
    expect(a.textContent).toContain('Marta Ferri')
    expect(a.getAttribute('href')).toBe(`/people/${a.dataset.withPerson}`)
    await line.unmount()
  })

  it('with one person, the With line calls or writes to them in one tap (people-circle-task-extras)', async () => {
    await setPeopleOn(true)
    const { id } = await createPerson({ name: 'Lena', nickname: '', ways: [{ kind: 'phone', label: '', value: '+49 30 555' }, { kind: 'email', label: '', value: 'lena@example.com' }], about: '', remember: '' })
    await addTaskWith((await db.people.get(id))!, 'about', 'Happy new year')
    const line = await render(<WithLine task={await taskTitled('Happy new year')} />)
    await waitFor(() => !!line.container.querySelector('[data-with-reach]'), 'call and email')
    expect([...line.container.querySelectorAll<HTMLAnchorElement>('[data-with-reach]')].map((a) => a.getAttribute('href'))).toEqual(['tel:+4930555', 'mailto:lena@example.com'])
    await line.unmount()
  })

  it('Add › With opens the picker on a task with nobody yet (#4236)', async () => {
    await setPeopleOn(true)
    const luca = await add('Luca Bianchi')
    const id = await createTask({ title: 'Plan the trip' })
    const task = (await db.tasks.get(id))!
    const r = await render(<WithLine task={task} />)
    expect(r.container.querySelector('[data-with-line]')).toBeNull()
    withPick.request(id)
    await waitFor(() => !!document.querySelector('[data-facet-editor]'), 'the picker')
    const option = () => [...document.querySelectorAll<HTMLElement>('[data-facet-editor] [role="option"]')].find((o) => o.textContent?.includes('Luca Bianchi'))
    await waitFor(() => !!option(), 'Luca in the picker')
    await click(option()!)
    await waitFor(async () => !!(await db.personLinks.filter((l) => l.person_id === luca.id && l.task_id === id && !l.deleted_at).first()), 'Luca linked')
    await r.unmount()
  })

  it('links someone else from the With line and takes them off again', async () => {
    await setPeopleOn(true)
    await addTaskWith(await add('Marta Ferri'), 'about', 'Return the drill')
    const luca = await add('Luca Bianchi')
    const task = await taskTitled('Return the drill')
    const r = await render(<WithLine task={task} />)
    await waitFor(() => !!r.container.querySelector('[data-with-pick]'), 'the add button')
    await click(r.container.querySelector<HTMLButtonElement>('[data-with-pick]')!)
    const option = () => [...document.querySelectorAll<HTMLElement>('[data-facet-editor] [role="option"]')].find((o) => o.textContent?.includes('Luca Bianchi'))
    await waitFor(() => !!document.querySelector('[data-facet-editor]'), 'the picker')
    await waitFor(() => !!option(), 'Luca in the picker')
    await click(option()!)
    await waitFor(async () => !!(await db.personLinks.filter((l) => l.person_id === luca.id && l.task_id === task.id && !l.deleted_at).first()), 'Luca linked')
    await setPersonRole(task.id, luca, null)
    await waitFor(async () => !(await db.personLinks.filter((l) => l.person_id === luca.id && !l.deleted_at).first()), 'Luca taken off')
    await r.unmount()
  })

  it("names the others on a person's own page, not them again", async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    await addTaskWith(marta, 'about', 'Dinner')
    const task = await taskTitled('Dinner')
    await setPersonRole(task.id, await add('Luca Bianchi'), 'talk')
    const r = await render(<RowPersonsProvider><ExceptThem id={marta.id}>{row(task)}</ExceptThem></RowPersonsProvider>)
    await waitFor(() => !!r.container.querySelector('[data-row-people]'), 'the row names someone')
    expect(r.container.querySelector('[data-row-people]')!.textContent).toContain('With Luca Bianchi')
    expect(r.container.querySelector('[data-row-people]')!.textContent).not.toContain('Marta')
    await r.unmount()
  })

  it('shows nobody who is archived', async () => {
    await setPeopleOn(true)
    const marta = await add('Marta Ferri')
    await addTaskWith(marta, 'about', 'Dinner')
    const task = await taskTitled('Dinner')
    await setPersonRole(task.id, await add('Luca Bianchi'), 'talk')
    await archivePerson(marta, true)
    const r = await render(<RowPersonsProvider>{row(task)}</RowPersonsProvider>)
    await waitFor(() => !!r.container.querySelector('[data-row-people]'), 'the row names someone')
    expect(r.container.querySelector('[data-row-people]')!.textContent).toContain('With Luca Bianchi')
    await r.unmount()
  })

  it('People off: no row and no task shows a person', async () => {
    await setPeopleOn(true)
    await addTaskWith(await add('Marta Ferri'), 'about', 'Return the drill')
    await setPeopleOn(false)
    const task = await taskTitled('Return the drill')
    const r = await render(<RowPersonsProvider>{row(task)}<WithLine task={task} /></RowPersonsProvider>)
    // While People is off the links are never read, so nothing can arrive later.
    await waitFor(() => !!r.container.querySelector('[data-row-title]'), 'the row')
    expect(r.container.querySelector('[data-row-people]')).toBeNull()
    expect(r.container.querySelector('[data-with-line]')).toBeNull()
    await r.unmount()
  })

  it('a native row has the people as a fact after the assignee, hidden with the assignee', () => {
    const task = { id: 't', title: 'Dinner', priority: 4, due: null } as unknown as Task
    const input = { today: '2026-12-29' } as Parameters<typeof detailFacts>[1]
    expect(detailFacts(task, input, 'Ben', 'Marta +1').map((f) => [f.kind, f.text])).toEqual([['assignee', 'Ben'], ['people', 'Marta +1']])
    expect(detailFacts(task, { ...input, hidden: ['assignee'] }, 'Ben', 'Marta').length).toBe(0)
  })

  it("the native task sheet says whom it is with", () => {
    const task = { id: 't', title: 'Dinner', priority: 4, due: null } as unknown as Task
    const rows = taskSheetView(task, { today: '2026-12-29', people: ['Marta', 'Luca'] }).rows
    expect(rows.find((x) => x.id === 'people')).toEqual({ id: 'people', label: 'With', value: 'Marta, Luca' })
    expect(taskSheetView(task, { today: '2026-12-29' }).rows.some((x) => x.id === 'people')).toBe(false)
  })
})
