// @vitest-environment happy-dom
// Own order within a part of the day (OpenSpec change habit-own-order): Move up and Move
// down in the menu, Alt+Up and Alt+Down, the ends of a part, Undo, and Today's pills.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { undoBatch } from '../../lib/undo'
import { bulkToast } from '../bulk/toastStore'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { habitRank } from '../../lib/habitOrder'
import { click, key, render, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import HabitsScreen from './HabitsScreen'
import { stripHabits } from './TodayStrip'
import { PhoneHabits } from '../../phone/screens/PhoneHabits'

const originalMedia = window.matchMedia
let wide = false

beforeEach(async () => {
  window.matchMedia = ((media: string) => ({ matches: wide, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  wide = false
  resetPanel()
})

async function habit(title: string, time: string | null, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: time ? { date: '2026-11-11', time } : { date: '2026-11-11' }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}

const morning = () => [...document.querySelectorAll<HTMLElement>('[data-habit-group="morning"] li[data-habit-row]')].map((x) => x.querySelector('[data-habit-title]')!.textContent)
const stored = async () => (await db.userPrefs.get(USER_PREFS_ID))?.habits_manual_order

async function menuItems(id: string) {
  await click(document.querySelector<HTMLElement>(`[data-habit-row="${id}"] [aria-haspopup]`)!)
  await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
}
async function closeMenu() {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await waitFor(() => !document.querySelector('[role="menu"]'), 'closed')
}

describe('own order of habits', () => {
  for (const board of [false, true]) {
    it(`Read before Run with Move up, and Undo (${board ? 'week board' : 'rows'})`, async () => {
      wide = board
      const run = await habit('Run', '07:00', { day_part: 'morning' })
      const read = await habit('Read', '08:00', { day_part: 'morning' })
      const r = await render(<HabitsScreen />)
      await waitFor(() => morning().length === 2, 'the rows')
      if (board) expect(document.querySelector('[data-habit-board]')).not.toBeNull()
      expect(morning()).toEqual(['Run', 'Read'])
      // Not across parts: the last one has no Move down, the first no Move up.
      const readItems = (await menuItems(read)).map((x) => x.textContent ?? '')
      expect(readItems.some((x) => x.includes('Move down'))).toBe(false)
      await closeMenu()
      await click((await menuItems(read)).find((x) => x.textContent?.includes('Move up'))!)
      await waitFor(() => morning()[0] === 'Read', 'moved')
      await waitFor(() => bulkToast()?.label === 'Order changed', 'the toast')
      const undoId = bulkToast()!.undoId!
      expect(await stored()).toEqual([read])
      // Both keep their times and part.
      expect((await db.tasks.get(run))!.due?.time).toBe('07:00')
      expect((await db.tasks.get(read))!.day_part).toBe('morning')
      const runItems = (await menuItems(run)).map((x) => x.textContent ?? '')
      expect(runItems.some((x) => x.includes('Move down'))).toBe(false)
      await closeMenu()
      // Undo restores the previous order.
      await undoBatch(undoId)
      await waitFor(() => morning()[0] === 'Run', 'undone')
      await r.unmount()
    })
  }

  it('Keyboard: Alt+Down moves the focused row one place and keeps the focus; not past the end', async () => {
    const run = await habit('Run', '07:00', { day_part: 'morning' })
    await habit('Read', '08:00', { day_part: 'morning' })
    const walk = await habit('Walk', '09:00', { day_part: 'afternoon' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => morning().length === 2, 'the rows')
    const row = () => document.querySelector<HTMLElement>(`li[data-habit-row="${run}"]`)!
    row().focus()
    await key(row(), 'ArrowDown', { altKey: true })
    await waitFor(() => morning()[1] === 'Run', 'moved down')
    await waitFor(() => document.activeElement === row(), 'focus kept')
    // Read is now first; Run is last of Morning: Alt+Down does nothing, it never reaches Afternoon.
    await key(row(), 'ArrowDown', { altKey: true })
    expect(morning()).toEqual(['Read', 'Run'])
    expect(document.querySelector(`[data-habit-group="afternoon"] [data-habit-row="${walk}"]`)).not.toBeNull()
    await r.unmount()
  })

  it('A new habit comes after the placed ones; Today follows the order', async () => {
    const run = await habit('Run', '07:00', { day_part: 'morning' })
    const read = await habit('Read', '08:00', { day_part: 'morning' })
    await db.userPrefs.put({ id: USER_PREFS_ID, habits_manual_order: [read, run] } as never)
    await habit('Stretch', '06:00', { day_part: 'morning' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => morning().length === 3, 'the rows')
    expect(morning()).toEqual(['Read', 'Run', 'Stretch'])
    await r.unmount()
    const tasks = await db.tasks.toArray()
    expect(stripHabits(tasks, '2026-11-11', undefined, habitRank([read, run])).map((x) => x.task.title)).toEqual(['Read', 'Run', 'Stretch'])
  })

  it('The phone hold sheet offers Move up and Move down', async () => {
    await habit('Run', '07:00', { day_part: 'morning' })
    const read = await habit('Read', '08:00', { day_part: 'morning' })
    const r = await render(<PhoneHabits />)
    await waitFor(() => morning().length === 2, 'the rows')
    await click((await menuItems(read)).find((x) => x.textContent?.includes('Move up'))!)
    await waitFor(() => morning()[0] === 'Read', 'moved')
    await r.unmount()
  })
})
