// @vitest-environment happy-dom
// Zoom the Day and Week grid (OpenSpec change grid-zoom): Ctrl/⌘ + scroll over the
// grid, a two-finger pinch, and Zoom in / Zoom out in the ⋯ menu make an hour taller
// or shorter within bounds, and the height is kept on this device.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GRID_PREFS_META_KEY, MAX_HOUR_PX } from '../lib/calendar'
import { db, getMeta, setMeta } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { resetPanel } from './panel'

const DATE = '2026-10-14'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetPanel()
})

/** The height of an hour as the grid draws it: where the 1 o'clock label sits. */
const hourPx = (root: ParentNode) => parseFloat(root.querySelectorAll<HTMLElement>('[data-hour-label]')[1].style.top)
/** A wheel event with its modifier keys (happy-dom's WheelEvent leaves them out). */
function wheel(deltaY: number, keys: { ctrlKey?: boolean; metaKey?: boolean } = {}): WheelEvent {
  const e = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true })
  Object.defineProperties(e, { ctrlKey: { value: !!keys.ctrlKey }, metaKey: { value: !!keys.metaKey } })
  return e
}
const stored = async () => ((await getMeta<{ hourHeight?: number } | null>(GRID_PREFS_META_KEY, null)) ?? {}).hourHeight

describe('zooming the time grid', () => {
  it('Ctrl + scroll over the grid makes hours taller, and the height is kept on this device', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelectorAll('[data-hour-label]').length > 1, 'the grid')
    expect(hourPx(r.container)).toBe(48)
    const scroller = r.container.querySelector<HTMLElement>('[data-calendar-scroller]')!
    // A plain scroll scrolls.
    const plain = wheel(-100)
    await act(async () => { scroller.dispatchEvent(plain) })
    expect(plain.defaultPrevented).toBe(false)
    expect(hourPx(r.container)).toBe(48)
    const zoom = wheel(-100, { ctrlKey: true })
    await act(async () => { scroller.dispatchEvent(zoom) })
    expect(zoom.defaultPrevented).toBe(true)
    expect(hourPx(r.container)).toBeGreaterThan(48)
    await waitFor(async () => ((await stored()) ?? 0) > 48, 'the height saved')
    await r.unmount()
  })

  it('keeps the zoom within bounds, and reads a stored height', async () => {
    await setMeta(GRID_PREFS_META_KEY, { hourHeight: 180 })
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => r.container.querySelectorAll('[data-hour-label]').length > 1 && hourPx(r.container) === 180, 'the stored height')
    const scroller = r.container.querySelector<HTMLElement>('[data-calendar-scroller]')!
    for (let i = 0; i < 4; i++) await act(async () => { scroller.dispatchEvent(wheel(-100, { metaKey: true })) })
    expect(hourPx(r.container)).toBe(MAX_HOUR_PX)
    await r.unmount()
  })

  it('Zoom in and Zoom out in the ⋯ menu, without a gesture', async () => {
    const r = await render(<CalendarView mode="day" date={DATE} />)
    await waitFor(() => !!r.container.querySelector('[data-page-header] button[aria-label="More actions"]') && r.container.querySelectorAll('[data-hour-label]').length > 1, 'the page header')
    await click(r.container.querySelector('[data-page-header] button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-grid-zoom="in"]'), 'the menu')
    await click(document.querySelector<HTMLElement>('[data-grid-zoom="in"]')!)
    expect(hourPx(r.container)).toBe(60)
    // The menu stays open to press again.
    await click(document.querySelector<HTMLElement>('[data-grid-zoom="out"]')!)
    expect(hourPx(r.container)).toBe(48)
    await r.unmount()
  })
})
