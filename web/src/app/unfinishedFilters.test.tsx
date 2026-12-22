// @vitest-environment happy-dom
// Unfinished and In Progress query conditions (OpenSpec change
// unfinished-inprogress-filters): the filter controls, active summary with Clear
// filters, live row count, deadline column, default order and untouched sidebar
// counts.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { db } from '../lib/db'
import { createLabel } from '../lib/labels'
import { resetModuleState } from '../lib/moduleState'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createSection } from '../lib/sections'
import { getTaskViewFilter, setTaskViewFilter } from '../lib/taskViewFilters'
import { click, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { Sidebar } from './Sidebar'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 22, 12, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  resetModuleState()
  resetPanel()
})
afterEach(() => {
  vi.useRealTimers()
  resetPanel()
})

const titles = (root: ParentNode) => [...root.querySelectorAll('[data-task-id]')].map((r) => r.getAttribute('data-task-id'))

describe('Unfinished and In Progress filters', () => {
  async function seed() {
    const main = await createProject({ name: '主大屏' })
    const back = await createProject({ name: '后台' })
    const sMain = await createSection(main, '进行中分组')
    const sBack = await createSection(back, '后台分组')
    const need = await createLabel({ name: '类型:需求' })
    const side = await createLabel({ name: '端:大屏' })
    const t1 = await createTask({ title: '逾期很久', project_id: main, section_id: sMain, deadline: '2026-11-01', labels: [need, side] })
    const t2 = await createTask({ title: '刚逾期', project_id: main, section_id: sMain, deadline: '2026-12-18' })
    const t3 = await createTask({ title: '本周到期', project_id: back, section_id: sBack, deadline: '2026-12-24' })
    const t4 = await createTask({ title: '今天到期', project_id: back, deadline: '2026-12-22' })
    const t5 = await createTask({ title: '没有日期', project_id: null, deadline: null })
    const t6 = await createTask({ title: '更晚到期', project_id: main, deadline: '2027-02-01' })
    return { main, back, sMain, sBack, need, side, t1, t2, t3, t4, t5, t6 }
  }

  it('shows the controls and deadline column, and lists all rows when nothing is filtered', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'unfinished' }} />)
    await waitFor(() => titles(r.container).length === 2)
    expect(r.container.querySelector('button[data-task-view-search]')).toBeTruthy()
    expect(r.container.querySelector('button[data-task-view-filter-trigger]')).toBeTruthy()
    expect(r.container.querySelector('[data-task-filter-summary]')).toBeNull()
    // Most overdue first (Nov 1 before Dec 18).
    const rows = [...r.container.querySelectorAll('[data-task-id]')].map((x) => x.textContent)
    expect(rows[0]).toContain('逾期很久')
    expect(rows[1]).toContain('刚逾期')
    expect(r.container.querySelector('[data-task-id] [data-row-cell="deadline"]')).toBeTruthy()
    expect(r.container.querySelector('[data-task-id][data-deadline-column]')).toBeTruthy()
    expect(r.container.textContent).toContain('2 tasks')
    await r.unmount()
  })

  it('narrows with project and overdue together, shows active conditions, clears, and leaves sidebar counts alone', async () => {
    const seedIds = await seed()
    // The existing first rows have generated ids; map them by title for assertions.
    const ids = await db.tasks.toArray()
    const byTitle = new Map(ids.map((t) => [t.title, t.id]))
    const old = byTitle.get('逾期很久')!
    const r = await render(<><Sidebar route={{ view: 'unfinished' }} user={{ id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner' } as never} /><TaskListView route={{ view: 'unfinished' }} /></>)
    await waitFor(() => titles(r.container).length === 2)
    const countBefore = r.container.querySelector('[data-destination="unfinished"] [data-count]')?.textContent
    await act(async () => { setTaskViewFilter('unfinished', { projects: [seedIds.main], overdue: ['over-30'] }) })
    await waitFor(() => titles(r.container).join() === old, 'only the overdue task of the project')
    expect(r.container.querySelector('[data-task-filter-summary]')).toBeTruthy()
    expect(r.container.querySelector('[data-task-filter-summary]')!.textContent).toContain('主大屏')
    expect(r.container.querySelector('[data-task-filter-summary] [data-result-count]')!.textContent).toBe('1 task')
    expect(r.container.querySelector('[data-destination="unfinished"] [data-count]')?.textContent).toBe(countBefore)
    await click(r.container.querySelector('[data-clear-task-view-filters]')!)
    await waitFor(() => titles(r.container).length === 2)
    expect(getTaskViewFilter('unfinished').projects).toEqual([])
    expect(r.container.querySelector('[data-task-filter-summary]')).toBeNull()
    await r.unmount()
  })

  it('In Progress: 7 days bucket shows only due within 7 days; no deadline shows the undated task instead', async () => {
    await seed()
    const r = await render(<TaskListView route={{ view: 'in-progress' }} />)
    await waitFor(() => titles(r.container).length === 4)
    // Soonest deadline first, undated task last.
    const allRows = [...r.container.querySelectorAll('[data-task-id]')]
    expect(allRows.map((x) => x.textContent!.slice(0, 4))).toEqual(['今天到期', '本周到期', '更晚到期', '没有日期'])
    await click(r.container.querySelector('button[data-task-view-filter-trigger]')!)
    await waitFor(() => !!document.querySelector('[data-task-view-filter-panel]'), 'the filter panel')
    await click(document.querySelector('[data-deadline-window="week"]')!)
    await waitFor(() => titles(r.container).length === 1 && r.container.textContent!.includes('本周到期'))
    expect(r.container.textContent).not.toContain('没有日期')
    expect(r.container.querySelector('[data-task-filter-summary]')!.textContent).toContain('Due within 7 days')
    await click(document.querySelector('[data-deadline-window="none"]')!)
    await click(document.querySelector('[data-deadline-window="week"]')!)
    await waitFor(() => titles(r.container).length === 1 && r.container.textContent!.includes('没有日期'))
    expect(r.container.textContent).not.toContain('本周到期')
    await r.unmount()
  })
})
