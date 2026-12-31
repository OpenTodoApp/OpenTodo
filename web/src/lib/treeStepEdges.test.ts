import { describe, expect, it } from 'vitest'
import { treeStepEdges } from './move'
import { buildTree } from './tree'
import type { Section, Task } from './types'

// #4191: the row menu's Move up / Move down come from the list's own tree, not a read of the project.
const task = (id: string, position: number, extra: Partial<Task> = {}) => ({ id, position, project_id: 'p', parent_id: null, section_id: null, completed_at: null, deleted_at: null, ...extra }) as unknown as Task
const tree = (tasks: Task[]) => buildTree(tasks)
const sections = new Map<string, Section>([['s', { id: 's', project_id: 'p' } as Section]])

describe('treeStepEdges', () => {
  it('first and last among the open tasks of the same section', () => {
    const t = tree([task('a', 1), task('b', 2), task('c', 3), task('d', 1, { section_id: 's' })])
    expect(treeStepEdges(t, 'a', sections)).toEqual({ first: true, last: false })
    expect(treeStepEdges(t, 'c', sections)).toEqual({ first: false, last: true })
    expect(treeStepEdges(t, 'd', sections)).toEqual({ first: true, last: true })
  })

  it('a completed task kept in place is no neighbour, and has no edges itself', () => {
    const t = tree([task('a', 1), task('b', 2), task('c', 3, { completed_at: 5 })])
    expect(treeStepEdges(t, 'b', sections)).toEqual({ first: false, last: true })
    expect(treeStepEdges(t, 'c', sections)).toBeNull()
  })

  it('a subtask among its parent’s children', () => {
    const t = tree([task('a', 1), task('x', 2, { parent_id: 'a' }), task('y', 1, { parent_id: 'a' })])
    expect(treeStepEdges(t, 'x', sections)).toEqual({ first: false, last: true })
  })
})
