import { describe, expect, it } from 'vitest'
import { alwaysParts, defaultLayout, movedField, offeredPart, serialize, sortParts, TASK_FIELDS, taskFieldsOf, withMode } from './taskFields'

describe('taskFieldsOf', () => {
  it('reads nothing stored as the default: Do, Reminder and Project always', () => {
    const l = taskFieldsOf({})
    expect(l.chosen).toBe(false)
    expect(l.order).toEqual([...TASK_FIELDS])
    expect([...alwaysParts(l)]).toEqual(['due', 'reminders', 'project'])
  })

  it('reads the order and the modes; missing fields follow in the default order with their default mode', () => {
    const l = taskFieldsOf({ task_fields: '+start,+do,+deadline,+labels,-energy' })
    expect(l.chosen).toBe(true)
    expect(l.order.slice(0, 6)).toEqual(['start', 'do', 'deadline', 'labels', 'energy', 'sector'])
    expect(l.order).toHaveLength(TASK_FIELDS.length)
    expect(l.mode.energy).toBe('hidden')
    expect(l.mode.reminder).toBe('always')
    expect(l.mode.priority).toBe('set')
    expect(offeredPart(l, 'energy')).toBe(false)
    expect(offeredPart(l, 'estimate')).toBe(true)
  })

  it('ignores unknown and repeated ids', () => {
    const l = taskFieldsOf({ task_fields: 'mood,+deadline,-deadline,priority' })
    expect(l.order.slice(0, 2)).toEqual(['deadline', 'priority'])
    expect(l.mode.deadline).toBe('always')
  })
})

describe('serialize', () => {
  it('stores the default as empty', () => {
    expect(serialize(defaultLayout())).toBe('')
  })

  it('stores the whole list with its signs', () => {
    const l = withMode(defaultLayout(), 'energy', 'hidden')
    const s = serialize(l)
    expect(s.split(',')).toHaveLength(TASK_FIELDS.length)
    expect(s.startsWith('+do,sector,start,')).toBe(true)
    expect(s).toContain('-energy')
    expect(taskFieldsOf({ task_fields: s }).mode).toEqual(l.mode)
  })
})

describe('movedField', () => {
  it('moves by one or by a drag distance, and refuses past an end', () => {
    const l = defaultLayout()
    expect(movedField(l, 'deadline', -1)!.order.slice(0, 4)).toEqual(['do', 'sector', 'deadline', 'start'])
    expect(movedField(l, 'labels', -12)!.order[0]).toBe('labels')
    expect(movedField(l, 'do', -1)).toBeNull()
    expect(movedField(l, 'parent', 1)).toBeNull()
  })
})

describe('sortParts', () => {
  it('follows the order and keeps a part that is not a field after the one before it', () => {
    const l = taskFieldsOf({ task_fields: 'deadline,do' })
    const parts = ['due', 'evening', 'deadline', 'completed'].map((id) => ({ id }))
    expect(sortParts(l, parts, (p) => p.id).map((p) => p.id)).toEqual(['deadline', 'completed', 'due', 'evening'])
  })
})
