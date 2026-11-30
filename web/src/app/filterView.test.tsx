// @vitest-environment happy-dom
// Enter in the filter query moves focus to the results, also when it is pressed
// before the view has read the tasks (the e2e saved-views check on a slow runner).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { key, render, type, waitFor } from '../ui/test-utils'
import { FilterView } from './FilterView'

// The view's tasks read as not loaded until `release`, like a slow device.
const gate = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  return {
    held: true,
    listeners,
    release() { this.held = false; for (const l of [...listeners]) l() },
  }
})
vi.mock('../lib/liveTasks', async (load) => {
  const real = await load<typeof import('../lib/liveTasks')>()
  const { useSyncExternalStore } = await import('react')
  const subscribe = (fn: () => void) => { gate.listeners.add(fn); return () => { gate.listeners.delete(fn) } }
  return {
    ...real,
    useLiveTasks: () => {
      const held = useSyncExternalStore(subscribe, () => gate.held)
      const tasks = real.useLiveTasks()
      return held ? undefined : tasks
    },
  }
})

let n = 0
beforeEach(() => {
  useDatabase(`filter-view-${Date.now()}-${n++}`)
  resetDeviceId()
  gate.held = true
})

describe('filter query Enter', () => {
  it('pressed before the tasks arrive, focuses the results once they do', async () => {
    await createTask({ title: 'Plan sprint', priority: 1 })
    const r = await render(<FilterView />)
    const input = r.container.querySelector('input[aria-label="Filter query"]') as HTMLInputElement
    await type(input, 'p1')
    await key(input, 'Enter')
    expect(r.container.textContent).not.toContain('Plan sprint')
    await act(async () => gate.release())
    await waitFor(() => r.container.textContent?.includes('Plan sprint') ?? false, 'the result')
    await waitFor(() => document.activeElement?.getAttribute('aria-label') === 'Filter results', 'focus on the results')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Filter results')
    await r.unmount()
  })
})
