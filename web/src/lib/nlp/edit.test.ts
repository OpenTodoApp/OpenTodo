// Parsing while editing a title (OpenSpec change smart-title-tokens, design D5).
import { describe, expect, it } from 'vitest'
import { dueOnTaskDay, editPlan, onTaskDay, parseEdit, unchangedSpans } from './edit'

const ctx = { today: '2026-10-09', languages: ['en'], projects: [{ id: 'p-work', name: 'Work' }] }
const task = { title: 'Call the bank', project_id: null }

describe('parseEdit', () => {
  it('reads only the text typed in this edit', () => {
    const r = parseEdit('Call the bank', 'Call the bank tomorrow p1', ctx)
    expect(r).toMatchObject({ title: 'Call the bank', due: { date: '2026-10-10' }, priority: 1 })
  })

  it('never re-reads the old title: "Review may report" + " draft" has no date', () => {
    const r = parseEdit('Review may report', 'Review may report draft', ctx)
    expect(r.due).toBeNull()
    expect(r.title).toBe('Review may report draft')
    expect(r.chips).toEqual([])
  })

  it('finds a token typed in the middle', () => {
    const r = parseEdit('Call the bank', 'Call #Work the bank', ctx)
    expect(r.projectId).toBe('p-work')
    expect(r.title).toBe('Call the bank')
  })

  it('the unchanged spans are the common prefix and suffix', () => {
    expect(unchangedSpans('abc', 'abXc')).toEqual([{ start: 0, end: 2, text: 'ab' }, { start: 3, end: 4, text: 'c' }])
    expect(unchangedSpans('', 'new')).toEqual([])
  })
})

describe('editPlan', () => {
  it('overwrites scalar fields, moves on a project token, adds label names, keeps reminders', () => {
    const r = parseEdit('Call the bank', 'Call the bank #Work @errand friday p2 +30m remind me at 9', ctx)
    const plan = editPlan(task, r)
    expect(plan.patch).toMatchObject({ project_id: 'p-work', priority: 2, estimate_minutes: 30 })
    expect(plan.patch.title).toBeUndefined()
    expect(plan.patch.due).toBeTruthy()
    expect(plan.labels).toEqual(['errand'])
    expect(plan.reminders).toHaveLength(1)
  })

  it('a plain rename writes only the title', () => {
    expect(editPlan(task, parseEdit('Call the bank', 'Call the bank again', ctx))).toEqual({ patch: { title: 'Call the bank again' }, labels: [], reminders: [] })
  })
})

// A time typed alone keeps the task's date (#2378). Friday 2026-10-09; the task is due Friday 2026-10-16.
describe('a time alone on a task that has a date', () => {
  const at = (now: string) => ({ ...ctx, now })
  const friday = { date: '2026-10-16' }
  const plan = (draft: string, now: string, due: { date: string; time?: string; tz?: string } | null) =>
    editPlan(task, onTaskDay(parseEdit('Call Anna', draft, at(now)), due))

  it('keeps the date and sets the time', () => {
    const r = onTaskDay(parseEdit('Call Anna', 'Call Anna at 9', at('08:00')), friday)
    expect(r.due).toEqual({ date: '2026-10-16', time: '09:00' })
    expect(r.chips.find((c) => c.kind === 'due')?.value).toEqual({ date: '2026-10-16', time: '09:00' })
    expect(editPlan(task, r)).toMatchObject({ patch: { title: 'Call Anna', due: { date: '2026-10-16', time: '09:00' } }, timeOnly: true })
  })

  it('replaces an existing time on the same date', () => {
    expect(plan('Call Anna 16:30', '08:00', { date: '2026-10-16', time: '09:00' }).patch.due).toEqual({ date: '2026-10-16', time: '16:30' })
  })

  it('a time already past today stays on the future date (not tomorrow)', () => {
    expect(plan('Call Anna at 9', '10:00', friday).patch.due).toEqual({ date: '2026-10-16', time: '09:00' })
  })

  it('a day word still changes the date', () => {
    expect(plan('Call Anna tomorrow at 9', '08:00', friday)).toMatchObject({ patch: { due: { date: '2026-10-10', time: '09:00' } } })
    expect(plan('Call Anna tomorrow at 9', '08:00', friday).timeOnly).toBeUndefined()
    expect(plan('Call Anna monday', '08:00', friday).patch.due).toEqual({ date: '2026-10-12' })
    expect(plan('Call Anna tonight at 7pm', '08:00', friday).patch.due).toEqual({ date: '2026-10-09', time: '19:00' })
  })

  it('a time that fixes its own date (in 2 hours) and a recurrence still move it', () => {
    expect(plan('Call Anna in 2 hours', '10:00', friday).patch.due).toEqual({ date: '2026-10-09', time: '12:00' })
    expect(plan('Call Anna every day at 9', '08:00', friday).patch).toMatchObject({ due: { date: '2026-10-09', time: '09:00' }, recurrence: 'every day' })
  })

  it('a task without a date keeps the quick-add rule: today, or tomorrow once the time has passed', () => {
    expect(plan('Call Anna at 9', '08:00', null)).toMatchObject({ patch: { due: { date: '2026-10-09', time: '09:00' } }, timeOnly: true })
    expect(plan('Call Anna at 9', '10:00', null).patch.due).toEqual({ date: '2026-10-10', time: '09:00' })
  })

  it('a zoned due keeps the date the viewer sees and becomes floating', () => {
    expect(dueOnTaskDay({ date: '2026-10-09', time: '09:00' }, true, { date: '2026-10-16', time: '23:30', tz: 'UTC' }).date).toMatch(/^2026-10-1[67]$/)
    expect(dueOnTaskDay({ date: '2026-10-09', time: '09:00' }, true, { date: '2026-10-16', time: '23:30', tz: 'UTC' }).tz).toBeUndefined()
  })

  it('"9-10" is not a time range and sets no due', () => {
    expect(parseEdit('Call Anna', 'Call Anna 9-10', at('08:00')).due).toBeNull()
  })
})
