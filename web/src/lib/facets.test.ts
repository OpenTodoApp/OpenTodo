// The facet model (OpenSpec change task-panel-facets, design D1; task-panel-timeline D5): the lines of a
// task in the list row's words, from fixtures.
import { beforeEach, describe, expect, it } from 'vitest'
import { setDateTime } from './dates'
import { facetsOf, type FacetContext } from './facets'
import { advanceStartClock } from './startClock'
import type { Label, Task } from './types'

const TODAY = '2026-10-14'
const base: Task = {
  id: 't', title: 'Report', description: '', project_id: null, parent_id: null, section_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 0, updated_at: 0, completed_at: null, deleted_at: null, recurrence: null, estimate_minutes: null, assignee_id: null, _clock: {},
} as unknown as Task
const ctx = (over: Partial<FacetContext> = {}): FacetContext => ({ local: null, projectName: 'Inbox', labels: [], reminders: 0, blockerTitles: [], blocks: 0, today: TODAY, ...over })
const texts = (parts: { text: string }[]) => parts.map((p) => p.text)
const label = (id: string, name: string): Label => ({ id, name, color: '#000', position: 0, created_at: 0, deleted_at: null, _clock: {} } as unknown as Label)

beforeEach(() => {
  setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 })
})

describe('facetsOf', () => {
  it('the empty task: Where the Inbox, When not scheduled, How a faint Priority (no priority), no Who', () => {
    const f = facetsOf(base, ctx())
    expect(texts(f.where)).toEqual(['Inbox'])
    expect(f.when).toEqual([expect.objectContaining({ id: 'due', text: 'Not scheduled', empty: true, segment: 'due' })])
    expect(texts(f.how)).toEqual(['Priority'])
    expect(f.how[0].empty).toBe(true)
    expect(f.who).toEqual([])
  })

  it('a span reads its range on the When line, not its start again (multi-day-tasks D2)', () => {
    const span = { ...base, start: '2026-11-03', due: { date: '2026-11-05' }, span: true } as Task
    const f = facetsOf(span, ctx({ local: { date: '2026-11-05' } }))
    expect(texts(f.when)[0]).toMatch(/3\s?–\s?5/)
    expect(f.when.some((p) => p.id === 'when')).toBe(false)
    const plain = facetsOf({ ...span, span: false }, ctx({ local: { date: '2026-11-05' } }))
    expect(plain.when.some((p) => p.id === 'when')).toBe(true)
  })

  it('the full task reads as its lines, the labels on their own (task-panel-timeline D5)', () => {
    const task = { ...base, priority: 2, due: { date: '2026-10-15', time: '09:00' }, recurrence: 'every 3 months', deadline: '2026-10-23', start: '2026-10-12', estimate_minutes: 120, assignee_id: 'me', blocked_by: ['b'] } as Task
    const f = facetsOf(task, ctx({
      local: { date: '2026-10-15', time: '09:00' }, projectName: 'Website launch', sectionName: 'Doing', reminders: 2,
      labels: [label('l1', 'finance'), label('l2', 'deck'), label('l3', 'deep-work')], assigneeName: 'You', blockerTitles: ['Collect the numbers'],
    }))
    expect(texts(f.where)).toEqual(['Website launch', 'Doing'])
    expect(f.where[1].sep).toBe('chevron')
    expect(texts(f.when)).toEqual(['Tomorrow 09:00–11:00', 'every 3 months', 'deadline Fri 23 Oct, 9 days', 'since Mon 12 Oct', '2 reminders'])
    expect(texts(f.how)).toEqual(['P2', '2h'])
    expect(texts(f.labels)).toEqual(['finance, deck, deep-work'])
    expect(f.labels[0].labels).toHaveLength(3)
    expect(texts(f.who)).toEqual(['You', 'waits for Collect the numbers'])
  })

  it('a completed task always names its section and assignee, Unassigned when none', () => {
    const done = { ...base, completed_at: 99 } as Task
    const f = facetsOf(done, ctx())
    expect(texts(f.where)).toEqual(['Inbox', 'No section'])
    expect(texts(f.who)).toEqual(['Unassigned'])
    expect(f.who[0].empty).toBe(true)
    const withPerson = facetsOf(done, ctx({ sectionName: 'Garden', assigneeName: 'Mei Lin' }))
    expect(texts(withPerson.where)).toEqual(['Inbox', 'Garden'])
    expect(texts(withPerson.who)).toEqual(['Mei Lin'])
  })

  it('tracked time is the last part of How; no labels means no Labels line', () => {
    const f = facetsOf({ ...base, priority: 2, estimate_minutes: 120 } as Task, ctx({ trackedText: '35m tracked' }))
    expect(texts(f.how)).toEqual(['P2', '2h', '35m tracked'])
    expect(f.how[2].id).toBe('tracked')
    expect(f.labels).toEqual([])
    expect(texts(facetsOf(base, ctx({ revealed: new Set(['labels']) })).labels)).toEqual(['Labels'])
  })

  it('a timed due with an estimate shows the planned block, as the calendar does (GitHub issue 356)', () => {
    const at = (time: string, estimate: number | null, zoneCity?: string) =>
      texts(facetsOf({ ...base, due: { date: '2026-10-15', time }, estimate_minutes: estimate } as Task, ctx({ local: { date: '2026-10-15', time }, zoneCity })).when)[0]
    expect(at('12:00', 90)).toBe('Tomorrow 12:00–13:30')
    expect(at('12:00', null)).toBe('Tomorrow 12:00')
    expect(at('15:00', 60, 'New York')).toBe('Tomorrow 15:00–16:00 New York')
    expect(at('23:30', 120)).toBe('Tomorrow 23:30–23:59')
    expect(texts(facetsOf({ ...base, due: { date: '2026-10-15' }, estimate_minutes: 90 } as Task, ctx({ local: { date: '2026-10-15' } })).when)[0]).toBe('Tomorrow')
  })

  it('a completed task ends its When line with when it was completed (completed-at-edit)', () => {
    const at = new Date(2026, 9, 12, 14, 5).getTime()
    const f = facetsOf({ ...base, completed_at: at } as Task, ctx())
    expect(f.when.at(-1)).toEqual({ id: 'completed', text: expect.stringMatching(/^completed .*12 Oct.*14:05$/) })
    expect(facetsOf(base, ctx()).when.some((p) => p.id === 'completed')).toBe(false)
  })

  it('a future start reads "from", a past one "since", a parked task "Someday"', () => {
    expect(texts(facetsOf({ ...base, start: '2026-10-20' } as Task, ctx()).when)).toContain('from Tue 20 Oct')
    expect(texts(facetsOf({ ...base, start: '2026-10-10' } as Task, ctx()).when)).toContain('since Sat 10 Oct')
    expect(texts(facetsOf({ ...base, start: 'someday' } as Task, ctx()).when)).toContain('Someday')
  })

  it('a start time follows the date, "from" until that time (start-time D3)', () => {
    expect(texts(facetsOf({ ...base, start: '2026-10-20', start_time: '09:00' } as Task, ctx()).when)).toContain('from Tue 20 Oct 09:00')
    expect(texts(facetsOf({ ...base, start: '2026-10-10', start_time: '09:00' } as Task, ctx()).when)).toContain('since Sat 10 Oct 09:00')
    advanceStartClock([], new Date('2026-10-14T08:00:00').getTime())
    expect(texts(facetsOf({ ...base, start: TODAY, start_time: '09:00' } as Task, ctx()).when).some((w) => w.startsWith('from '))).toBe(true)
    advanceStartClock([], Date.now())
  })

  it('an overdue deadline has the overdue tone; today and evening read as the row does', () => {
    const late = facetsOf({ ...base, deadline: '2026-10-11' } as Task, ctx()).when.find((p) => p.id === 'deadline')!
    expect(late.text).toBe('deadline Sun 11 Oct, 3 days over')
    expect(late.tone).toBe('overdue')
    const evening = facetsOf({ ...base, due: { date: TODAY }, evening: true, recurrence: 'every day' } as Task, ctx({ local: { date: TODAY } }))
    expect(texts(evening.when).slice(0, 3)).toEqual(['Today', 'evening', 'every day'])
  })

  it('a zoned due carries its city; a floating one does not', () => {
    expect(texts(facetsOf(base, ctx({ local: { date: '2026-10-15', time: '15:00' }, zoneCity: 'New York' })).when)[0]).toBe('Tomorrow 15:00 New York')
    expect(texts(facetsOf(base, ctx({ local: { date: '2026-10-15', time: '15:00' } })).when)[0]).toBe('Tomorrow 15:00')
  })

  it('properties revealed by Add show as empty parts; a subtask reads "under" its parent; the origin is fixed without a link', () => {
    const f = facetsOf({ ...base, parent_id: 'p' } as Task, ctx({ parentTitle: 'Plan the trip', originText: 'Email', originLinked: false, revealed: new Set(['estimate', 'deadline']) }))
    expect(texts(f.where)).toEqual(['Inbox', 'under Plan the trip', 'Email'])
    expect(f.where[2].fixed).toBe(true)
    expect(f.how.find((p) => p.id === 'estimate')).toMatchObject({ empty: true })
    expect(f.when.find((p) => p.id === 'deadline')).toMatchObject({ empty: true, segment: 'deadline' })
  })

  it('several blockers are counted, and dependents read "blocks n"', () => {
    const f = facetsOf(base, ctx({ blockerTitles: ['A', 'B'], blocks: 2 }))
    expect(texts(f.who)).toEqual(['waits for 2 tasks', 'blocks 2'])
  })
})
