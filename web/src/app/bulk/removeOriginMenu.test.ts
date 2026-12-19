// Remove origin for a multi-selection (OpenSpec change import-origin-quiet, D2; #3018):
// offered while two or more editable tasks are ticked and one has an origin.
import { describe, expect, it } from 'vitest'
import type { Membership, Task } from '../../lib/types'
import { removeOriginItem } from './BulkActions'

const none = new Map<string, Membership>()
const task = (id: string, over: Partial<Task> = {}) => ({ id, project_id: null, ...over }) as Task
const origin = { kind: 'import' as const, provider: 'todoist', id: 'x' }

describe('Remove origin in the bulk menu', () => {
  it('is offered for several tasks when one has an origin', () => {
    expect(removeOriginItem(['a', 'b'], { tasks: [task('a', { origin }), task('b')], memberships: none }).map((i) => i.label)).toEqual(['Remove origin'])
  })

  it('is not offered for one task, tasks without an origin, or a viewer’s task', () => {
    expect(removeOriginItem(['a'], { tasks: [task('a', { origin })], memberships: none })).toEqual([])
    expect(removeOriginItem(['a', 'b'], { tasks: [task('a'), task('b')], memberships: none })).toEqual([])
    const viewer = new Map<string, Membership>([['p1', { projectId: 'p1', role: 'viewer', ownerId: 'o', members: [] }]])
    expect(removeOriginItem(['a', 'b'], { tasks: [task('a', { origin, project_id: 'p1' }), task('b')], memberships: viewer })).toEqual([])
  })
})
