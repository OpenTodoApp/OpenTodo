// @vitest-environment happy-dom
// Collapse all subtasks and Expand all subtasks in a project's menu (GitHub issue #3707):
// every parent of the project's list folds or opens at once, on this device.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { createProject, createSubtask, createTask, resetDeviceId } from '../../lib/ops'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../../ui/test-utils'
import { TaskListView } from '../TaskListView'

let n = 0
beforeEach(() => {
  useDatabase(`fold-all-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  mockFetch(noPublicLinks)
})
afterEach(() => { vi.unstubAllGlobals() })

const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[data-menu-label]')].find((e) => e.getAttribute('data-menu-label') === label)
const titles = () => [...document.querySelectorAll('li[data-task-id] [data-row-title]')].map((e) => e.textContent)

async function choose(container: HTMLElement, label: string) {
  await click(container.querySelector('button[aria-label="Project menu"]')!)
  await waitFor(() => !!menuItem(label), label)
  await click(menuItem(label)!)
}

describe('Collapse all subtasks', () => {
  it('folds every parent of the project and Expand all subtasks opens them again', async () => {
    const pid = await createProject({ name: 'Picking' })
    const a = await createTask({ title: 'List 1', project_id: pid })
    await createSubtask(a, 'Bolts')
    const b = await createTask({ title: 'List 2', project_id: pid })
    await createSubtask(b, 'Nuts')
    await createTask({ title: 'Lone task', project_id: pid })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => titles().includes('Nuts'), 'the subtasks shown')
    await choose(r.container, 'Collapse all subtasks')
    await waitFor(() => !titles().includes('Bolts') && !titles().includes('Nuts'), 'every parent folded')
    expect(titles()).toEqual(expect.arrayContaining(['List 1', 'List 2', 'Lone task']))
    await choose(r.container, 'Expand all subtasks')
    await waitFor(() => titles().includes('Bolts') && titles().includes('Nuts'), 'every parent open')
    expect(await db.tasks.count()).toBe(5)
    await r.unmount()
  })

  it('is not offered in a project without subtasks', async () => {
    const pid = await createProject({ name: 'Flat' })
    await createTask({ title: 'Only', project_id: pid })
    const r = await render(<TaskListView route={{ view: 'project', id: pid }} />)
    await waitFor(() => titles().includes('Only'), 'the list')
    await click(r.container.querySelector('button[aria-label="Project menu"]')!)
    await waitFor(() => !!menuItem('Print…'), 'the menu')
    expect(menuItem('Collapse all subtasks')).toBeUndefined()
    await r.unmount()
  })
})
