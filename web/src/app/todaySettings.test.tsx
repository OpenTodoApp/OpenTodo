// @vitest-environment happy-dom
// Settings → Today (OpenSpec change settings-see-and-try): the page's rows and the
// sample Today beside them, which follows the synced choices as they change.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDatabase } from '../lib/db'
import { setTodayLimit } from '../lib/closedListPrefs'
import { setDayParts } from '../lib/dayParts'
import { resetDeviceId } from '../lib/ops'
import { render, waitFor } from '../ui/test-utils'
import { TodaySettingsPage } from './TodaySettings'

let n = 0
beforeEach(() => {
  useDatabase(`today-settings-${Date.now()}-${n++}`)
  resetDeviceId()
})

describe('Settings → Today', () => {
  it('holds the start view, briefing, day parts, Today limit and daily focus, labels only', async () => {
    const r = await render(<TodaySettingsPage />)
    await waitFor(() => !!r.container.querySelector('#daily-focus'), 'the rows')
    for (const id of ['start-view', 'briefing-show', 'day-parts', 'today-limit', 'today-done', 'daily-focus']) expect(r.container.querySelector(`#${id}`), id).toBeTruthy()
    expect(r.container.textContent).not.toContain('The rest wait for a slot')
    expect(r.container.querySelector('#start-view')?.textContent).toContain('This device')
    await r.unmount()
  })

  it('the sample Today follows the limit and day parts', async () => {
    const r = await render(<TodaySettingsPage />)
    const preview = () => r.container.querySelector('[data-settings-preview="today"]')!
    await waitFor(() => !!preview(), 'the preview')
    expect(preview().getAttribute('aria-hidden')).toBe('true')
    expect(preview().querySelector('[data-preview-line="waiting"]')).toBeNull()
    expect(preview().querySelector('[data-preview-part]')).toBeNull()
    await setTodayLimit(3)
    await waitFor(() => !!preview().querySelector('[data-preview-line="waiting"]'), 'the waiting line')
    expect(preview().querySelectorAll('[data-task-id]')).toHaveLength(3)
    await setDayParts(true)
    await waitFor(() => !!preview().querySelector('[data-preview-part]'), 'the afternoon heading')
    await r.unmount()
  })
})
