// @vitest-environment happy-dom
// A plain rename is one step of undo history (OpenSpec change undo-rename, #1748): every
// title editor commits through commitTitleEdit (the list's inline editor, the task panel, Triage).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { redoBatch, topUndo, undoBatch } from '../lib/undo'
import { editPlan, parseEdit } from '../lib/nlp/edit'
import { commitTitleEdit } from './titleEdit'

let n = 0
beforeEach(() => {
  useDatabase(`title-edit-${Date.now()}-${n++}`)
  resetDeviceId()
})

const rename = async (id: string, title: string) => commitTitleEdit((await db.tasks.get(id))!, { patch: { title }, labels: [], reminders: [] }, [])
const step = async () => topUndo(await db.assistantUndo.toArray())

describe('a plain rename', () => {
  it('records one step named with both titles; undo and redo', async () => {
    const id = await createTask({ title: 'Milk' })
    await rename(id, 'Oat milk')
    expect((await db.tasks.get(id))!.title).toBe('Oat milk')
    const s = await step()
    expect(s?.label).toBe('Renamed “Milk” → “Oat milk”')
    await undoBatch(s!.id)
    expect((await db.tasks.get(id))!.title).toBe('Milk')
    await redoBatch(s!.id)
    expect((await db.tasks.get(id))!.title).toBe('Oat milk')
  })

  it('names a long rename with each title clipped', async () => {
    const id = await createTask({ title: 'a'.repeat(60) })
    await rename(id, 'b'.repeat(60))
    expect((await step())?.label).toBe(`Renamed “${'a'.repeat(49)}…” → “${'b'.repeat(49)}…”`)
    expect((await db.tasks.get(id))!.title).toBe('b'.repeat(60))
  })

  it("the same title records nothing; a repeating task's rename is one step (undo-series-edits)", async () => {
    const id = await createTask({ title: 'Milk' })
    await rename(id, 'Milk')
    expect(await db.assistantUndo.count()).toBe(0)
    const rep = await createTask({ title: 'Take the bins out', due: { date: '2030-01-07' }, recurrence: 'every week' })
    await rename(rep, 'Take the bins and recycling out')
    expect((await db.tasks.get(rep))!.title).toBe('Take the bins and recycling out')
    expect(await db.assistantUndo.count()).toBe(1)
  })
})

// A time typed alone keeps a date after today (title-time-keeps-date, #2378), written through the op log like any edit.
describe('a time typed into the title of a dated task', () => {
  // Friday 2026-10-09, 10:00 on the device (TZ is UTC in tests).
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 9, 9, 10, 0))
  })
  afterEach(() => { vi.useRealTimers() })
  const ctx = { today: '2026-10-09', now: '10:00', languages: ['en'], projects: [] }
  const edit = async (id: string, draft: string) => {
    const task = (await db.tasks.get(id))!
    await commitTitleEdit(task, editPlan(task, parseEdit(task.title, draft, ctx)), [])
    return (await db.tasks.get(id))!
  }

  it('keeps a later date, even when the time is already past today', async () => {
    const id = await createTask({ title: 'Call Anna', due: { date: '2026-10-16' } })
    const t = await edit(id, 'Call Anna at 9')
    expect(t.title).toBe('Call Anna')
    expect(t.due).toEqual({ date: '2026-10-16', time: '09:00' })
  })

  it('a day word moves the date', async () => {
    const id = await createTask({ title: 'Call Anna', due: { date: '2026-10-16' } })
    expect((await edit(id, 'Call Anna tomorrow at 9')).due).toEqual({ date: '2026-10-10', time: '09:00' })
  })

  it('a task due today or overdue, with a time already past, gets tomorrow', async () => {
    const today = await createTask({ title: 'Call Anna', due: { date: '2026-10-09' } })
    expect((await edit(today, 'Call Anna at 9')).due).toEqual({ date: '2026-10-10', time: '09:00' })
    const overdue = await createTask({ title: 'Call Bob', due: { date: '2026-10-01', time: '08:00' } })
    expect((await edit(overdue, 'Call Bob at 11')).due).toEqual({ date: '2026-10-09', time: '11:00' })
  })

  it('a task without a date, or with a deadline and no due, gets the quick-add day', async () => {
    const id = await createTask({ title: 'Call Anna' })
    expect((await edit(id, 'Call Anna at 9')).due).toEqual({ date: '2026-10-10', time: '09:00' })
    const dl = await createTask({ title: 'Call Bob', deadline: '2026-10-16' })
    const t = await edit(dl, 'Call Bob at 11')
    expect(t.due).toEqual({ date: '2026-10-09', time: '11:00' })
    expect(t.deadline).toBe('2026-10-16')
  })

  it('a deadline typed in the same edit: a date after it gives way, a date before it stays', async () => {
    const mon = await createTask({ title: 'Call Anna', due: { date: '2026-10-19' } })
    const t = await edit(mon, 'Call Anna 9am deadline friday')
    expect(t.deadline).toBe('2026-10-16')
    expect(t.due).toEqual({ date: '2026-10-10', time: '09:00' })
    const wed = await createTask({ title: 'Call Bob', due: { date: '2026-10-14' } })
    expect((await edit(wed, 'Call Bob 9am deadline friday')).due).toEqual({ date: '2026-10-14', time: '09:00' })
  })

  it("a repeating task keeps its occurrence's date and its rule", async () => {
    const id = await createTask({ title: 'Take the bins out', due: { date: '2030-01-07' }, recurrence: 'every week' })
    const t = await edit(id, 'Take the bins out at 7')
    expect(t.due).toEqual({ date: '2030-01-07', time: '07:00' })
    expect(t.recurrence).toBe('every week')
  })

  it('a zoned due keeps its zone', async () => {
    const id = await createTask({ title: 'Call Anna', due: { date: '2026-10-16', time: '23:30', tz: 'America/New_York' } })
    expect((await edit(id, 'Call Anna at 9')).due).toEqual({ date: '2026-10-17', time: '05:00', tz: 'America/New_York' })
  })
})
