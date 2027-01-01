// @vitest-environment happy-dom
// Several time blocks for one task (OpenSpec change task-time-blocks): every block on
// its own day with "n of m", capacity per day, a plain drag moves one block, Alt adds
// one, and completing removes the blocks not started yet.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { dayLoad } from '../lib/calendar'
import { getTask } from '../lib/localData'
import { completeTask, createTask, resetDeviceId, updateTask } from '../lib/ops'
import { render, waitFor } from '../ui/test-utils'
import { CalendarView } from './CalendarView'
import { PX_PER_MIN } from './calendar/grid'
import { resetPanel } from './panel'

const MON = '2027-01-11'
const WED = '2027-01-13'
const FRI = '2027-01-15'
const y = (minutes: number) => minutes * PX_PER_MIN

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2027, 0, 11, 8, 0))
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
  vi.restoreAllMocks()
  resetPanel()
})

async function manuscript() {
  const id = await createTask({ title: 'Proofread the manuscript', due: { date: FRI, time: '13:00' }, estimate_minutes: 180 })
  await updateTask(id, { time_blocks: [{ date: MON, time: '09:00', minutes: 180 }, { date: WED, time: '09:00', minutes: 180 }] })
  return id
}

/** Every column starts at y 0; a pointer over a day is over that day's column. */
function layout(dayUnderPointer: () => string) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON() {} }) as DOMRect
    if (this.hasAttribute('data-block')) return box(y(9 * 60), y(180))
    return box(0, y(24 * 60))
  })
  document.elementFromPoint = () => document.querySelector<HTMLElement>(`[data-drop-day="${dayUnderPointer()}"]`)
}

async function drag(el: Element, fromY: number, toY: number, altKey = false) {
  const init = { bubbles: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 50, altKey }
  await act(async () => { el.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: fromY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: fromY + 6 })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: toY })) })
  await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: toY })) })
}

describe('a task with several time blocks', () => {
  it('draws every block on its own day with its place, and counts each day', async () => {
    const id = await manuscript()
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.querySelector(`[data-block="tb:${id}:0"]`) !== null, 'Monday’s block')
    expect(r.container.querySelector(`[data-drop-day="${MON}"] [data-block="tb:${id}:0"] [data-block-place]`)?.textContent).toContain('1 of 3')
    expect(r.container.querySelector(`[data-drop-day="${WED}"] [data-block="tb:${id}:1"] [data-block-place]`)?.textContent).toContain('2 of 3')
    expect(r.container.querySelector(`[data-drop-day="${FRI}"] [data-block="${id}"] [data-block-place]`)?.textContent).toContain('3 of 3')
    const task = (await getTask(id))!
    for (const d of [MON, WED, FRI]) expect(dayLoad([task], d, 480).tasks).toBe(180)
    expect(dayLoad([task], '2027-01-12', 480).tasks).toBe(0)
    await r.unmount()
  })

  it('the Day draws a block of its day when the last block is on another day', async () => {
    const id = await manuscript()
    const r = await render(<CalendarView mode="day" date={MON} />)
    await waitFor(() => r.container.querySelector(`[data-block="tb:${id}:0"]`) !== null, 'Monday’s block in the Day')
    expect(r.container.querySelector(`[data-block="tb:${id}:0"] [data-block-place]`)?.textContent).toContain('1 of 3')
    expect(r.container.querySelectorAll('[data-block]')).toHaveLength(1)
    await r.unmount()
  })

  it('the Week draws a block of its days when the last block is in a later week', async () => {
    const id = await createTask({ title: 'Proofread', due: { date: '2027-01-18', time: '13:00' }, estimate_minutes: 60 })
    await updateTask(id, { time_blocks: [{ date: FRI, time: '09:00', minutes: 60 }] })
    const r = await render(<CalendarView mode="week" date={MON} />)
    await waitFor(() => r.container.querySelector(`[data-drop-day="${FRI}"] [data-block="tb:${id}:0"]`) !== null, 'Friday’s block')
    await r.unmount()
  })

  it('names a block in the list of overlapping items', async () => {
    for (let i = 0; i < 6; i++) {
      const id = await createTask({ title: `Task ${i}`, due: { date: FRI, time: '13:00' }, estimate_minutes: 60 })
      await updateTask(id, { time_blocks: [{ date: MON, time: '09:00', minutes: 60 }] })
    }
    const r = await render(<CalendarView mode="day" date={MON} />)
    await waitFor(() => r.container.querySelector('[data-overflow]') !== null, 'the overlap button')
    await act(async () => r.container.querySelector<HTMLButtonElement>('[data-overflow]')!.click())
    const items = [...r.container.querySelectorAll('[data-drag-id="calendar-overflow-task"]')].map((el) => el.textContent)
    expect(items.length).toBeGreaterThan(0)
    for (const text of items) expect(text).toMatch(/^09:00Task \d$/)
    await r.unmount()
  })

  it('a plain drag moves only that block; Alt adds one', async () => {
    const id = await manuscript()
    const r = await render(<CalendarView mode="week" />)
    await waitFor(() => r.container.querySelector(`[data-block="tb:${id}:0"]`) !== null)
    let over = '2027-01-12'
    layout(() => over)
    await drag(r.container.querySelector(`[data-block="tb:${id}:0"]`)!, y(9 * 60) + 30, y(14 * 60) + 30)
    await waitFor(async () => (await getTask(id))?.time_blocks?.[0]?.date === '2027-01-12', 'Monday’s block on Tuesday')
    let task = (await getTask(id))!
    expect(task.time_blocks).toEqual([{ date: '2027-01-12', time: '14:00', minutes: 180 }, { date: WED, time: '09:00', minutes: 180 }])
    expect(task.due).toEqual({ date: FRI, time: '13:00' })

    over = '2027-01-16'
    await waitFor(() => r.container.querySelector(`[data-block="${id}"]`) !== null)
    await drag(r.container.querySelector(`[data-block="${id}"]`)!, y(9 * 60) + 30, y(9 * 60) + 30, true)
    await waitFor(async () => (await getTask(id))?.due?.date === '2027-01-16', 'a new last block on Saturday')
    task = (await getTask(id))!
    expect(task.due).toEqual({ date: '2027-01-16', time: '09:00' })
    expect(task.time_blocks?.map((b) => b.date)).toEqual(['2027-01-12', WED, FRI])
    await r.unmount()
  })

  it('completing removes the blocks not started; started ones stay', async () => {
    const id = await manuscript()
    vi.setSystemTime(new Date(2027, 0, 13, 12, 30))
    await completeTask(id)
    expect((await getTask(id))?.time_blocks).toEqual([{ date: MON, time: '09:00', minutes: 180 }, { date: WED, time: '09:00', minutes: 180 }])
    const later = await createTask({ title: 'Later', due: { date: FRI, time: '13:00' }, estimate_minutes: 60 })
    await updateTask(later, { time_blocks: [{ date: MON, time: '09:00', minutes: 60 }, { date: '2027-01-14', time: '09:00', minutes: 60 }] })
    await completeTask(later)
    expect((await getTask(later))?.time_blocks).toEqual([{ date: MON, time: '09:00', minutes: 60 }])
  })
})
