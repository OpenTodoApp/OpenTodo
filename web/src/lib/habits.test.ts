import { describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from './db'
import { logicalToday, setDayStart } from './dates'
import { completeTask, createTask, resetDeviceId } from './ops'
import { habitRule, habitStats, monthGrid, recordsByDate, scheduled, type DayState, type HabitOptions, type HabitStats } from './habits'
import rawVectors from './habits.vectors.json'
import { ownForExact } from './habitAmounts'
import { planUncheck } from './habitLog'
import { planActOn } from './seriesPlan'
import { Partition } from './workspaces'
import { occurrenceId } from './ids'
import { parseRule, type Rule } from './recurrence'
import type { HabitTally, Task } from './types'

interface Case {
  name: string; rule: string; due: string; today: string; records: Record<string, string>; split?: Split; stats: HabitStats | null; grids?: { month: string; days: string }[]
  target?: number; period?: string; weekStart?: number; amount?: number; tallies?: Record<string, Record<string, number>>; mode?: string
}
interface Vectors {
  cases: Case[]
  setAmount: { others: number; exact: number; want: number }[]
}

/** A case's habit-targets fields on the series and its options (tallies, week start). */
function targetsOf(v: Case): { fields: Partial<Task>; opts: HabitOptions } {
  const tallies: HabitTally[] = []
  for (const [date, byDevice] of Object.entries(v.tallies ?? {})) {
    for (const [device, count] of Object.entries(byDevice)) tallies.push({ id: `${date}:${device}`, series_id: SERIES, date, device, count, created_at: 1, deleted_at: null, _clock: {} })
  }
  const fields: Partial<Task> = {}
  if (v.target) Object.assign(fields, { habit_target: v.target, habit_period: v.period })
  if (v.amount) fields.habit_amount = v.amount
  if (v.mode) fields.habit_mode = v.mode
  return { fields, opts: { tallies, weekStart: v.weekStart } }
}
interface Split { from: string; rule: string; due: string; completed?: boolean; records: Record<string, string> }
const vectors = rawVectors as unknown as Vectors

const CHAR: Record<DayState, string> = { blank: '.', done: 'D', tiny: 'T', partial: 'A', skipped: 'S', slipped: 'X', missed: 'M', rest: 'R', pending: 'P', upcoming: 'U' }

function task(over: Partial<Task>): Task {
  return {
    id: 'x', title: 'Habit', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
    created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null,
    assignee_id: null, section_id: null, ical_extra: null, _clock: {}, ...over,
  }
}

const SERIES = 'series-1'

const ROOT = 'root-1'

function rows(rule: string, due: string, records: Record<string, string>, split?: Split, extra: Partial<Task> = {}): Task[] {
  const series = task({ id: SERIES, recurrence: rule, due: { date: due }, habit: true, ...(split ? { split_from: { series: ROOT, date: split.from } } : {}), ...extra })
  const own = recordRows(SERIES, records)
  if (!split) return [series, ...own]
  const root = task({ id: ROOT, recurrence: split.rule, due: { date: split.due }, habit: true, completed_at: split.completed ? 100 : null })
  return [series, ...own, root, ...recordRows(ROOT, split.records)]
}

function recordRows(seriesId: string, records: Record<string, string>): Task[] {
  return Object.entries(records).map(([date, mark]) => {
    // "done>2026-10-15": the record of `date` moved to that day (series-exceptions).
    const [state, movedTo] = mark.split('>')
    return task({
      id: occurrenceId(seriesId, date), series_id: seriesId, due: { date: movedTo ?? date }, completed_at: state === 'open' ? null : 100,
      skipped: state === 'skipped', ...(state === 'slipped' ? { slipped: true } : {}), ...(state === 'tiny' ? { tiny: true } : {}), ...(movedTo || state === 'open' ? { occurrence_date: date } : {}),
    })
  })
}

function mustRule(text: string): Rule {
  const p = parseRule(text)
  if (!p.ok) throw new Error(p.error)
  return p.rule
}

it('keeps a check-in without a daily goal in a non-default workspace (#4011)', () => {
  const today = '2026-10-14'
  const [series] = rows('every day', today, {}, undefined, { workspace_id: 'work' })
  const plan = planActOn(series, null, { kind: 'complete' }, [series], 100, today)!
  const record = task({ id: plan.recordId, ...plan.changes[0].patch })
  const advanced = { ...series, ...plan.changes[1].patch }
  const partition = new Partition('home', ['home', 'work'])
  const visible = [advanced, record].filter((row) => partition.taskRow(row) === 'work')
  expect(monthGrid(advanced, visible, 2026, 10, today).find((day) => day.date === today)?.state).toBe('done')

  // Taking the check-in back leaves its row in storage. Check in again after moving home.
  const [remove, rewind] = planUncheck(advanced, visible, today, 200)!
  const deleted = { ...record, ...remove.patch }
  const moved = { ...advanced, ...rewind.patch, workspace_id: null }
  const again = planActOn(moved, null, { kind: 'complete' }, [moved, deleted], 300, today)!
  expect(again.recordId).toBe(record.id)
  const revived = { ...deleted, ...again.changes[0].patch }
  expect(partition.taskRow(revived)).toBe('home')
})

describe('habit vectors', () => {
  for (const v of vectors.cases) {
    it(v.name, () => {
      const { fields, opts } = targetsOf(v)
      const all = rows(v.rule, v.due, v.records, v.split, fields)
      expect(habitStats(all[0], all, v.today, opts)).toEqual(v.stats)
      for (const g of v.grids ?? []) {
        const [y, m] = g.month.split('-').map(Number)
        const days = monthGrid(all[0], all, y, m, v.today, opts).map((c) => CHAR[c.state]).join('')
        expect(days, g.month).toBe(g.days)
      }
    })
  }

  for (const c of vectors.setAmount) {
    it(`an exact ${c.exact} with ${c.others} from other devices`, () => expect(ownForExact(c.others, c.exact)).toBe(c.want))
  }

  it('the same rows give the same answer whatever their order', () => {
    const v = vectors.cases.find((c) => c.name.startsWith('every weekday'))!
    const all = rows(v.rule, v.due, v.records)
    const reversed = [...all].reverse()
    expect(habitStats(all[0], reversed, v.today)).toEqual(habitStats(all[0], all, v.today))
    expect(monthGrid(all[0], reversed, 2026, 10, v.today)).toEqual(monthGrid(all[0], all, 2026, 10, v.today))
  })
})

describe('schedule', () => {
  it('matches predicate rules on the date itself', () => {
    expect(scheduled(mustRule('every weekday'), '2026-10-14', '2026-10-17')).toBe(false)
    expect(scheduled(mustRule('every weekday'), '2026-10-14', '2026-10-16')).toBe(true)
    expect(scheduled(mustRule('every last day'), null, '2026-02-28')).toBe(true)
    expect(scheduled(mustRule('every last weekday'), null, '2026-10-30')).toBe(true)
    expect(scheduled(mustRule('every last weekday'), null, '2026-10-31')).toBe(false)
    expect(scheduled(mustRule('every 1st weekday'), null, '2026-03-02')).toBe(true)
    expect(scheduled(mustRule('every 1st weekday'), null, '2026-03-01')).toBe(false)
    expect(scheduled(mustRule('every 2nd weekday'), null, '2026-03-03')).toBe(true)
    expect(scheduled(mustRule('every 2nd weekday'), null, '2026-03-02')).toBe(false)
    expect(scheduled(mustRule('every 2nd weekday'), null, '2027-01-04')).toBe(true)
    expect(scheduled(mustRule('every 4th weekday'), null, '2026-04-06')).toBe(true)
    expect(scheduled(mustRule('every 2nd tuesday'), null, '2026-10-13')).toBe(true)
    expect(scheduled(mustRule('every last friday'), null, '2026-10-30')).toBe(true)
    expect(scheduled(mustRule('every last friday'), null, '2026-10-23')).toBe(false)
  })

  it('anchors interval rules at the current due date, both ways', () => {
    expect(scheduled(mustRule('every 3 days'), '2026-10-14', '2026-10-08')).toBe(true)
    expect(scheduled(mustRule('every 3 days'), '2026-10-14', '2026-10-09')).toBe(false)
    expect(scheduled(mustRule('every year'), '2026-02-28', '2024-02-28')).toBe(true)
    expect(scheduled(mustRule('every day'), null, '2026-10-14')).toBe(false)
  })

  it('ignores dates after until', () => {
    expect(scheduled(mustRule('every day until 2026-10-20'), '2026-10-14', '2026-10-21')).toBe(false)
  })

  it('does not depend on the device time zone: dates are floating', () => {
    // Day arithmetic runs on UTC day numbers; a DST change in the device zone cannot
    // add or drop a day (see the daylight saving vectors above).
    const days = monthGrid(rows('every day', '2026-03-31', { '2026-03-01': 'done' })[0], rows('every day', '2026-03-31', { '2026-03-01': 'done' }), 2026, 3, '2026-03-31')
    expect(days).toHaveLength(31)
    expect(days.map((d) => d.date)).toEqual(Array.from({ length: 31 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`))
  })
})

describe('records', () => {
  it('counts only live derived-id records, an open one as open (series-exceptions)', () => {
    const all = [
      task({ id: occurrenceId(SERIES, '2026-10-12'), series_id: SERIES, due: { date: '2026-10-12' }, completed_at: 1 }),
      task({ id: occurrenceId(SERIES, '2026-10-13'), series_id: SERIES, due: { date: '2026-10-13' }, completed_at: null }),
      task({ id: occurrenceId(SERIES, '2026-10-11'), series_id: SERIES, due: { date: '2026-10-11' }, completed_at: 1, deleted_at: 2 }),
      task({ id: 'detached-copy', series_id: SERIES, due: { date: '2026-10-10' }, completed_at: 1 }),
    ]
    expect([...recordsByDate(SERIES, all)]).toEqual([['2026-10-12', 'done'], ['2026-10-13', 'open']])
  })

  it('offers no rule for a missing rule; a completion-relative one counts from the last check-in (habit-gap)', () => {
    expect(habitRule({ recurrence: 'every 3 days after completion' })?.afterCompletion).toBe(true)
    expect(habitRule({ recurrence: null })).toBeNull()
    expect(habitRule({ recurrence: 'every mon, wed, fri' })).not.toBeNull()
  })
})

describe('day start (day-boundary D5, habits "Done after midnight with a day start")', () => {
  it('a habit done at 01:30 is recorded for its due day, counts in the streak and the next day is not at risk until the day start', async () => {
    useDatabase(`habits-daystart-${Date.now()}`)
    resetDeviceId()
    vi.useFakeTimers({ toFake: ['Date'] })
    setDayStart(240)
    try {
      vi.setSystemTime(new Date(2026, 9, 14, 9))
      const id = await createTask({ title: 'Stretch', due: { date: '2026-10-14' }, recurrence: 'every day' })
      vi.setSystemTime(new Date(2026, 9, 15, 1, 30))
      const recordId = await completeTask(id)
      expect(recordId).toBe(occurrenceId(id, '2026-10-14'))
      const series = (await db.tasks.get(id))!
      expect(series.due).toEqual({ date: '2026-10-15' })
      const all = await db.tasks.toArray()
      expect(recordsByDate(id, all).get('2026-10-14')).toBe('done')
      expect(habitStats(series, all, logicalToday())).toMatchObject({ current: 1, pending: true, overdue: false })
      // 03:59 on the 16th: still the 15th, the occurrence is pending and not at risk.
      vi.setSystemTime(new Date(2026, 9, 16, 3, 59))
      expect(habitStats(series, all, logicalToday())).toMatchObject({ current: 1, overdue: false })
      // From 04:00 on the 16th the 15th is over.
      vi.setSystemTime(new Date(2026, 9, 16, 4, 0))
      expect(habitStats(series, all, logicalToday())).toMatchObject({ overdue: true })
      // The month grid marks the logical today.
      vi.setSystemTime(new Date(2026, 9, 16, 1, 0))
      const grid = monthGrid(series, all, 2026, 10, logicalToday())
      expect(grid.find((c) => c.date === '2026-10-15')).toMatchObject({ state: 'pending', today: true })
    } finally {
      setDayStart(0)
      vi.useRealTimers()
    }
  })
})

describe('scheduled: every N months on a weekday of the month (month-interval-weekdays)', () => {
  const rule = (text: string) => { const p = parseRule(text); if (!p.ok) throw new Error(p.error); return p.rule }
  it('takes its months from the due date', () => {
    const r = rule('every 6 months on the last weekday')
    expect(scheduled(r, '2026-12-31', '2027-06-30')).toBe(true)
    expect(scheduled(r, '2026-12-31', '2027-03-31')).toBe(false)
    expect(scheduled(r, '2026-12-31', '2027-06-29')).toBe(false)
    expect(scheduled(r, null, '2027-06-30')).toBe(false)
  })
  it('every 6 months on the last day takes its months from the due date too (#3219)', () => {
    const r = rule('every 6 months on the last day')
    expect(scheduled(r, '2026-12-31', '2027-06-30')).toBe(true)
    expect(scheduled(r, '2026-12-31', '2027-03-31')).toBe(false)
    expect(scheduled(r, '2026-12-31', '2027-06-29')).toBe(false)
  })
})
