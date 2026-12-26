import { describe, expect, it } from 'vitest'
import { assignedToOthersOnly, isAssignedTo, taskPeople } from './people'
import vectors from './people.vectors.json'

describe('task people (multiple-assignees)', () => {
  it('follows the shared vectors', () => {
    for (const v of vectors.people) expect(taskPeople(v)).toEqual(v.want)
    for (const v of vectors.othersOnly) expect(assignedToOthersOnly(v, v.me)).toBe(v.want)
  })
  it('counts a co-assignee as assigned', () => {
    expect(isAssignedTo({ assignee_id: 'a', co_assignees: ['b'] }, 'b')).toBe(true)
    expect(isAssignedTo({ assignee_id: 'a' }, null)).toBe(false)
  })
})
