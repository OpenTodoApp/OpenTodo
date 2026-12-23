// @vitest-environment happy-dom
// A task's right-click menu in the calendar (OpenSpec change calendar-task-menu, GitHub
// issue 3060): the list row's actions menu at the pointer for a block, a lane row, a
// Month row and a Plan row; a done or skipped occurrence gets the actions that still
// apply; a projection keeps its own menu.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setCalendarShowCompleted } from '../lib/localData'
import { occurrenceId } from '../lib/ids'
import { actOnOccurrenceUndoable } from '../lib/occurrenceActions'
import { completeTask, createTask, resetDeviceId } from '../lib/ops'
import { click, render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { MonthView } from './MonthView'
import { PlanView } from './PlanView'
import { resetPanel } from './panel'

const DATE = '2026-10-14'
const originalMedia = window.matchMedia
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 9, 14, 12))
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  window.matchMedia = ((media: string) => ({
    matches: [...media.matchAll(/(min|max)-width:\s*([\d.]+)(px|rem)/g)].every((m) => (m[1] === 'min' ? 1280 >= Number(m[2]) * (m[3] === 'rem' ? 16 : 1) : 1280 <= Number(m[2]) * (m[3] === 'rem' ? 16 : 1))),
    media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true,
  })) as typeof window.matchMedia
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.matchMedia = originalMedia
  resetPanel()
  document.body.innerHTML = ''
})

const views = {
  week: () => <CalendarView mode="week" date={DATE} />,
  month: () => <MonthView date={DATE} />,
  plan: () => <PlanView date={DATE} />,
}
const taskEl = (root: ParentNode, id: string) => root.querySelector<HTMLElement>(`[data-cal-id="${id}"], [data-month-task="${id}"], [data-plan-task="${id}"]`)
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((m) => m.textContent?.trim().startsWith(label)) ?? null
async function rightClick(el: Element): Promise<MouseEvent> {
  const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })
  await act(async () => { el.dispatchEvent(e) })
  return e
}

describe('A task\'s right-click menu in the calendar', () => {
  for (const [name, view] of Object.entries(views)) {
    it(`${name}: Complete from the menu of a date-only and a timed task`, async () => {
      const lane = await createTask({ title: 'Water the plants', due: { date: DATE } })
      const timed = await createTask({ title: 'Call the dentist', due: { date: DATE, time: '10:00' } })
      const r = await render(view())
      for (const id of [lane, timed]) {
        await waitFor(() => !!taskEl(r.container, id), 'the task')
        const e = await rightClick(taskEl(r.container, id)!)
        expect(e.defaultPrevented).toBe(true)
        await waitFor(() => !!menuItem('Complete'), 'the menu')
        for (const label of ['Open details', 'Date…', 'Move to project…', 'Move to Trash']) expect(menuItem(label), label).toBeTruthy()
        await click(menuItem('Complete')!)
        await waitFor(async () => !!(await db.tasks.get(id))?.completed_at, 'completed')
        await waitFor(() => !menuItem('Complete'), 'the menu closed')
      }
      await r.unmount()
    })
  }

  it('a done task shown in the calendar offers Reopen', async () => {
    await setCalendarShowCompleted(true)
    const id = await createTask({ title: 'Done already', due: { date: DATE } })
    await completeTask(id)
    const r = await render(views.week())
    await waitFor(() => !!taskEl(r.container, id), 'the done task')
    await rightClick(taskEl(r.container, id)!)
    await waitFor(() => !!menuItem('Reopen'), 'Reopen')
    await r.unmount()
  })

  it('a skipped occurrence reads as skipped and Reopen brings it back, and a projection keeps its own menu', async () => {
    await setCalendarShowCompleted(true)
    const id = await createTask({ title: 'Stand-up', due: { date: DATE }, recurrence: 'every day' })
    await actOnOccurrenceUndoable(id, '2026-10-16', { kind: 'skip' })
    const skipped = occurrenceId(id, '2026-10-16')
    await waitFor(async () => (await db.tasks.get(skipped))?.skipped === true, 'the skipped record')
    const r = await render(views.week())
    await waitFor(() => !!taskEl(r.container, skipped), 'the skipped occurrence')
    expect(taskEl(r.container, skipped)!.textContent).toContain('Skipped')
    expect(taskEl(r.container, skipped)!.querySelector('.line-through')).toBeNull()
    await rightClick(taskEl(r.container, skipped)!)
    await waitFor(() => !!menuItem('Reopen'), 'Reopen')
    await click(menuItem('Reopen')!)
    await waitFor(async () => { const tk = await db.tasks.get(skipped); return tk?.completed_at === null && tk.skipped === false }, 'open again, no longer skipped')
    const projection = r.container.querySelector('[data-projected]')!
    await rightClick(projection)
    await waitFor(() => !!document.querySelector('[data-occurrence-action="complete"]'), 'the occurrence menu')
    expect(menuItem('Move to Trash')).toBeNull()
    await r.unmount()
  })

  it('Move to Trash on a moved occurrence skips it, not struck through (#3489)', async () => {
    await setCalendarShowCompleted(true)
    const id = await createTask({ title: 'Stand-up', due: { date: DATE }, recurrence: 'every day' })
    await actOnOccurrenceUndoable(id, '2026-10-16', { kind: 'move', due: { date: '2026-10-16', time: '09:00' } })
    const moved = occurrenceId(id, '2026-10-16')
    await waitFor(async () => !!(await db.tasks.get(moved)), 'the open record')
    const r = await render(views.week())
    await waitFor(() => !!taskEl(r.container, moved), 'the moved occurrence')
    await rightClick(taskEl(r.container, moved)!)
    await waitFor(() => !!menuItem('Move to Trash'), 'Move to Trash')
    await click(menuItem('Move to Trash')!)
    await waitFor(async () => (await db.tasks.get(moved))?.skipped === true, 'skipped, not deleted')
    await waitFor(() => !!taskEl(r.container, moved)?.textContent?.includes('Skipped'), 'drawn as skipped')
    expect(taskEl(r.container, moved)!.querySelector('.line-through')).toBeNull()
    await r.unmount()
  })

  it('an empty place and a touch hold keep their own gestures', async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: DATE } })
    const r = await render(views.week())
    await waitFor(() => !!taskEl(r.container, id), 'the task')
    const touch = new PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch' })
    await act(async () => { taskEl(r.container, id)!.dispatchEvent(touch) })
    expect(touch.defaultPrevented).toBe(true)
    expect(document.querySelector('[role="menuitem"]')).toBeNull()
    await rightClick(r.container.querySelector('[data-page-header]')!)
    expect(menuItem('Complete')).toBeNull()
    await r.unmount()
  })
})
