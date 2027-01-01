// @vitest-environment happy-dom
// The desktop side of habits-complete (tasks 2.1 to 2.3): today's progress, taking a
// check-in back from the row, the page and Today's strip, Skip this day, the year
// and Remind me in the form.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { habitReminderId } from '../../lib/habitActions'
import { occurrenceId } from '../../lib/ids'
import { completeTask, createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { click, key, render, type, waitFor } from '../../ui/test-utils'
import { resetPanel } from '../panel'
import { TaskListView } from '../TaskListView'
import { HabitFormDialog } from './HabitForm'
import { HabitPage } from './HabitPage'
import HabitsScreen from './HabitsScreen'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0)) // Wednesday 11 November 2026
  await db.delete()
  await db.open()
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); resetPanel() })

async function habit(title: string, rule: string, due: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const button = (id: string) => document.querySelector<HTMLElement>(`[data-habit-row="${id}"] [data-check-in]`)
const record = async (id: string) => db.tasks.get(occurrenceId(id, '2026-11-11'))

describe('the Habits screen', () => {
  it('reads today\'s progress, and a kept habit\'s button takes the check-in back', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    await habit('Run', 'every mon, wed, fri', '2026-11-11')
    await habit('Piano', 'every tue', '2026-11-17')
    const r = await render(<HabitsScreen />)
    const meta = () => document.querySelector('[data-page-meta]')?.textContent ?? ''
    await waitFor(() => !!button(read) && meta() === '0 of 2 today', 'the progress')
    await click(button(read)!)
    await waitFor(() => button(read)!.getAttribute('aria-pressed') === 'true' && meta() === '1 of 2 today', 'kept')
    expect(button(read)!.hasAttribute('disabled')).toBe(false)
    await click(button(read)!)
    await waitFor(async () => !!(await record(read))?.deleted_at, 'taken back')
    await waitFor(() => button(read)!.getAttribute('aria-pressed') === 'false' && meta() === '0 of 2 today', 'due again')
    expect((await db.tasks.get(read))!.due?.date).toBe('2026-11-11')
    await r.unmount()
  })

  it('offers Skip this day, but not for a target habit', async () => {
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-11')
    const gym = await habit('Gym', 'every day', '2026-11-11', { habit_target: 3, habit_period: 'week' })
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!button(run) && !!button(gym), 'the rows')
    const items = async (id: string) => {
      await click(document.querySelector<HTMLElement>(`[data-habit-row="${id}"] [aria-haspopup]`)!)
      await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
      const out = [...document.querySelectorAll('[role="menuitem"]')].map((x) => x.textContent?.trim() ?? '')
      return out
    }
    expect((await items(gym)).some((x) => x.includes('Skip this day'))).toBe(false)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await waitFor(() => !document.querySelector('[role="menu"]'), 'closed')
    const runItems = await items(run)
    const skip = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((x) => x.textContent?.includes('Skip this day'))
    expect(runItems.some((x) => x.includes('Skip this day'))).toBe(true)
    await click(skip!)
    await waitFor(async () => (await record(run))?.skipped === true, 'skipped')
    expect((await db.tasks.get(run))!.due?.date).toBe('2026-11-13')
    await r.unmount()
  })
})

describe('the habit page', () => {
  it('Done today is pressed and takes the check-in back; the year sums up the days', async () => {
    const read = await habit('Read', 'every day', '2026-11-09')
    await completeTask(read, { today: '2026-11-09' })
    await updateTask(read, { due: { date: '2026-11-11' } }) // the 10th missed
    await completeTask(read, { today: '2026-11-11' })
    const r = await render(<HabitPage id={read} />)
    const check = () => document.querySelector<HTMLElement>(`[data-habit-page] [data-check-in="${read}"]`)
    await waitFor(() => check()?.getAttribute('aria-pressed') === 'true', 'Done today')
    // Two of three scheduled days kept: the 9th and today; the 10th missed.
    const year = document.querySelector('[data-habit-year] [role="grid"]')
    expect(year?.getAttribute('aria-label')).toBe('2 of 3 scheduled days kept in the last 53 weeks')
    expect(document.querySelector('[data-habit-year] [data-day="2026-11-10"]')?.getAttribute('data-level')).toBe('1')
    expect(document.querySelector('[data-habit-year] [data-day="2026-11-11"]')?.getAttribute('data-level')).toBe('4')
    // The month in the habit's colour.
    expect(document.querySelector('[data-habit-history] [data-date="2026-11-09"]')!.className).toContain('bg-hue-solid')
    await click(check()!)
    await waitFor(async () => !!(await record(read))?.deleted_at, 'taken back')
    await waitFor(() => check()?.getAttribute('aria-pressed') === 'false', 'Check in again')
    await r.unmount()
  })

  // habit-log-options (GitHub issue #2114): today's three choices side by side, not in the menu.
  const log = () => [...document.querySelectorAll('[data-habit-page] [data-habit-log] button')].map((b) => b.textContent?.trim())
  const menu = async () => {
    await click(document.querySelector<HTMLElement>('[data-habit-page] [aria-label="Habit actions"]')!)
    await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
    const out = [...document.querySelectorAll('[role="menuitem"]')].map((x) => x.textContent?.trim() ?? '')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await waitFor(() => !document.querySelector('[role="menu"]'), 'closed')
    return out
  }

  it('puts Check in, Tiny version and Skip this day side by side, and the tiny version logs today', async () => {
    const read = await habit('Read', 'every day', '2026-11-11', { habit_tiny: 'One page' })
    const r = await render(<HabitPage id={read} />)
    await waitFor(() => log().length === 3, 'the log row')
    expect(log()).toEqual(['Check in', 'Tiny version', 'Skip'])
    expect(document.querySelector('[data-page-actions] [data-check-in]')).toBeNull()
    expect((await menu()).filter((x) => /tiny|Skip/i.test(x))).toEqual([])
    await click(document.querySelector<HTMLElement>('[data-habit-log] [data-log-tiny]')!)
    await waitFor(async () => (await record(read))?.tiny === true, 'tiny')
    expect((await record(read))!.skipped).toBe(false)
    await waitFor(() => log().join() === 'Done today', 'kept')
    await r.unmount()
  })

  it('skips today from the row, and offers no Skip for a target habit', async () => {
    const run = await habit('Run', 'every mon, wed, fri', '2026-11-11')
    const gym = await habit('Gym', 'every day', '2026-11-11', { habit_target: 3, habit_period: 'week' })
    let r = await render(<HabitPage id={gym} />)
    await waitFor(() => log().length > 0, 'Gym')
    expect(log()).toEqual(['Check in', 'Tiny version'])
    await r.unmount()
    r = await render(<HabitPage id={run} />)
    await waitFor(() => !!document.querySelector('[data-log-skip]'), 'Skip this day')
    await click(document.querySelector<HTMLElement>('[data-log-skip]')!)
    await waitFor(async () => (await record(run))?.skipped === true, 'skipped')
    expect((await db.tasks.get(run))!.due?.date).toBe('2026-11-13')
    await r.unmount()
  })
})

