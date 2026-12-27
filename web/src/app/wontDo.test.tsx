// @vitest-environment happy-dom
// Won't do (OpenSpec change wont-do, tasks 1.2 and 1.3): offered in the row menu while a
// task is open, listed among completed tasks faint, without a strike, with a dash.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyBulk, readTicked } from '../lib/bulk'
import { useDatabase } from '../lib/db'
import { membershipMap } from '../lib/sharing'
import { createTask, resetDeviceId } from '../lib/ops'
import { resetModuleState } from '../lib/moduleState'
import { isWontDo, listedClosed } from '../lib/wontDo'
import { mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { bulkMenuGroups } from './bulk/BulkActions'
import { TaskListView } from './TaskListView'

let n = 0
beforeEach(() => {
  mockFetch(noPublicLinks)
  useDatabase(`wont-do-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
  resetModuleState()
})
afterEach(() => { vi.unstubAllGlobals() })

const noop = () => {}
const menuIds = async (ids: string[]) => {
  const { tasks } = await readTicked(ids)
  const groups = bulkMenuGroups(ids, { tasks, labels: [], memberships: await membershipMap(), sections: [], projects: [] } as never, { review: noop, pickDate: noop })
  return groups.flatMap((g) => g.items.map((i) => i.id))
}

describe("won't do", () => {
  it('is offered next to Complete for an open task, not for a closed one', async () => {
    const id = await createTask({ title: 'Repaint the fence' })
    expect(await menuIds([id])).toEqual(expect.arrayContaining(['complete', 'wont-do']))
    await applyBulk([id], { kind: 'wont-do' })
    expect(await menuIds([id])).not.toContain('wont-do')
  })

  it('tells a won\'t-do task from a skipped occurrence record', () => {
    expect(isWontDo({ completed_at: 1, skipped: true, series_id: null })).toBe(true)
    expect(listedClosed({ completed_at: 1, skipped: true, series_id: 's' })).toBe(false)
    expect(listedClosed({ completed_at: 1, skipped: false, series_id: 's' })).toBe(true)
  })

  it('is listed in Completed, faint without a strike, with a dash and its name', async () => {
    const id = await createTask({ title: 'Repaint the fence' })
    await applyBulk([id], { kind: 'wont-do' })
    const r = await render(<TaskListView route={{ view: 'completed' }} />)
    await waitFor(() => !!r.container.querySelector(`[data-task-id="${id}"]`), 'the row in Completed')
    const row = r.container.querySelector(`[data-task-id="${id}"]`)!
    expect(row.querySelector('.line-through')).toBeNull()
    expect(row.textContent).toContain("Won't do")
    await r.unmount()
  })
})
