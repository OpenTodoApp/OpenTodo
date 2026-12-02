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

// A time typed alone keeps a date after today (title-time-keeps-date, #2378). Friday 2026-10-09; the task is due Friday 2026-10-16.
describe('a time alone on a task that has a date', () => {
  type D = { date: string; time?: string; tz?: string }
  const at = (now: string, dayStart?: number) => ({ ...ctx, now, ...(dayStart ? { dayStart } : {}) })
  const friday = { date: '2026-10-16' }
  const view = (draft: string, now: string, due: D | null, dayStart?: number) => onTaskDay(parseEdit('Call Anna', draft, at(now, dayStart)), due, ctx.today)
  const plan = (draft: string, now: string, due: D | null, dayStart?: number) => editPlan(task, view(draft, now, due, dayStart))
  const written = (draft: string, now: string, due: D | null, dayStart?: number) => {
    const p = plan(draft, now, due, dayStart)
    return p.patch.due && dueOnTaskDay(p.patch.due, due, { timeOnly: p.timeOnly, deadline: p.patch.deadline, today: ctx.today, zone: 'UTC' })
  }

  it('keeps a later date and sets the time; the chip shows that date', () => {
    const r = view('Call Anna at 9', '08:00', friday)
    expect(r.due).toEqual({ date: '2026-10-16', time: '09:00' })
    expect(r.chips.find((c) => c.kind === 'due')?.value).toEqual({ date: '2026-10-16', time: '09:00' })
    expect(editPlan(task, r)).toMatchObject({ patch: { title: 'Call Anna', due: { date: '2026-10-16', time: '09:00' } }, timeOnly: true })
    expect(written('Call Anna at 9', '08:00', friday)).toEqual({ date: '2026-10-16', time: '09:00' })
  })

  it('replaces an existing time on the same date', () => {
    expect(written('Call Anna 16:30', '08:00', { date: '2026-10-16', time: '09:00' })).toEqual({ date: '2026-10-16', time: '16:30' })
  })

  it('a time already past today stays on the future date (not tomorrow)', () => {
    expect(written('Call Anna at 9', '10:00', friday)).toEqual({ date: '2026-10-16', time: '09:00' })
  })

  it('a task due today or overdue gets the quick-add day: today, or tomorrow once the time has passed', () => {
    expect(written('Call Anna at 9', '08:00', { date: '2026-10-09' })).toEqual({ date: '2026-10-09', time: '09:00' })
    expect(written('Call Anna at 9', '10:00', { date: '2026-10-09', time: '15:00' })).toEqual({ date: '2026-10-10', time: '09:00' })
    expect(written('Call Anna at 9', '08:00', { date: '2026-10-02' })).toEqual({ date: '2026-10-09', time: '09:00' })
    expect(written('Call Anna at 9', '10:00', { date: '2026-10-02' })).toEqual({ date: '2026-10-10', time: '09:00' })
  })

  it('the logical day: day start 04:00 at 00:30 (still Friday), on a task due Saturday, `at 2am` is never in the past', () => {
    // The calendar date is Saturday 2026-10-10, so the task's date is the logical tomorrow and is kept: 02:00 is still ahead.
    expect(written('Call Anna at 2am', '00:30', { date: '2026-10-10' }, 240)).toEqual({ date: '2026-10-10', time: '02:00' })
    // A task due on the logical today: 2am of the logical today has passed, so the next 2am still ahead.
    expect(written('Call Anna at 2am', '00:30', { date: '2026-10-09' }, 240)).toEqual({ date: '2026-10-10', time: '02:00' })
  })

  it('a day word still changes the date', () => {
    expect(plan('Call Anna tomorrow at 9', '08:00', friday)).toMatchObject({ patch: { due: { date: '2026-10-10', time: '09:00' } } })
    expect(plan('Call Anna tomorrow at 9', '08:00', friday).timeOnly).toBeUndefined()
    expect(plan('Call Anna monday', '08:00', friday).patch.due).toEqual({ date: '2026-10-12' })
    expect(plan('Call Anna tonight at 7pm', '08:00', friday).patch.due).toEqual({ date: '2026-10-09', time: '19:00' })
  })

  it('a time that fixes its own date (in 2 hours) and a recurrence still move it', () => {
    expect(written('Call Anna in 2 hours', '10:00', friday)).toEqual({ date: '2026-10-09', time: '12:00' })
    expect(plan('Call Anna every day at 9', '08:00', friday).patch).toMatchObject({ due: { date: '2026-10-09', time: '09:00' }, recurrence: 'every day' })
  })

  it('a deadline typed in the edit: the date is kept only when it is not after the deadline', () => {
    // Due Monday 19 Oct, `deadline friday` (16 Oct): Monday is after it, so the quick-add day.
    const mon = plan('Call Anna 9am deadline friday', '08:00', { date: '2026-10-19' })
    expect(mon.patch.deadline).toBe('2026-10-16')
    expect(written('Call Anna 9am deadline friday', '08:00', { date: '2026-10-19' })).toEqual({ date: '2026-10-09', time: '09:00' })
    expect(written('Call Anna 9am deadline friday', '10:00', { date: '2026-10-19' })).toEqual({ date: '2026-10-10', time: '09:00' })
    // Due Wednesday 14 Oct: before the deadline, so kept.
    expect(view('Call Anna 9am deadline friday', '08:00', { date: '2026-10-14' }).due).toEqual({ date: '2026-10-14', time: '09:00' })
    expect(written('Call Anna 9am deadline friday', '08:00', { date: '2026-10-14' })).toEqual({ date: '2026-10-14', time: '09:00' })
  })

  it('a task without a date (a deadline alone included) keeps the quick-add rule', () => {
    expect(plan('Call Anna at 9', '08:00', null)).toMatchObject({ patch: { due: { date: '2026-10-09', time: '09:00' } }, timeOnly: true })
    expect(written('Call Anna at 9', '10:00', null)).toEqual({ date: '2026-10-10', time: '09:00' })
  })

  it('a zoned due keeps its zone: the date the viewer sees, converted back', () => {
    // 23:30 in New York on the 16th is 03:30 UTC on the 17th, the date the viewer (UTC) sees.
    const ny = { date: '2026-10-16', time: '23:30', tz: 'America/New_York' }
    expect(view('Call Anna at 9', '08:00', ny).due).toEqual({ date: '2026-10-17', time: '09:00' })
    expect(written('Call Anna at 9', '08:00', ny)).toEqual({ date: '2026-10-17', time: '05:00', tz: 'America/New_York' })
  })

  it('"9-10" is not a time range and sets no due', () => {
    expect(parseEdit('Call Anna', 'Call Anna 9-10', at('08:00')).due).toBeNull()
  })
})
