// The sidebar's counts count the rows at the top of a list (OpenSpec change count-top-level-tasks):
// the Inbox and a project nest subtasks under their task, so a task with its subtasks counts once;
// Today and Assigned to me list every task on its own row, so every task counts there.
import { describe, expect, it } from 'vitest'
import { countLookups, patchSidebarCounts, sidebarCounts, type SidebarCounts } from './sidebarCounts'
import { openTopLevelCountsByProject } from './liveTasks'
import type { Task } from './types'

const TODAY = '2026-10-14'
const NONE: ReadonlySet<string> = new Set()
let n = 0
function task(over: Partial<Task> = {}): Task {
  n++
  return {
    id: over.id ?? `t${n}`, title: `Task ${n}`, notes: '', project_id: null, section_id: null, parent_id: null, position: n,
    priority: 4, due: null, deadline: null, start: null, labels: [], completed_at: null, deleted_at: null, created_at: n, updated_at: n,
    assignee_id: null, ...over,
  } as Task
}

/** The report of issue 2807: one task, two subtasks, and three and one subtasks under those. */
function family(over: Partial<Task> = {}): Task[] {
  const top = task({ id: 'top', ...over })
  const a = task({ id: 'a', parent_id: 'top', ...over })
  const b = task({ id: 'b', parent_id: 'top', ...over })
  return [top, a, b, ...['a1', 'a2', 'a3'].map((id) => task({ id, parent_id: 'a', ...over })), task({ id: 'b1', parent_id: 'b', ...over })]
}

const counts = (tasks: Task[]) => sidebarCounts(tasks, TODAY, 'me', countLookups(tasks, NONE))
const shape = (c: SidebarCounts) => ({ inbox: [...c.inbox].sort(), today: c.today, assigned: c.assigned, own: Object.fromEntries(c.own) })

describe('sidebar counts of top-level tasks', () => {
  it('a task with six open nested subtasks counts once in the Inbox', () => {
    expect(shape(counts(family()))).toMatchObject({ inbox: ['top'] })
  })

  it('a task with its subtasks counts once in its project, in the sidebar and the Sub-projects rows', () => {
    const tasks = family({ project_id: 'p' })
    expect(counts(tasks).own.get('p')).toBe(1)
    expect(openTopLevelCountsByProject(tasks).get('p')).toBe(1)
  })

  it('a subtask whose parent is done, or in another project, is a top-level row and counts', () => {
    const done = task({ id: 'done', completed_at: 1 })
    const loose = task({ id: 'loose', parent_id: 'done' })
    const elsewhere = task({ id: 'elsewhere', project_id: 'q' })
    const moved = task({ id: 'moved', project_id: 'p', parent_id: 'elsewhere' })
    const tasks = [done, loose, elsewhere, moved]
    expect(shape(counts(tasks))).toMatchObject({ inbox: ['loose'], own: { p: 1, q: 1 } })
    expect(Object.fromEntries(openTopLevelCountsByProject(tasks))).toEqual({ p: 1, q: 1 })
  })

  it('Today and Assigned to me list each task on its own row, so each counts', () => {
    const c = counts(family({ project_id: 'p', due: { date: TODAY }, assignee_id: 'me' }))
    expect([c.today, c.assigned, c.own.get('p')]).toEqual([7, 7, 1])
  })

  it('completing the parent brings its subtasks to the top: worked out in full, and they count', () => {
    const before = family()
    const prev = counts(before)
    const after = before.map((x) => (x.id === 'top' ? { ...x, completed_at: 1 } : x))
    const changes = [{ id: 'top', before: before[0], after: after[0] }]
    expect(patchSidebarCounts(prev, changes, after, TODAY, 'me', countLookups(after, NONE))).toBeNull()
    expect(shape(counts(after)).inbox).toEqual(['a', 'b'])
  })

  it('a subtask added under an Inbox task is followed row by row and changes no count', () => {
    const before = family()
    const prev = counts(before)
    const added = task({ id: 'b2', parent_id: 'b' })
    const after = [...before, added]
    const next = patchSidebarCounts(prev, [{ id: 'b2', before: undefined, after: added }], after, TODAY, 'me', countLookups(after, NONE))
    expect(next && shape(next)).toEqual(shape(counts(after)))
    expect(next!.inbox.size).toBe(1)
  })
})
