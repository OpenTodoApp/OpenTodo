// @vitest-environment happy-dom
// The task's Time entries (OpenSpec change time-tracking, task 4.1; a dialog since
// task-panel-timeline D4; time-tracking "Time tab and manual entries").
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { completeTask, createProject, createTask, resetDeviceId, applyOps } from '../../lib/ops'
import { db, useDatabase } from '../../lib/db'
import { setDateTime } from '../../lib/dates'
import { setCurrentUserId } from '../../lib/sharing'
import { logTime, useTaskTracked, useTrackedTotals } from '../../lib/timeEntries'
import type { HistoryPage, Task } from '../../lib/types'
import { click, render, type, visibleText, waitFor } from '../../ui/test-utils'
import { act } from 'react'
import { TaskTimeline } from './TaskTimeline'
import { showTaskDialog } from './taskDialogs'
import { TimeTab } from './TimeTab'

vi.mock('../../lib/history', async (orig) => ({ ...(await orig<typeof import('../../lib/history')>()), fetchHistory: async (): Promise<HistoryPage> => ({ entity: 'task', id: 'x', changeSets: [], more: false }) }))

const NOW = new Date(2026, 9, 14, 12, 0)
let k = 0
let task: Task
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  localStorage.clear()
  useDatabase(`timetab-${Date.now()}-${k++}`)
  resetDeviceId()
  await setCurrentUserId('me')
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
  task = (await db.tasks.get(await createTask({ title: 'Write the report' })))!
})
afterEach(() => {
  vi.useRealTimers()
  setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' })
})

/** The figure a row's chip reads (the shared totals). */
function RowFigure({ id }: { id: string }) {
  return <span data-row-tracked>{useTaskTracked(id) ?? 'none'}</span>
}

/** The figures a saved view's filter reads: `tracked` (every entry, as in 1.0) and `tracked occurrence`. */
function FilterFigures({ id }: { id: string }) {
  const { tracked, trackedOccurrence } = useTrackedTotals()
  return <span data-filter-tracked>{`${tracked.get(id) ?? 'none'}/${trackedOccurrence.get(id) ?? 'none'}`}</span>
}

const rows = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-time-entry]')]
const at = (h: number, m: number) => new Date(2026, 9, 14, h, m).getTime()

