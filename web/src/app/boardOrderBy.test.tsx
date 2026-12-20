// @vitest-environment happy-dom
// Order by on a project board (OpenSpec change board-order-by; GitHub issue #3113): the
// cards of each column follow the project's Order by, the board's display panel offers
// Order by without Group by, and a drop among cards switches back to Manual order.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import { setListDisplay } from '../lib/listDisplay'
import { orderColumns, type ListColumn } from '../lib/listGroups'
import { createProject, createTask, resetDeviceId } from '../lib/ops'
import { createSection, saveViewMode } from '../lib/sections'
import type { Task } from '../lib/types'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { resetPanel } from './panel'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  resetPanel()
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

async function courses() {
  const p = await createProject({ name: 'Courses' })
  const maths = await createSection(p, 'Maths')
  const art = await createSection(p, 'Art')
  // Manual order: Essay, Quiz, Exam in Maths; Sketch, Paint in Art.
  await createTask({ title: 'Essay', project_id: p, section_id: maths, due: { date: '2026-12-30' } })
  await createTask({ title: 'Quiz', project_id: p, section_id: maths })
  await createTask({ title: 'Exam', project_id: p, section_id: maths, due: { date: '2026-12-20' } })
  await createTask({ title: 'Sketch', project_id: p, section_id: art, due: { date: '2026-12-28' } })
  await createTask({ title: 'Paint', project_id: p, section_id: art, due: { date: '2026-12-21' } })
  await saveViewMode(p, 'board')
  return { p, maths, art }
}

const titles = (root: ParentNode, key: string) => [...(root.querySelector(`[data-column="${key}"]`)?.querySelectorAll('[data-task-id]') ?? [])]
  .map((e) => e.textContent?.match(/Essay|Quiz|Exam|Sketch|Paint/)?.[0])

describe('Order by on a project board', () => {
  it('sorts each column by the chosen order, and Manual order shows the cards by position', async () => {
    const { p, maths, art } = await courses()
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => titles(r.container, maths).length === 3, 'the board')
    expect(titles(r.container, maths)).toEqual(['Essay', 'Quiz', 'Exam'])
    await act(async () => { await setListDisplay({ kind: 'project', id: p }, { sortBy: 'due' }) })
    await waitFor(() => titles(r.container, maths)[0] === 'Exam', 'by due date')
    expect(titles(r.container, maths)).toEqual(['Exam', 'Essay', 'Quiz'])
    expect(titles(r.container, art)).toEqual(['Paint', 'Sketch'])
    await act(async () => { await setListDisplay({ kind: 'project', id: p }, { sortDir: 'desc' }) })
    await waitFor(() => titles(r.container, art)[0] === 'Sketch', 'descending')
    await act(async () => { await setListDisplay({ kind: 'project', id: p }, { sortBy: 'position', sortDir: 'asc' }) })
    await waitFor(() => titles(r.container, maths)[0] === 'Essay', 'manual again')
    await r.unmount()
  })

  it('offers Order by in the board\'s display panel, without Group by or row options', async () => {
    const { p, maths } = await courses()
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => titles(r.container, maths).length === 3, 'the board')
    await click(document.querySelector<HTMLElement>('[data-display-trigger]')!)
    await waitFor(() => !!document.querySelector('select[aria-label="Order by"]'), 'the panel')
    expect(document.querySelector('select[aria-label="Group by"]')).toBeNull()
    expect(document.querySelector('[data-display-props]')).toBeNull()
    expect(document.querySelector('[data-display-panel]')?.textContent).not.toContain('Rows')
    const select = document.querySelector<HTMLSelectElement>('select[aria-label="Order by"]')!
    await act(async () => {
      select.value = 'due'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await waitFor(() => titles(r.container, maths)[0] === 'Exam', 'by due date')
    await flush()
    await r.unmount()
  })
})

describe('orderColumns', () => {
  const task = (id: string, due: string | null): Task => ({ id, title: id, due: due ? { date: due } : null, position: 0 } as unknown as Task)
  it('leaves the Completed column and manual order alone', () => {
    const cols: ListColumn[] = [
      { key: 's', section: null, cards: [task('a', '2026-12-30'), task('b', '2026-12-20')] },
      { key: 'done', section: null, cards: [task('c', '2026-12-30'), task('d', '2026-12-20')], completed: true },
    ]
    const manual = { groupBy: 'section', sortBy: 'position', sortDir: 'asc', rowLayout: 'line' } as const
    expect(orderColumns(cols, manual)).toBe(cols)
    const out = orderColumns(cols, { ...manual, sortBy: 'due' })
    expect(out[0].cards.map((x) => x.id)).toEqual(['b', 'a'])
    expect(out[1]).toBe(cols[1])
  })
})
