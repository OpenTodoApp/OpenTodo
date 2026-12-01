// @vitest-environment happy-dom
// "Date for N tasks" reads the tasks before it shows (date-dialog-calendar D2): the
// month of the date they share, else today's month with nothing selected.
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { createTask } from '../../lib/ops'
import { click, render, waitFor } from '../../ui/test-utils'
import { setupTaskDetailTests } from '../task-detail/taskDetail.testkit'
import { DateForTasksDialog } from './DateForTasksDialog'

setupTaskDetailTests()

const grid = () => document.querySelector<HTMLElement>('[role="grid"]')
const heading = () => document.getElementById(grid()!.getAttribute('aria-labelledby')!)!.textContent

async function open(ids: string[]) {
  const onPick = vi.fn()
  const r = await render(<DateForTasksDialog ids={ids} onPick={onPick} onClose={() => {}} />)
  await waitFor(() => !!grid(), 'the calendar')
  return { onPick, r }
}

describe('DateForTasksDialog', () => {
  it('opens on the date the tasks share, selected', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-12-03' } })
    const b = await createTask({ title: 'B', due: { date: '2026-12-03', time: '09:00' } })
    const { onPick, r } = await open([a, b])
    expect(document.querySelector('[data-overlay]')!.textContent).toMatch(/Date for 2 tasks/)
    expect(heading()).toMatch(/December 2026/)
    expect(document.querySelector('[data-date="2026-12-03"]')!.closest('[role="gridcell"]')!.getAttribute('aria-selected')).toBe('true')
    await click(document.querySelector('[data-date="2026-12-09"]')!)
    expect(onPick).toHaveBeenCalledWith('2026-12-09')
    await r.unmount()
  })

  it('Earlier’s overdue tasks sharing a past date open on today’s month, empty', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-09-30' } })
    const b = await createTask({ title: 'B', due: { date: '2026-09-30' } })
    const { r } = await open([a, b])
    expect(heading()).toMatch(/October 2026/)
    expect(document.querySelector<HTMLInputElement>('[data-overlay] input')!.value).toBe('')
    expect(document.querySelector('[data-date="2026-10-14"]')!.getAttribute('aria-current')).toBe('date')
    await r.unmount()
  })

  it('new ids from the parent keep the open dialog', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-12-03' } })
    const b = await createTask({ title: 'B', due: { date: '2026-12-03' } })
    const onPick = vi.fn()
    const r = await render(<DateForTasksDialog ids={[a]} onPick={onPick} onClose={() => {}} />)
    await waitFor(() => !!grid(), 'the calendar')
    const before = grid()
    await r.rerender(<DateForTasksDialog ids={[a, b]} onPick={onPick} onClose={() => {}} />)
    expect(grid()).toBe(before)
    await r.unmount()
  })

  it('with different dates opens on today’s month, nothing selected', async () => {
    const a = await createTask({ title: 'A', due: { date: '2026-12-03' } })
    const b = await createTask({ title: 'B' })
    const { r } = await open([a, b])
    expect(heading()).toMatch(/October 2026/)
    expect(document.querySelector('[aria-selected="true"]')).toBeNull()
    expect(document.querySelector('[data-date="2026-10-14"]')!.getAttribute('aria-current')).toBe('date')
    await r.unmount()
  })
})
