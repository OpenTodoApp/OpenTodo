// @vitest-environment happy-dom
// No date at the top (GitHub issue #3264, OpenSpec change undated-first): a project page's
// Display options → More options offers No date; At the top stores "first" in the
// personal project prefs and lists the tasks without a due date above the dated ones.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setListDisplay } from '../lib/listDisplay'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { click, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => { vi.unstubAllGlobals() })
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})

const titles = () => [...document.querySelectorAll('[data-task-id] [data-row-title]')].map((e) => e.textContent)

describe('No date at the top', () => {
  it('is offered under More options and puts undated tasks first in a due-date order', async () => {
    const p = await createProject({ name: 'Home' })
    await createTask({ title: 'Late', project_id: p, due: { date: '2030-01-20' } })
    await createTask({ title: 'Someday', project_id: p })
    await createTask({ title: 'Soon', project_id: p, due: { date: '2030-01-10' } })
    await setListDisplay({ kind: 'project', id: p }, { sortBy: 'due' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => titles().join() === 'Soon,Late,Someday', 'undated last by default')

    await click(document.querySelector('[data-display-trigger]')!)
    await waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent?.includes('More options')), 'More options')
    await click([...document.querySelectorAll('button')].find((b) => b.textContent?.includes('More options'))!)
    await waitFor(() => !!document.querySelector('[data-display-undated]'), 'the option')
    const select = document.querySelector<HTMLSelectElement>('[data-display-undated]')!
    expect(select.value).toBe('last')
    await act(async () => {
      select.value = 'first'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await waitFor(async () => (await db.prefs.get(p))?.undated === 'first', 'stored for this project')
    await waitFor(() => titles().join() === 'Someday,Soon,Late', 'undated first')
    r.unmount()
  })
})
