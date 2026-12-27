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
function Probe({ route = TODAY }: { route?: Route }) {
  seen = useQuickAddSheet(route)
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

  // GitHub issue 2808: the app opens `/?add=` at its root, then the launch opens the start view.
  it('stays open when the launch opens the start view under it', async () => {
    history.replaceState(null, '', '/?add=')
    const root: Route = { view: 'inbox' }
    const r = await render(<Probe route={root} />)
    await waitFor(() => !!seen?.open, 'the sheet opened by the address')
    history.replaceState({ startViewLaunch: true }, '', '/today')
    await r.rerender(<Probe route={TODAY} />)
    expect(seen!.open).toBe(true)
    history.pushState(null, '', '/upcoming')
    await r.rerender(<Probe route={{ view: 'upcoming' }} />)
    expect(seen!.open).toBe(false)
  })
})

// quick-add-start D3: a typed start without a due date takes no date from the view.
describe('a start typed in Today', () => {
  it('starts on its own day, with no due date from Today', () => {
    expect(withListDefaults({ title: 'Essay', start: '2026-10-19' }, TODAY)).toMatchObject({ start: '2026-10-19', due: null })
    expect(withListDefaults({ title: 'Essay', start: '2026-10-19', due: { date: '2026-10-23' } }, TODAY).due).toEqual({ date: '2026-10-23' })
    expect(withListDefaults({ title: 'Essay', start: 'someday' }, TODAY).due).toBeTruthy()
  })
})

// The sheet's chip of Today's day removed: the task takes no date from Today; a typed one still counts.
describe('undated in Today', () => {
  it('takes no due date from Today, and keeps a typed one', () => {
    expect(withListDefaults({ title: 'Call Anna' }, TODAY, undefined, undefined, true).due).toBeNull()
    expect(withListDefaults({ title: 'Call Anna', due: { date: '2026-10-23' } }, TODAY, undefined, undefined, true).due).toEqual({ date: '2026-10-23' })
  })
})
