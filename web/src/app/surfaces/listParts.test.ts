// A native row's details (OpenSpec change native-row-details): a shell that lists `row-details`
// gets the rest of Show on rows after the phone row's facts, and in Detailed every fact and the
// start of the notes; an older shell gets the phone row's facts only, as before.
import { describe, expect, it } from 'vitest'
import { validate } from '../../generated/bridgeSchema'
import type { ListRow } from '../../lib/listGroups'
import type { Project, RowProperty, Task } from '../../lib/types'
import { nextFlowView } from '../../lib/useFlow'
import { rowView, type RowDetails, type RowInput } from './listParts'

const TODAY = '2026-10-14'
const work = { id: 'p1', name: 'Work', color: 'blue' } as Project
const dateTime = { order: 'MD', hour12: false, weekStart: 1 } as unknown as RowInput['dateTime']
const input = (patch: Partial<RowInput> = {}): RowInput => ({
  today: TODAY, zone: 'UTC', dateTime, projectMap: new Map([[work.id, work]]), labelMap: new Map(), progress: new Map(), showProject: true, ...patch,
})
const details = (layout: RowDetails['layout']): RowDetails => ({ layout, assignee: (task) => (task.assignee_id === 'u1' ? 'You' : null) })
const row = (patch: Partial<Task>): ListRow => ({
  task: { id: 't', title: 'Write the report', priority: 4, project_id: work.id, due: { date: TODAY }, ...patch } as Task,
  depth: 0, parent: null, hasChildren: false, collapsed: false, breadcrumb: null,
})
const full = row({
  estimate_minutes: 90, energy: 'deep', assignee_id: 'u1', start: '2026-10-01',
  origin: { kind: 'email', title: 'Q4 numbers' } as Task['origin'],
  description: '# Outline\n- numbers from **finance**\n- notes from Lisbon',
})
const kinds = (v: ReturnType<typeof rowView>) => v.facts.map((f) => f.kind)

