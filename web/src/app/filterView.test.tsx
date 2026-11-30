// @vitest-environment happy-dom
// Enter in the filter query moves focus to the results once the tasks arrive (the
// e2e saved-views check on a slow runner).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { key, render, type, waitFor } from '../ui/test-utils'
import { FilterView } from './FilterView'

let n = 0
beforeEach(() => {
  useDatabase(`filter-view-${Date.now()}-${n++}`)
  resetDeviceId()
})

describe('filter query Enter', () => {
  it('focuses the results once the tasks arrive', async () => {
    await createTask({ title: 'Plan sprint', priority: 1 })
    const r = await render(<FilterView />)
    const input = r.container.querySelector('input[aria-label="Filter query"]') as HTMLInputElement
    await type(input, 'p1')
    await key(input, 'Enter')
    await waitFor(() => r.container.textContent?.includes('Plan sprint') ?? false, 'the result')
    await waitFor(() => document.activeElement?.getAttribute('aria-label') === 'Filter results', 'focus on the results')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Filter results')
    await r.unmount()
  })
})
