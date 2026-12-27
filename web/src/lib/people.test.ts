import { describe, expect, it } from 'vitest'
import { assignedToOthersOnly, isAssignedTo, outsideNames, taskPeople, waitingDays, waitingOn } from './people'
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

describe('people outside the app (people-outside-the-app D1)', () => {
  it('reads the name trimmed, and none for blank or an unreadable encrypted name', () => {
    expect(waitingOn({ waiting_on: '  Marco ' })).toBe('Marco')
    expect(waitingOn({ waiting_on: '   ' })).toBeNull()
    expect(waitingOn({})).toBeNull()
    expect(waitingOn({ waiting_on: 'x', _e2ee: { raw: { waiting_on: 'v1:…' } } })).toBeNull()
  })
  it('counts whole days since it started, 0 on the day or for a bad date', () => {
    expect(waitingDays({ waiting_since: '2026-12-24' }, '2026-12-27')).toBe(3)
    expect(waitingDays({ waiting_since: '2026-12-27' }, '2026-12-27')).toBe(0)
    expect(waitingDays({ waiting_since: '2026-12-28' }, '2026-12-27')).toBe(0)
    expect(waitingDays({ waiting_since: 'soon' }, '2026-12-27')).toBe(0)
    expect(waitingDays({}, '2026-12-27')).toBe(0)
  })
  it('suggests each name once whatever its case, most used first, leaving deleted tasks out', () => {
    expect(outsideNames([{ waiting_on: 'Bank' }, { waiting_on: 'marco' }, { waiting_on: 'Marco' }, { waiting_on: 'Luca', deleted_at: 1 }, { waiting_on: '' }])).toEqual(['marco', 'Bank'])
  })
})
