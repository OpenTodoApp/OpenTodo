// @vitest-environment happy-dom
// Quick add opened from outside the app (GitHub issue 2636): the app icon's Add
// task and the quick-add widget open `/?add=`; the task lands in the Inbox with
// no date, whatever page the app opened on. An opening inside the app keeps the
// page's defaults (Today's date in Today).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { render, waitFor } from '../ui/test-utils'
import { requestQuickAddSheet, useQuickAddSheet, withListDefaults } from './QuickAddSheet'
import type { Route } from './router'

const TODAY: Route = { view: 'today' }
let seen: ReturnType<typeof useQuickAddSheet> | null = null
function Probe() {
  seen = useQuickAddSheet(TODAY)
  return null
}

afterEach(() => {
  seen = null
  history.replaceState(null, '', '/')
})

describe('quick add opened from outside the app', () => {
  it('takes the Inbox defaults, not Today\'s date', async () => {
    history.replaceState(null, '', '/?add=')
    await render(<Probe />)
    await waitFor(() => !!seen?.open, 'the sheet opened by the address')
    expect(seen!.defaultsRoute).toEqual({ view: 'inbox' })
    const task = withListDefaults({ title: 'Call the plumber' }, seen!.defaultsRoute)
    expect(task.due ?? null).toBeNull()
    expect(task.project_id ?? null).toBeNull()
    expect(location.search).toBe('')
  })

  it('keeps the page\'s defaults when opened inside the app', async () => {
    await render(<Probe />)
    await act(async () => { requestQuickAddSheet() })
    await waitFor(() => !!seen?.open, 'the sheet')
    expect(seen!.defaultsRoute).toBe(TODAY)
    expect(withListDefaults({ title: 'Call the plumber' }, seen!.defaultsRoute).due).toBeTruthy()
  })
})