describe('Today\'s strip', () => {
  it('opens the board menu from a card, with the actions available for its habit', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    const gym = await habit('Gym', 'every day', '2026-11-11', { habit_target: 3, habit_period: 'week' })
    const water = await habit('Water', 'every day', '2026-11-11', { habit_amount: 8, habit_unit: 'glasses' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const card = (id: string) => document.querySelector<HTMLElement>(`[data-strip-chip="${id}"]`)
    const menuItems = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const labels = () => menuItems().map((item) => item.dataset.menuLabel)
    const open = async (id: string, selector: string) => {
      const target = card(id)!.querySelector(selector)!
      const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 100 })
      await act(async () => { target.dispatchEvent(e) })
      expect(e.defaultPrevented).toBe(true)
      await waitFor(() => menuItems().length > 0, 'card menu')
    }
    const close = async () => {
      await key(document, 'Escape')
      await waitFor(() => menuItems().length === 0, 'closed menu')
    }
    await waitFor(() => !!card(read) && !!card(gym) && !!card(water), 'habit cards')
    await open(read, '[data-strip-open]')
    expect(labels()).toEqual(['Check in', 'Log the tiny version', 'Skip this day', 'Open', 'Edit…'])
    expect(await record(read)).toBeUndefined()
    expect(document.activeElement).toBe(menuItems()[0])
    await key(document.activeElement!, ' ', { shiftKey: true })
    await waitFor(async () => (await record(read))?.tiny === true, 'tiny check-in')
    await waitFor(() => menuItems().length === 0, 'closed menu')
    await waitFor(() => card(read)?.hasAttribute('data-kept-card') === true, 'kept card')
    await open(read, '[data-strip-check]')
    expect(labels()).toEqual(['Open', 'Edit…'])
    await close()
    const gymTitle = card(gym)!.querySelector<HTMLElement>('[data-strip-open]')!
    gymTitle.focus()
    await key(gymTitle, 'F10', { shiftKey: true })
    await waitFor(() => menuItems().length > 0, 'keyboard menu')
    expect(labels()).toEqual(['Check in', 'Log the tiny version', 'Not today', 'Open', 'Edit…'])
    await close()
    expect(document.activeElement).toBe(gymTitle)
    const gymRing = card(gym)!.querySelector<HTMLElement>('[data-strip-check]')!
    gymRing.focus()
    await key(gymRing, ' ', { shiftKey: true })
    await waitFor(async () => (await record(gym))?.tiny === true, 'tiny keyboard check-in')
    await open(water, '[data-strip-check]')
    expect(labels()).toEqual(['Add 1', 'Subtract 1', 'Set amount…', 'Open', 'Edit…'])
    await click(menuItems()[2])
    await waitFor(() => !!document.querySelector('[data-habit-set-amount]'), 'set amount dialog')
    await key(document, 'Escape')
    await r.unmount()
  })

  it('a kept ring takes the check-in back', async () => {
    const read = await habit('Read', 'every day', '2026-11-11')
    await completeTask(read, { today: '2026-11-11' })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    const ring = () => document.querySelector<HTMLElement>(`[data-strip-chip="${read}"] [data-strip-check]`)
    await waitFor(() => ring()?.getAttribute('aria-pressed') === 'true', 'kept')
    await click(ring()!)
    await waitFor(async () => !!(await record(read))?.deleted_at, 'taken back')
    await r.unmount()
  })
})

describe('Remind me in the form', () => {
  it('sets the due time and the reminder in one save', async () => {
    const stretch = await habit('Stretch', 'every day', '2026-11-11')
    const task = (await db.tasks.get(stretch))!
    const r = await render(<HabitFormDialog req={{ taskId: stretch }} task={task} />)
    const field = document.querySelector<HTMLInputElement>('[data-habit-remind] input')
    expect(field).not.toBeNull()
    await type(field!, '0730')
    await key(field!, 'Enter')
    await click(document.querySelector<HTMLElement>('[data-habit-save]')!)
    await waitFor(async () => (await db.tasks.get(stretch))?.due?.time === '07:30', 'the time')
    expect(await db.reminders.get(habitReminderId(stretch))).toMatchObject({ kind: 'relative', offset_minutes: 0, task_id: stretch })
    await r.unmount()
  })
})
