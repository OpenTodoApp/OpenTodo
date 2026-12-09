// @vitest-environment happy-dom
// Completed tasks on Today (OpenSpec change today-show-completed, GitHub issue 2163):
// the display option shows and hides the Done today group, stored as the Done today
// preference and cleared by Reset; the group lists every task completed during the
// logical today (the day start included), a recurring task by its completed
// occurrence; and completed tasks never count in Today's counts.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { setDateTime, setDayStart } from '../lib/dates'
import { setMethodMode } from '../lib/method/mode'
import { createTask, mutate, resetDeviceId, setTaskCompleted } from '../lib/ops'
import { todayCount } from '../lib/appBadge'
import { sidebarCounts } from '../lib/sidebarCounts'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, mockFetch, noPublicLinks, render, visibleText, waitFor } from '../ui/test-utils'
import { resetCollapsedGroups } from './collapsedGroups'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'

const TODAY = '2026-10-30'
let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 30, 12, 0))
  useDatabase(`today-show-completed-${Date.now()}-${n++}`)
  resetDeviceId()
  mockFetch(noPublicLinks)
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  try { localStorage.clear() } catch { /* ignore */ }
  resetCollapsedGroups()
})
const mounted: { unmount: () => Promise<void> }[] = []
afterEach(async () => {
  for (const r of mounted.splice(0)) await r.unmount()
  vi.useRealTimers()
  setDayStart(0)
  resetPanel()
  resetCollapsedGroups()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

const group = (key: string) => document.querySelector<HTMLElement>(`[data-group="${key}"]`)
const titlesIn = (key: string) => [...(group(key)?.querySelectorAll<HTMLElement>('[data-task-id] [data-row-title]') ?? [])].map((e) => e.textContent?.trim())
const row = (title: string) => [...document.querySelectorAll<HTMLElement>('[data-task-id]')].find((r) => r.querySelector('[data-row-title]')?.textContent?.trim() === title)
const panel = () => document.querySelector('[data-display-panel]')
const completedSelect = () => panel()?.querySelector<HTMLSelectElement>('select[aria-label="Completed tasks"]') ?? null
const prefs = async () => ((await db.userPrefs.get(USER_PREFS_ID)) ?? {}) as unknown as Record<string, unknown>

async function show(view: 'today' | 'upcoming' | 'inbox') {
  const r = await render(<TaskListView route={{ view }} />)
  mounted.push(r)
  return r
}
async function openPanel() {
  await waitFor(() => !!document.querySelector('[data-display-trigger]'), 'the display button')
  await click(document.querySelector('[data-display-trigger]')!)
  await waitFor(() => !!panel(), 'the panel')
}
async function choose(select: HTMLSelectElement, value: string) {
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
async function openDone() {
  await waitFor(() => !!group('done'), 'Done today')
  await click(group('done')!.querySelector('button[aria-expanded]')!)
  await waitFor(() => titlesIn('done').length > 0, 'Done today open')
}

describe('the display option', () => {
  it('Simple lists: Completed tasks reads Hide; Show writes the Done today preference, lists the group, and Reset clears it', async () => {
    const done = await createTask({ title: 'Wrote the report', due: { date: TODAY } })
    await setTaskCompleted(done, true)
    await createTask({ title: 'Open thing', due: { date: TODAY } })
    await show('today')
    await waitFor(() => !!row('Open thing'), 'rows')
    expect(group('done')).toBeNull()
    await openPanel()
    expect(completedSelect()!.value).toBe('hide')
    expect([...completedSelect()!.options].map((o) => o.textContent)).toEqual(['Hide', 'Show'])
    expect(panel()!.querySelector('[data-display-reset]')).toBeNull()

    await choose(completedSelect()!, 'show')
    await waitFor(() => !!group('done'), 'Done today shown')
    expect(visibleText(group('done')!.querySelector('[data-group-count]')!)).toBe('1')
    expect((await prefs()).today_done).toBe('shown')
    const writes = (await db.outbox.toArray()).filter((o) => o.entity === 'user_prefs')
    expect(writes.map((o) => o.field)).toEqual(['today_done'])

    await waitFor(() => !!panel()!.querySelector('[data-display-reset]'), 'Reset offered')
    await click(panel()!.querySelector('[data-display-reset]')!)
    await waitFor(() => !group('done'), 'back to the mode\'s default')
    expect((await prefs()).today_done).toBe('')
    expect(completedSelect()!.value).toBe('hide')
  })

  it('the method modes read Show by default; Hide removes the group', async () => {
    await setMethodMode('companion')
    const done = await createTask({ title: 'Paid the bill', due: { date: TODAY } })
    await setTaskCompleted(done, true)
    await show('today')
    await waitFor(() => !!group('done'), 'Done today')
    await openPanel()
    expect(completedSelect()!.value).toBe('show')
    await choose(completedSelect()!, 'hide')
    await waitFor(() => !group('done'), 'hidden')
    expect((await prefs()).today_done).toBe('hidden')
  })

  it('a stored choice equal to the mode\'s default offers no Reset; one that differs does', async () => {
    await setMethodMode('first')
    await mutate('user_prefs', USER_PREFS_ID, { today_done: 'shown' })
    await createTask({ title: 'Open thing', due: { date: TODAY } })
    await show('today')
    await waitFor(() => !!row('Open thing'), 'rows')
    await openPanel()
    expect(completedSelect()!.value).toBe('show')
    expect(panel()!.querySelector('[data-display-reset]')).toBeNull()
    await choose(completedSelect()!, 'hide')
    await waitFor(() => !!panel()!.querySelector('[data-display-reset]'), 'Reset offered')
    // Back in Simple lists, the stored Hide is the default again: no Reset, and the Settings choice is kept.
    await setMethodMode('lists')
    await waitFor(() => !panel()!.querySelector('[data-display-reset]'), 'Reset gone')
    expect((await prefs()).today_done).toBe('hidden')
  })

  it('Upcoming and the Inbox offer no Completed tasks', async () => {
    await createTask({ title: 'Tomorrow', due: { date: '2026-10-31' } })
    await show('upcoming')
    await openPanel()
    expect(completedSelect()).toBeNull()
    for (const r of mounted.splice(0)) await r.unmount()
    await show('inbox')
    await openPanel()
    expect(completedSelect()).toBeNull()
  })
})

describe('which completed tasks are listed', () => {
  it('every task completed during the logical today, whatever its date, newest first; not yesterday\'s, not a skipped occurrence', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { today_done: 'shown' })
    const late = await createTask({ title: 'Overdue', due: { date: '2026-10-28' } })
    const dueToday = await createTask({ title: 'Due today', due: { date: TODAY } })
    const undated = await createTask({ title: 'No date' })
    const ahead = await createTask({ title: 'Due next week', due: { date: '2026-11-06' } })
    for (const id of [late, dueToday, undated, ahead]) {
      await setTaskCompleted(id, true)
      vi.setSystemTime(new Date(Date.now() + 60_000))
    }
    const old = await createTask({ title: 'Yesterday', due: { date: '2026-10-29' } })
    await mutate('task', old, { completed_at: new Date(2026, 9, 29, 12).getTime() })
    const skipped = await createTask({ title: 'Skipped', due: { date: TODAY } })
    await mutate('task', skipped, { completed_at: Date.now(), skipped: true })
    await show('today')
    await openDone()
    expect(titlesIn('done')).toEqual(['Due next week', 'No date', 'Due today', 'Overdue'])
  })

  it('follows the day start: before 04:00 the logical today is still yesterday', async () => {
    setDayStart(240)
    vi.setSystemTime(new Date(2026, 9, 30, 2, 0))
    await mutate('user_prefs', USER_PREFS_ID, { today_done: 'shown' })
    const lateNight = await createTask({ title: 'At 01:00' })
    await mutate('task', lateNight, { completed_at: new Date(2026, 9, 30, 1, 0).getTime() })
    const evening = await createTask({ title: 'Yesterday evening' })
    await mutate('task', evening, { completed_at: new Date(2026, 9, 29, 21, 0).getTime() })
    const dayBefore = await createTask({ title: 'At 03:00 the day before' })
    await mutate('task', dayBefore, { completed_at: new Date(2026, 9, 29, 3, 0).getTime() })
    await show('today')
    await openDone()
    expect(titlesIn('done')).toEqual(['At 01:00', 'Yesterday evening'])
  })

  it('a recurring task is listed by its completed occurrence; the series moves on and stays out of Today', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { today_done: 'shown' })
    const series = await createTask({ title: 'Water the plants', recurrence: 'every day', due: { date: TODAY } })
    await setTaskCompleted(series, true)
    await show('today')
    await openDone()
    expect(titlesIn('done')).toEqual(['Water the plants'])
    const listed = group('done')!.querySelector<HTMLElement>('[data-task-id]')!.getAttribute('data-task-id')
    expect(listed).not.toBe(series)
    expect((await db.tasks.get(listed!))?.series_id).toBe(series)
    expect((await db.tasks.get(series))?.due?.date).toBe('2026-10-31')
    expect([...document.querySelectorAll('[data-task-id]')].filter((r) => !r.closest('[data-group="done"]')).length).toBe(0)
  })
})

describe('counts', () => {
  it('completed tasks shown on Today count nowhere: not the sidebar, not the badge', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { today_done: 'shown' })
    const done = await createTask({ title: 'Done thing', due: { date: TODAY } })
    await setTaskCompleted(done, true)
    await createTask({ title: 'Open thing', due: { date: TODAY } })
    await createTask({ title: 'Late thing', due: { date: '2026-10-29' } })
    await show('today')
    await waitFor(() => !!group('done') && !!row('Open thing'), 'rows')
    expect(visibleText(group('done')!.querySelector('[data-group-count]')!)).toBe('1')
    const all = await db.tasks.toArray()
    const open = all.filter((x) => !x.completed_at)
    expect(todayCount(open, TODAY)).toBe(2)
    expect(sidebarCounts(all, TODAY, 'me', { parentOf: () => undefined, hasChildren: () => false, archived: new Set() }).today).toBe(2)
  })
})
