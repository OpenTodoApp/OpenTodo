import { describe, expect, it } from 'vitest'
import type { Task } from '../../lib/types'
import { flatItems } from '../../ui'
import { bulkMenuGroups } from './BulkActions'

// Copy subtasks to project in the task menu (copy-subtasks, #2738).

const task = { id: 't1', title: 'Lasagna', project_id: null, labels: [], completed_at: null, deleted_at: null } as unknown as Task
const handlers = { review: () => {}, pickDate: () => {} }
const ids = (subtasks: boolean) => flatItems(bulkMenuGroups(['t1'], { tasks: [task], subtasks, labels: [], projects: [], sections: [], memberships: new Map(), runningTask: null }, handlers)).map((i) => i.id)

describe('Copy subtasks to project', () => {
  it('is offered for a task with open subtasks, next to Move to project', () => {
    const list = ids(true)
    expect(list.indexOf('copy-subtasks')).toBe(list.indexOf('move') + 1)
  })

  it('is not offered without open subtasks', () => {
    expect(ids(false)).not.toContain('copy-subtasks')
  })
})
