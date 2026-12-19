// "Create “…”" in the Move picker (OpenSpec change move-to-new-project, #2994).
import { describe, expect, it } from 'vitest'
import type { Task } from '../../lib/types'
import { flatItems } from '../../ui'
import { bulkMenuGroups } from './BulkActions'

const task = { id: 't1', title: 'Plan the move', project_id: null, labels: [], completed_at: null, deleted_at: null } as unknown as Task

describe('Move to project offers a new project', () => {
  it('the picker creates from the typed name', () => {
    const items = flatItems(bulkMenuGroups(['t1'], { tasks: [task], labels: [], projects: [], sections: [], memberships: new Map(), runningTask: null }, { review: () => {}, pickDate: () => {} }))
    const move = items.find((i) => i.id === 'move')
    expect(move?.kind).toBe('picker')
    expect(typeof (move as Extract<typeof move, { kind: 'picker' }>)!.picker.onCreate).toBe('function')
  })
})