describe('a native row', () => {
  it('keeps an unavailable primary separate from a secondary Delete and hides read-only gestures', () => {
    const swipes = { left: ['schedule', 'delete'], right: ['complete'] } as const
    const done = row({ completed_at: 1 })
    const v = rowView(done, input({ swipes }))
    expect(v.swipeLeft?.primary).toBeUndefined()
    expect(v.swipeLeft?.more[0]?.id).toBe('delete')
    expect(v.swipeRight?.primary?.action).toBe('reopen')
    expect(validate('ShellRowView', v)).toBeNull()
    const locked = rowView(full, input({ swipes, readOnly: true }))
    expect(locked.actions).toEqual([])
    expect(locked.swipeRight).toBeUndefined()
    expect(locked.swipeLeft).toBeUndefined()
  })

  it('requires the same id, intent and label limits as other row actions', () => {
    const max = { id: 'a'.repeat(60), action: 'b'.repeat(40), label: 'c'.repeat(200) }
    expect(validate('ShellSwipeAction', max)).toBeNull()
    for (const field of ['id', 'action', 'label'] as const) {
      expect(validate('ShellSwipeAction', { ...max, [field]: max[field] + 'x' })).not.toBeNull()
      if (field !== 'label') expect(validate('ShellSwipeAction', { ...max, [field]: '' })).not.toBeNull()
    }
    const v = rowView(full, input({ swipes: { left: ['delete', 'tomorrow', 'move'], right: [] } }))
    expect(v.swipeLeft?.primary).toMatchObject({ action: 'delete', destructive: true })
    expect(v.swipeLeft?.more.map(a => a.id)).toEqual(['tomorrow', 'move'])
  })

  it('sends each configured picker and quick action for this row in the chosen order', () => {
    const v = rowView(full, input({ swipes: { left: ['priority', 'edit-title', 'labels'], right: ['duplicate', 'next-week', 'move'] } }))
    const left = v.swipeLeft!, right = v.swipeRight!
    const actions = [left.primary!, ...left.more, right.primary!, ...right.more]
    expect(actions.map(a => a.id)).toEqual(['priority', 'edit-title', 'labels', 'duplicate', 'next-week', 'move'])
    expect(actions.map(a => a.sheet ?? a.action)).toEqual(['priority', 'edit-title', 'labels', 'duplicate', 'swipe-next-week', 'move'])
    expect(validate('ShellRowView', v)).toBeNull()
  })

  it('asks for the whole title while Show full task titles is on (full-task-titles)', () => {
    expect(rowView(full, input()).fullTitle).toBeUndefined()
    expect(rowView(full, input({ fullTitles: true })).fullTitle).toBe(true)
  })

  it('sends an older shell the phone row’s facts only', () => {
    const v = rowView(full, input())
    expect(kinds(v)).toEqual(['due', 'project'])
    expect(v.detailed).toBeUndefined()
    expect(v.notes).toBeUndefined()
    expect(validate('ShellRowView', v)).toBeNull()
  })

  it('adds start, estimate, energy, assignee and origin after them (native-row-details D1)', () => {
    const v = rowView(full, input({ details: details('line') }))
    expect(kinds(v)).toEqual(['due', 'project', 'start', 'estimate', 'energy', 'assignee', 'origin'])
    expect(v.facts.slice(3).map((f) => f.text)).toEqual(['1h 30m', 'Deep', 'You', 'Email'])
    expect(v.a11y).toContain('Estimate 1h 30m')
    expect(v.a11y).toContain('Deep energy')
    // One line: no notes, no Detailed.
    expect(v.detailed).toBeUndefined()
    expect(v.notes).toBeUndefined()
    expect(validate('ShellRowView', v)).toBeNull()
  })

  it('leaves out what Show on rows hides', () => {
    const hidden: RowProperty[] = ['start', 'estimate', 'energy', 'assignee', 'origin', 'notes']
    const v = rowView(full, input({ details: details('detailed'), hidden }))
    expect(kinds(v)).toEqual(['due', 'project'])
    expect(v.notes).toBeUndefined()
  })

  it('in Detailed sends the start of the notes as plain text (native-row-details D2)', () => {
    const v = rowView(full, input({ details: details('detailed') }))
    expect(v.detailed).toBe(true)
    expect(v.notes).toBe('Outline · numbers from finance · notes from Lisbon')
    expect(validate('ShellRowView', v)).toBeNull()
  })

  it('sends no notes it cannot decrypt', () => {
    const locked = row({ description: 'enc:v1:abc' })
    expect(rowView(locked, input({ details: details('detailed') })).notes).toBeUndefined()
    const raw = row({ description: 'Secret', _e2ee: { raw: { description: 'enc:v1:abc' } } } as Partial<Task>)
    expect(rowView(raw, input({ details: details('detailed') })).notes).toBeUndefined()
  })

  it('keeps every fact in Detailed, beyond the phone row’s four', () => {
    const many = row({ ...full.task, deadline: '2026-10-20', recurrence: 'every week', labels: [] })
    const v = rowView({ ...many }, input({ details: details('detailed'), progress: new Map([['t', { done: 1, total: 2 }]]) }))
    expect(kinds(v)).toEqual(['due', 'deadline', 'subtasks', 'repeat', 'project', 'start', 'estimate', 'energy', 'assignee', 'origin'])
    expect(validate('ShellRowView', v)).toBeNull()
  })
})

// #4049: in a Sequential project the steps after the first are dimmed and say after which step, as the web row.
describe('a native row in a sequential project', () => {
  const paint = { id: 'p2', name: 'Paint the fence', color: 'green', flow_mode: 'sequential' } as Project
  const steps = ['Choose paint', 'Buy paint', 'Paint the fence'].map((title, i) =>
    ({ id: `s${i}`, title, priority: 4, project_id: paint.id, child_order: i, created_at: i }) as unknown as Task)
  const flow = nextFlowView(null, steps, [paint], [], TODAY)
  const view = (task: Task) => rowView({ ...row({}), task }, input({ projectMap: new Map([[paint.id, paint]]), flow, showProject: false }))

  it('leaves the first step as it is', () => {
    const v = view(steps[0])
    expect(v.waiting).toBeUndefined()
    expect(kinds(v)).not.toContain('waits')
  })

  it('dims a later step and names the step it waits for first', () => {
    const v = view(steps[1])
    expect(v.waiting).toBe(true)
    expect(v.facts[0]).toEqual({ kind: 'waits', text: 'After Choose paint' })
    expect(v.a11y).toContain('Waits for the previous step: Choose paint')
    expect(validate('ShellRowView', v)).toBeNull()
    expect(view(steps[2]).facts[0]?.text).toBe('After Choose paint')
  })

  it('does not wait once done, nor without the flow', () => {
    expect(view({ ...steps[1], completed_at: 1 } as Task).waiting).toBeUndefined()
    expect(rowView({ ...row({}), task: steps[1] }, input()).waiting).toBeUndefined()
  })
})