describe('Time tab', () => {
  it('Time entries by keyboard: the dialog totals 35m, its first control is Start tracking, Enter starts an entry at the top', async () => {
    await logTime(task.id, at(9, 0), at(9, 35))
    const v = await render(<TaskTimeline task={task} userId="me" readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-timeline-bar]'), 'the timeline')
    await act(async () => { showTaskDialog(task.id, 'time') })
    const dialog = () => document.querySelector<HTMLElement>('[data-task-dialog="time"]')!
    await waitFor(() => !!dialog()?.querySelector('[data-time-total]')?.textContent?.includes('35m'), 'Time entries with the total')
    const panel = dialog().querySelector('[data-time-tab]')!
    const firstFocusable = panel.querySelector<HTMLElement>('button, input, [tabindex="0"]')!
    expect(firstFocusable.textContent).toBe('Start tracking')
    await click(firstFocusable)
    await waitFor(() => !!rows(dialog())[0]?.hasAttribute('data-running'), 'the running entry')
    expect(rows(dialog())[0].hasAttribute('data-running')).toBe(true)
    expect(visibleText(panel.querySelector('[data-time-toggle]')!)).toBe('Stop tracking')
    await v.unmount()
  })

  it('Log past work: 1h30 adds a closed 90-minute entry ending now at the top, and the total grows', async () => {
    await logTime(task.id, at(8, 0), at(8, 30))
    const v = await render(<TimeTab task={task} readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-time-total]')?.textContent?.includes('30m'), 'the total')
    expect(visibleText(v.container.querySelector('[data-time-total]')!)).toBe('Total 30m')
    await click(v.container.querySelector('[data-time-add-open]')!)
    await type(v.container.querySelector<HTMLInputElement>('[data-time-duration]')!, '1h30')
    await click([...v.container.querySelectorAll('button')].find((b) => b.textContent === 'Save')!)
    await waitFor(async () => (await db.timeEntries.count()) === 2 && rows(v.container).length === 2, 'the new entry')
    const top = (await db.timeEntries.toArray()).sort((a, b) => b.started_at - a.started_at)[0]
    expect(top).toMatchObject({ started_at: NOW.getTime() - 90 * 60000, ended_at: NOW.getTime() })
    expect(rows(v.container)[0].getAttribute('data-time-entry')).toBe(top.id)
    expect(visibleText(v.container.querySelector('[data-time-total]')!)).toBe('Total 2h')
    await v.unmount()
  })

  it('With subtasks: the parent adds the time of its subtasks at every depth, completed ones included (#3607)', async () => {
    const child = await createTask({ title: 'Gather data', parent_id: task.id })
    const grandchild = await createTask({ title: 'Export the sheet', parent_id: child })
    const done = await createTask({ title: 'Review', parent_id: task.id })
    await logTime(task.id, at(8, 0), at(8, 30))
    await logTime(child, at(9, 0), at(9, 45))
    await logTime(grandchild, at(10, 0), at(10, 20))
    await logTime(done, at(11, 0), at(11, 10))
    await completeTask(done)
    const v = await render(<TimeTab task={task} readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-time-total-subtasks]'), 'the subtasks line')
    expect(visibleText(v.container.querySelector('[data-time-total]')!)).toBe('Total 30m')
    expect(visibleText(v.container.querySelector('[data-time-total-subtasks]')!)).toBe('With subtasks 1h 45m')
    expect(rows(v.container)).toHaveLength(1)
    await v.unmount()
    // A subtask counts its own subtasks; one without any shows no such line.
    const mid = await render(<TimeTab task={(await db.tasks.get(child))!} readOnly={false} />)
    await waitFor(() => !!mid.container.querySelector('[data-time-total-subtasks]'), 'the child line')
    expect(visibleText(mid.container.querySelector('[data-time-total-subtasks]')!)).toBe('With subtasks 1h 5m')
    await mid.unmount()
    const leaf = await render(<TimeTab task={(await db.tasks.get(grandchild))!} readOnly={false} />)
    await waitFor(() => !!leaf.container.querySelector('[data-time-total]')?.textContent?.includes('20m'), 'the leaf total')
    expect(leaf.container.querySelector('[data-time-total-subtasks]')).toBeNull()
    await leaf.unmount()
  })

  it('Repeating task: the total counts the current occurrence, the line below every occurrence (fix-recurring-tracked-time)', async () => {
    const id = await createTask({ title: 'Water the plants', recurrence: 'every day', due: { date: '2026-10-14' }, estimate_minutes: 30 })
    await logTime(id, at(8, 0), at(8, 40))
    await completeTask(id, { now: at(9, 0), today: '2026-10-14' })
    await logTime(id, at(10, 0), at(10, 10))
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-10-15')
    const v = await render(<TimeTab task={series} readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-time-total-all]'), 'both totals')
    expect(visibleText(v.container.querySelector('[data-time-total]')!)).toBe('Total 10m')
    expect(visibleText(v.container.querySelector('[data-time-total-all]')!)).toBe('All occurrences 50m')
    expect(rows(v.container)).toHaveLength(2)
    await v.unmount()
    // The row's chip reads the same current occurrence: `10m / 30m`.
    const row = await render(<RowFigure id={id} />)
    await waitFor(() => row.container.querySelector('[data-row-tracked]')?.textContent === '10', 'the row figure')
    await row.unmount()
    // Filters and saved views keep the 1.0 meaning of `tracked` (tracked-time-api-compatible).
    const filter = await render(<FilterFigures id={id} />)
    await waitFor(() => filter.container.querySelector('[data-filter-tracked]')?.textContent === '50/10', 'the filter figures')
    await filter.unmount()
  })

  it('End before start: the form shows the error and writes nothing', async () => {
    const v = await render(<TimeTab task={task} readOnly={false} />)
    await waitFor(() => !!v.container.querySelector('[data-time-add-open]'), 'the Log time button')
    await click(v.container.querySelector('[data-time-add-open]')!)
    await click([...v.container.querySelectorAll('button')].find((b) => b.textContent === 'Enter a start and an end')!)
    await type(v.container.querySelector<HTMLInputElement>('[data-time-start]')!, '10:30')
    await type(v.container.querySelector<HTMLInputElement>('[data-time-end]')!, '10:00')
    await click([...v.container.querySelectorAll('button')].find((b) => b.textContent === 'Save')!)
    await waitFor(() => !!v.container.querySelector('[data-time-error]'), 'the error')
    expect(v.container.querySelector('[data-time-error]')!.textContent).toBe('The end is before the start')
    expect(await db.timeEntries.count()).toBe(0)
    await v.unmount()
  })

  it('Edit an end time offline: the entry reads 15 minutes longer at once', async () => {
    const id = await logTime(task.id, at(10, 0), at(10, 30))
    const v = await render(<TimeTab task={task} readOnly={false} />)
    // The entry's menu comes once its owner is known.
    await waitFor(() => !!rows(v.container)[0]?.querySelector('button'), 'the entry with its menu')
    await click(document.querySelector('[data-time-entry] button[aria-haspopup]') ?? rows(v.container)[0].querySelector('button')!)
    await waitFor(() => !!document.querySelector('[data-time-entry-edit]'), 'the entry menu')
    await click(document.querySelector('[data-time-entry-edit]')!)
    await waitFor(() => !!v.container.querySelector('[data-time-edit] [data-time-end]'), 'the edit form')
    const end = v.container.querySelector<HTMLInputElement>('[data-time-edit] [data-time-end]')!
    await type(end, '10:45')
    await click([...v.container.querySelectorAll('button')].find((b) => b.textContent === 'Save')!)
    await waitFor(async () => (await db.timeEntries.get(id))!.ended_at === at(10, 45) && !v.container.querySelector('[data-time-edit]'), 'the edit saved')
    expect((await db.timeEntries.get(id))!.ended_at).toBe(at(10, 45))
    expect(visibleText(rows(v.container)[0].querySelector('[data-time-duration-text]')!)).toBe('45m')
    expect((await db.outbox.toArray()).some((o) => o.entityId === id && o.field === 'ended_at')).toBe(true)
    await v.unmount()
  })

  it('Who tracked what: each entry names its author, the total sums both, only own entries carry a menu', async () => {
    const p = await createProject({ name: 'Client A' })
    const shared = (await db.tasks.get(await createTask({ title: 'Offer', project_id: p })))!
    await db.memberships.put({ projectId: p, role: 'owner', ownerId: 'me', members: [
      { userId: 'me', name: 'Me', email: 'me@example.com', role: 'owner' }, { userId: 'ana', name: 'Ana', email: 'ana@example.com', role: 'editor' }] })
    await logTime(shared.id, at(9, 0), at(9, 20))
    const field = (f: string, value: unknown) => ({ id: `ana-${f}`, entity: 'time_entry' as const, entityId: 'ana-1', field: f, value, ts: 5, device: 'ana-phone' })
    await applyOps([field('task_id', shared.id), field('user_id', 'ana'), field('started_at', at(10, 0)), field('ended_at', at(10, 30)), field('note', ''), field('deleted_at', null)])
    const v = await render(<TimeTab task={shared} readOnly={false} />)
    // Authors and menus come once the members are read.
    await waitFor(() => rows(v.container).length === 2 && rows(v.container).every((r) => !!r.querySelector('[data-time-author]')) && !!rows(v.container)[1].querySelector('button'), 'both entries with their authors')
    const list = rows(v.container)
    expect(list.map((r) => r.querySelector('[data-time-author]')!.textContent)).toEqual(['Ana', 'You'])
    expect(visibleText(v.container.querySelector('[data-time-total]')!)).toBe('Total 50m')
    expect(list[0].querySelector('button')).toBeNull()
    expect(list[1].querySelector('button')).not.toBeNull()
    const axe = (await import('axe-core')).default
    const res = await axe.run(v.container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(res.violations.map((x) => x.id)).toEqual([])
    await v.unmount()
  })
})
