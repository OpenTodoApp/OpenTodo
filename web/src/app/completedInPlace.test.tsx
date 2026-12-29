// @vitest-environment happy-dom
// Completed tasks kept in place (OpenSpec change completed-in-place): with Show completed
// tasks and Keep completed tasks in place on, a project list shows its completed tasks
// under their parent and in their section, by position, instead of in the Completed group,
// and so do its sub-projects open in place.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createProject, createTask, resetDeviceId, setTaskCompleted } from '../lib/ops'
import { createSection } from '../lib/sections'
import { setListDisplay } from '../lib/listDisplay'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const group = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-completed-group]')
const rows = (c: ParentNode) => [...c.querySelectorAll<HTMLElement>('[data-task-id]')]
const titles = (c: ParentNode) => rows(c).map((el) => el.textContent?.match(/Abrechnung 2025|\d\d\/\d{4}|Mow|Weed|Paint/)?.[0])

/** "Abrechnung 2025" with its four monthly subtasks, all completed, and the open "02/2026". */
async function billing() {
  const pid = await createProject({ name: 'Finanzen' })
  const parent = await createTask({ title: 'Abrechnung 2025', project_id: pid })
  const months: string[] = []
  for (const m of ['12/2025', '11/2025', '10/2025', '09/2025']) months.push(await createTask({ title: m, project_id: pid, parent_id: parent }))
  await createTask({ title: '02/2026', project_id: pid })
  // Completed in another order than their position: 10/2025 last.
  for (const id of [months[0], months[1], months[3], months[2], parent]) await setTaskCompleted(id, true)
  return { pid, parent, months }
}

describe('completed tasks in place', () => {
  it('is off by default: Show completed tasks keeps its Completed group', async () => {
    const { pid } = await billing()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => group(r.container) !== null, 'the Completed group')
    expect(titles(r.container)).toEqual(['02/2026'])
    await r.unmount()
  })

  it('keeps completed subtasks under their completed parent, by position, struck through, with no Completed group', async () => {
    const { pid, parent } = await billing()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    await setListDisplay({ kind: 'project', id: pid }, { completedInPlace: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => rows(r.container).length === 6, 'every task')
    expect(group(r.container)).toBeNull()
    expect(titles(r.container)).toEqual(['Abrechnung 2025', '12/2025', '11/2025', '10/2025', '09/2025', '02/2026'])
    const depth = (i: number) => rows(r.container)[i].querySelector('[data-depth]')?.getAttribute('data-depth') ?? rows(r.container)[i].getAttribute('data-depth')
    expect(depth(0)).toBe('0')
    expect(depth(1)).toBe('1')
    expect(r.container.querySelector(`[data-task-id="${parent}"] .line-through`)).not.toBeNull()
    await r.unmount()
  })

  it('does nothing while Show completed tasks is off', async () => {
    const { pid } = await billing()
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: false, completedInPlace: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => r.container.textContent!.includes('02/2026'))
    expect(titles(r.container)).toEqual(['02/2026'])
    await r.unmount()
  })

  it('keeps a completed task in its section, without the section\'s "n completed"', async () => {
    const pid = await createProject({ name: 'Home' })
    const garden = await createSection(pid, 'Garden')
    await createTask({ title: 'Mow', project_id: pid, section_id: garden })
    const weed = await createTask({ title: 'Weed', project_id: pid, section_id: garden })
    await createTask({ title: 'Paint', project_id: pid })
    await setTaskCompleted(weed, true)
    await setListDisplay({ kind: 'project', id: pid }, { showCompleted: true })
    await setListDisplay({ kind: 'project', id: pid }, { completedInPlace: true })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => rows(r.container).length === 3, 'every task')
    const section = [...r.container.querySelectorAll<HTMLElement>('[data-group-header]')].find((h) => h.textContent?.includes('Garden'))!
    expect(section.textContent).not.toMatch(/completed/i)
    expect(titles(r.container)).toEqual(['Paint', 'Mow', 'Weed'])
    await r.unmount()
  })

  it('shows a sub-project\'s completed tasks in place when it is opened in the list', async () => {
    const home = await createProject({ name: 'Home' })
    const garden = await createProject({ name: 'Garden', parent_id: home })
    await createTask({ title: 'Paint', project_id: home })
    await createTask({ title: 'Mow', project_id: garden })
    const weed = await createTask({ title: 'Weed', project_id: garden })
    await setTaskCompleted(weed, true)
    await setListDisplay({ kind: 'project', id: home }, { showCompleted: true })
    await setListDisplay({ kind: 'project', id: home }, { completedInPlace: true })
    const r = await render(<TaskListView route={{ view: 'project', id: home }} />)
    const toggle = () => document.querySelector<HTMLElement>(`[data-sub-project-row="${garden}"] [data-sub-project-toggle]`)
    await waitFor(() => !!toggle(), 'the Garden arrow')
    await click(toggle()!)
    const block = () => document.querySelector<HTMLElement>(`[data-sub-project-block="${garden}"]`)
    await waitFor(() => !!block()?.querySelector(`[data-task-id="${weed}"]`), 'Weed in Garden')
    expect(titles(block()!)).toEqual(['Mow', 'Weed'])
    await r.unmount()
  })
})
