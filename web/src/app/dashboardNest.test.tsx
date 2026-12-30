// @vitest-environment happy-dom
// Dashboard panels respect a view's "Nest subtasks" setting (GitHub issue #4082):
// matching subtasks nest under their matching parent with fold controls, while a
// subtask whose parent does not match stays top-level with its parent breadcrumb.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { createView, setPanels, updateView } from '../lib/views'
import { click, flush, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { DashboardView } from './DashboardView'
import { resetPanel } from './panel'
import { useViewData } from './useViews'

beforeEach(() => mockFetch(noPublicLinks))
afterEach(() => {
  vi.unstubAllGlobals()
  resetPanel()
})
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
})

function Board({ id }: { id: string }) {
  const data = useViewData()
  const dash = data.views.find((v) => v.id === id)
  return dash ? <DashboardView dashboard={dash} data={data} /> : null
}

const rowsIn = (name: string) => {
  const sec = document.querySelector(`section[aria-label="${name}"]`)
  return sec ? [...sec.querySelectorAll('li[data-task-id]')].map((li) => `${li.getAttribute('data-depth') ?? '0'}:${li.querySelector('[data-row-title]')?.textContent}`) : []
}

describe('Nest subtasks in dashboard panels (#4082)', () => {
  it('nests matching subtasks, shows parent breadcrumbs for unmatched parents, and folds per device', async () => {
    const trip = await createTask({ title: 'Plan trip', priority: 1 })
    await createTask({ title: 'Book flights', priority: 1, parent_id: trip })
    const garden = await createTask({ title: 'Garden', priority: 3 })
    await createTask({ title: 'Buy seeds', priority: 1, parent_id: garden })

    const nestedId = await createView({ name: 'Nested view', query: 'p1', pinned: false })
    await updateView(nestedId, { subtasks: 'nested' })
    const flatId = await createView({ name: 'Flat view', query: 'p1', pinned: false })
    const dashId = await createView({ name: 'My dashboard', kind: 'dashboard' })
    await setPanels(dashId, [nestedId, flatId])

    const r = await render(<Board id={dashId} />)
    await waitFor(() => rowsIn('Nested view').length === 3, 'nested panel loaded')

    expect(rowsIn('Nested view')).toEqual(['0:Plan trip', '1:Book flights', '0:Buy seeds'])
    expect(rowsIn('Flat view').every((s) => s.startsWith('0:'))).toBe(true)

    const nestedSec = document.querySelector('section[aria-label="Nested view"]')!
    const seedsRow = [...nestedSec.querySelectorAll('li[data-task-id]')].find((li) => li.textContent?.includes('Buy seeds'))!
    expect(seedsRow.textContent).toContain('Garden')
    const flightsRow = [...nestedSec.querySelectorAll('li[data-task-id]')].find((li) => li.textContent?.includes('Book flights'))!
    expect(flightsRow.textContent).not.toContain('Plan trip')

    const foldBtn = nestedSec.querySelector(`li[data-task-id="${trip}"] button[aria-expanded]`) as HTMLButtonElement
    await click(foldBtn)
    await waitFor(() => !rowsIn('Nested view').includes('1:Book flights'), 'subtask folded')
    expect(rowsIn('Nested view')).toEqual(['0:Plan trip', '0:Buy seeds'])

    await click(nestedSec.querySelector(`li[data-task-id="${trip}"] button[aria-expanded]`) as HTMLButtonElement)
    await waitFor(() => rowsIn('Nested view').includes('1:Book flights'), 'subtask unfolded')

    await flush()
    await r.unmount()
  })
})
