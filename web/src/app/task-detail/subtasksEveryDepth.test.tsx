// @vitest-environment happy-dom
// Subtasks at every depth in a task's Subtasks (OpenSpec change subtasks-every-depth,
// GitHub issue #4307): a fold arrow on a subtask with subtasks, folded each time the
// task is shown, its subtasks under it, indented, ticked with the usual operations.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { completeTask, createTask, resetDeviceId } from '../../lib/ops'
import type { Task } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { Subtasks } from './Subtasks'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
})

const get = async (id: string) => (await db.tasks.get(id)) as Task
const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-subtask-row="${id}"]`)
const foldOf = (id: string) => rowOf(id)?.querySelector<HTMLButtonElement>('[data-subtask-fold]') ?? null

async function renovate() {
  const root = await createTask({ title: 'Renovate' })
  const paint = await createTask({ title: 'Paint', parent_id: root })
  const walls = await createTask({ title: 'Walls', parent_id: paint })
  const ceiling = await createTask({ title: 'Ceiling', parent_id: paint })
  const primer = await createTask({ title: 'Primer', parent_id: walls })
  const floor = await createTask({ title: 'Floor', parent_id: root })
  return { root, paint, walls, ceiling, primer, floor }
}

const view = async (root: string, children: string[], toggle: (t: Task) => void = () => {}) =>
  render(<Subtasks task={await get(root)} items={await Promise.all(children.map(get))} progress={{ done: 0, total: children.length }} readOnly={false} boxed onToggle={toggle} />)

describe('subtasks at every depth (#4307)', () => {
  it('folds a subtask with subtasks and opens its tree, level by level', async () => {
    const { root, paint, walls, ceiling, primer, floor } = await renovate()
    const r = await view(root, [paint, floor])
    await waitFor(() => !!foldOf(paint), 'the fold on Paint')
    expect(foldOf(paint)!.getAttribute('aria-expanded')).toBe('false')
    expect(foldOf(floor)).toBeNull()
    expect(rowOf(walls)).toBeNull()
    await click(foldOf(paint)!)
    await waitFor(() => !!rowOf(walls) && !!rowOf(ceiling), 'Paint’s subtasks')
    expect(rowOf(walls)!.dataset.subtaskDepth).toBe('1')
    const order = [...document.querySelectorAll<HTMLElement>('[data-subtask-row]')].map((el) => el.dataset.subtaskRow)
    expect(order).toEqual([paint, walls, ceiling, floor])
    expect(rowOf(primer)).toBeNull()
    await click(foldOf(walls)!)
    await waitFor(() => rowOf(primer)?.dataset.subtaskDepth === '2', 'Primer two levels in')
    expect(rowOf(walls)!.querySelector('[data-move-handle]')).toBeNull()
    await click(foldOf(paint)!)
    await waitFor(() => !rowOf(walls) && !rowOf(primer), 'folded again')
    await r.unmount()
  })

  it('ticks a deeper subtask with the usual toggle', async () => {
    const { root, paint, walls, floor } = await renovate()
    const ticked: string[] = []
    const r = await view(root, [paint, floor], (t) => { ticked.push(t.id) })
    await waitFor(() => !!foldOf(paint), 'the fold')
    await click(foldOf(paint)!)
    await waitFor(() => !!rowOf(walls), 'Walls')
    await click(rowOf(walls)!.querySelector<HTMLButtonElement>('button[aria-pressed]')!)
    expect(ticked).toEqual([walls])
    await r.unmount()
  })

  it('hides a completed deeper subtask until Show, and starts folded when the task is shown again', async () => {
    const { root, paint, walls, ceiling, floor } = await renovate()
    await completeTask(ceiling)
    let r = await view(root, [paint, floor])
    await waitFor(() => !!foldOf(paint), 'the fold')
    await click(foldOf(paint)!)
    await waitFor(() => !!rowOf(walls), 'Walls')
    expect(rowOf(ceiling)!.hidden).toBe(true)
    expect(document.querySelector('[data-subtasks-done]')?.textContent).toContain('1')
    await r.unmount()
    r = await view(root, [paint, floor])
    await waitFor(() => !!foldOf(paint), 'the fold again')
    expect(foldOf(paint)!.getAttribute('aria-expanded')).toBe('false')
    expect(rowOf(walls)).toBeNull()
    await r.unmount()
  })
})
