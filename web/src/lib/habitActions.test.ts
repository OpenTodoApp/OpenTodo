// Habits on the data layer (OpenSpec change habits-home): the Habits switch, the
// tiny version, editing past days, graduation and making a habit, each as the ops
// the device writes and how two devices converge.
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from './db'
import { runFilter } from './filter/evaluate'
import { checkIn, createHabit, graduate, makeHabit, planGraduate, planMakeHabit, resume, setPastDay, type HabitInput } from './habitActions'
import { planPastDay } from './habitLog'
import { checkStateOf } from '../app/habits/HabitRow'
import { targetThread } from './habitTargets'
import { editableDay, habitDays, habitsChoice, habitsEnabled, habitStats, isGraduated, keptDays, monthGrid } from './habits'
import { occurrenceId } from './ids'
import { lineageRows } from './lineageRows'
import { occurrencesInRange } from './occurrences'
import { applyOps, completeTask, createTask, getDeviceId, resetDeviceId, updateTask } from './ops'
import { planCompletion } from './recurring'
import { parseRule } from './recurrence'
import { withoutArchived, todayList } from './dayLists'
import { undoBatch } from './undo'
import { completeUndoable } from './undoActions'
import type { Op, Task } from './types'

let n = 0
const run = () => `${Date.now()}-${n++}`

async function use(name: string) {
  useDatabase(name)
  resetDeviceId()
  await getDeviceId()
}

async function outbox(): Promise<Op[]> {
  return (await db.outbox.toArray()).map(({ local: _local, ...op }) => op as Op)
}

async function syncAll(names: string[]) {
  const all: Op[] = []
  for (const name of names) {
    await use(name)
    all.push(...(await outbox()))
  }
  for (const name of names) {
    await use(name)
    await applyOps(all)
  }
}

async function habit(title: string, rule: string, due: string): Promise<string> {
  const id = await createTask({ title, due: { date: due }, recurrence: rule })
  await updateTask(id, { habit: true })
  return id
}

const input = (over: Partial<HabitInput> = {}): HabitInput => ({ title: 'Read', rule: 'every day', tiny: '', anchor: '', part: null, ...over })

beforeEach(async () => {
  await use(`habit-actions-${run()}`)
})

describe('the Habits switch (task 1.3)', () => {
  it('reads not decided, on, off and an unknown value', () => {
    expect(habitsChoice({ habits: '' })).toBe('undecided')
    expect(habitsChoice({ habits: 'on' })).toBe('on')
    expect(habitsChoice({ habits: 'off' })).toBe('off')
    expect(habitsChoice({ habits: 'weekly' })).toBe('undecided')
    expect(habitsChoice(undefined)).toBe('undecided')
  })

  it('is on while not decided with an open habit, without a write', () => {
    expect(habitsEnabled({ habits: '' }, false)).toBe(false)
    expect(habitsEnabled({ habits: '' }, true)).toBe(true)
    expect(habitsEnabled({ habits: 'on' }, false)).toBe(true)
    expect(habitsEnabled({ habits: 'off' }, true)).toBe(false)
    expect(habitsEnabled({ habits: 'weekly' }, true)).toBe(true)
  })
})

describe('tiny (tasks 1.2, 7.1)', () => {
  it('a completion record of a habit is not tiny, whatever the series holds', () => {
    const series = { id: 's', title: 'Read', description: '', project_id: null, parent_id: null, priority: 4, due: { date: '2026-10-14' }, labels: [], position: 0,
      created_at: 1, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: 'every day', series_id: null, assignee_id: null, section_id: null,
      ical_extra: null, _clock: {}, habit: true, tiny: true } as unknown as Task
    const rule = parseRule('every day')
    if (!rule.ok) throw new Error('rule')
    const plan = planCompletion(series, rule.rule, [series], 5, '2026-10-14')
    expect(plan.kind).toBe('roll')
    if (plan.kind === 'roll') expect(plan.changes[0].patch.tiny).toBe(false)
  })

  it('logging the tiny version completes the occurrence with tiny true, counts as done and lists in Completed', async () => {
    const id = await habit('Read', 'every day', '2026-10-14')
    await checkIn(id, true, { today: '2026-10-14' })
    const rec = (await db.tasks.get(occurrenceId(id, '2026-10-14')))!
    expect(rec).toMatchObject({ tiny: true, skipped: false })
    expect(rec.completed_at).not.toBeNull()
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-10-15')
    const rows = await lineageRows(id)
    expect(habitStats(series, rows, '2026-10-15')).toMatchObject({ current: 1, kept: 1, keptOf: 1 })
    expect(monthGrid(series, rows, 2026, 10, '2026-10-15')[13].state).toBe('tiny')
    const r = runFilter('completed', await db.tasks.toArray(), { today: '2026-10-15', labels: [], projects: [] })
    expect(r.ok && r.tasks.map((x) => x.id)).toEqual([occurrenceId(id, '2026-10-14')])
  })

  it('Tiny on one device, full on another: one done record, tiny as last written', async () => {
    const a = `a-${run()}`
    const b = `b-${run()}`
    await use(a)
    const id = await habit('Read', 'every day', '2026-10-14')
    await syncAll([a, b])
    await use(a)
    await checkIn(id, true, { now: 1000, today: '2026-10-14' })
    await use(b)
    await checkIn(id, false, { now: 2000, today: '2026-10-14' })
    await syncAll([a, b])
    for (const name of [a, b]) {
      await use(name)
      const recs = (await db.tasks.toArray()).filter((x) => x.series_id === id && !x.deleted_at)
      expect(recs).toHaveLength(1)
      expect(recs[0].completed_at).not.toBeNull()
    }
    await use(a)
    const one = (await db.tasks.get(occurrenceId(id, '2026-10-14')))!.tiny
    await use(b)
    expect((await db.tasks.get(occurrenceId(id, '2026-10-14')))!.tiny).toBe(one)
  })
})

describe('editing past days (tasks 8.1, 8.2)', () => {
  async function readWithGap(): Promise<string> {
    const id = await habit('Read', 'every day', '2026-10-10')
    for (const d of ['2026-10-10', '2026-10-11']) await completeTask(id, { today: d })
    // The 12th was forgotten; the series caught up and is due today, the 13th.
    await updateTask(id, { due: { date: '2026-10-13' } })
    return id
  }

  it('Fill in a forgotten day: done without moving the series, counted, one Undo clears it', async () => {
    const id = await readWithGap()
    const rowsBefore = await lineageRows(id)
    const series = (await db.tasks.get(id))!
    expect(monthGrid(series, rowsBefore, 2026, 10, '2026-10-13')[11].state).toBe('missed')
    const r = await setPastDay(id, '2026-10-12', 'done', 5000, '2026-10-13')
    expect(r?.entry).toBeTruthy()
    const after = await lineageRows(id)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-13')
    expect(monthGrid(series, after, 2026, 10, '2026-10-13')[11].state).toBe('done')
    expect(habitStats(series, after, '2026-10-13')).toMatchObject({ current: 3, kept: 3 })
    await undoBatch(r!.entry.id)
    expect(monthGrid(series, await lineageRows(id), 2026, 10, '2026-10-13')[11].state).toBe('missed')
  })

  it('Clear a wrong tick: the day reads missed, leaves Completed, and the record is a tombstone', async () => {
    const id = await readWithGap()
    const rec = occurrenceId(id, '2026-10-11')
    await setPastDay(id, '2026-10-11', 'clear', 6000, '2026-10-13')
    expect((await db.tasks.get(rec))!.deleted_at).toBe(6000)
    const series = (await db.tasks.get(id))!
    expect(monthGrid(series, await lineageRows(id), 2026, 10, '2026-10-13')[10].state).toBe('missed')
    const done = runFilter('completed', (await db.tasks.toArray()).filter((x) => !x.deleted_at), { today: '2026-10-13', labels: [], projects: [] })
    expect(done.ok && done.tasks.map((x) => x.id)).not.toContain(rec)
  })

  it('Edited on two devices: one record in the state written last', async () => {
    const a = `a-${run()}`
    const b = `b-${run()}`
    await use(a)
    const id = await readWithGap()
    await syncAll([a, b])
    await use(a)
    await setPastDay(id, '2026-10-12', 'done', 1000, '2026-10-13')
    await use(b)
    await setPastDay(id, '2026-10-12', 'skipped', 2000, '2026-10-13')
    await syncAll([a, b])
    const states: string[] = []
    for (const name of [a, b]) {
      await use(name)
      const recs = (await db.tasks.toArray()).filter((x) => x.series_id === id && x.occurrence_date === '2026-10-12' && !x.deleted_at)
      expect(recs).toHaveLength(1)
      states.push(recs[0].skipped ? 'skipped' : 'done')
    }
    expect(states[0]).toBe(states[1])
  })

  it('refuses to clear a day with no record', async () => {
    const id = await readWithGap()
    const series = (await db.tasks.get(id))!
    expect(planPastDay(series, await lineageRows(id), '2026-10-12', 'clear', 1, '2026-10-13')).toBeNull()
  })
})

describe('graduation (tasks 9.1, 9.2)', () => {
  it('Floss has stuck: out of every list, projections and reminders, kept for its days', async () => {
    const id = await habit('Floss', 'every day', '2026-10-01')
    for (let d = 1; d <= 13; d++) await completeTask(id, { today: `2026-10-${String(d).padStart(2, '0')}` })
    await graduate(id, 9000, '2026-10-14')
    const series = (await db.tasks.get(id))!
    expect(isGraduated(series)).toBe(true)
    expect(series.recurrence).toBe('every day until 2026-10-13')
    expect(keptDays(series, await lineageRows(id))).toBe(13)
    const all = await db.tasks.toArray()
    expect(todayList(withoutArchived(all, []), '2026-10-20').map((x) => x.id)).not.toContain(id)
    expect(occurrencesInRange(series, all, '2026-10-14', '2026-10-14', '2026-11-30').projections).toEqual([])
    expect(series.completed_at).toBeNull()
  })

  it('Resume after a month: due today, the gap unscheduled, the history kept', async () => {
    const id = await habit('Floss', 'every day', '2026-10-01')
    for (let d = 1; d <= 13; d++) await completeTask(id, { today: `2026-10-${String(d).padStart(2, '0')}` })
    await graduate(id, 9000, '2026-10-14')
    await resume(id, 10000, '2026-11-13')
    const pieces = (await db.tasks.toArray()).filter((x) => x.split_from?.series === id)
    expect(pieces).toHaveLength(1)
    const piece = pieces[0]
    expect(piece).toMatchObject({ habit: true, habit_graduated_at: null, due: { date: '2026-11-13' }, recurrence: 'every day' })
    const rows = await lineageRows(piece.id)
    const oct = monthGrid(piece, rows, 2026, 10, '2026-11-13')
    expect(oct.slice(0, 13).every((c) => c.state === 'done')).toBe(true)
    expect(oct.slice(13).every((c) => c.state === 'blank')).toBe(true)
    expect(monthGrid(piece, rows, 2026, 11, '2026-11-13')[12].state).toBe('pending')
    expect(habitStats(piece, rows, '2026-11-13')).toMatchObject({ current: 13, atRisk: false })
  })

  it('graduating is one undoable batch and never completes the task', async () => {
    const id = await habit('Floss', 'every day', '2026-10-13')
    const plan = planGraduate((await db.tasks.get(id))!, 1, '2026-10-14')!
    expect(plan).toHaveLength(1)
    expect(Object.keys(plan[0].patch).sort()).toEqual(['habit_graduated_at', 'recurrence'])
  })
})

describe('creating habits (task 6.1)', () => {
  it('Create in one step: one task with the rule, the flag, tiny version, anchor and part', async () => {
    const r = await createHabit(input({ tiny: 'One page', anchor: 'After dinner', part: 'evening' }))
    const tk = (await db.tasks.get(r!.id))!
    expect(tk).toMatchObject({ title: 'Read', recurrence: 'every day', habit: true, habit_tiny: 'One page', habit_anchor: 'After dinner', evening: true, project_id: null })
    expect(tk.due).not.toBeNull()
  })

  it('From a one-off task: Every day and the flag in one batch', async () => {
    const id = await createTask({ title: 'Stretch' })
    const before = await db.outbox.count()
    await makeHabit(id, input({ title: 'Stretch' }), '2026-10-14')
    expect((await db.tasks.get(id))!).toMatchObject({ habit: true, recurrence: 'every day', due: { date: '2026-10-14' } })
    expect((await db.outbox.count()) - before).toBeGreaterThan(0)
  })

  it('From a completion-relative task: it keeps its rule, counted from the last check-in (habit-gap); an avoidance habit needs a calendar rule', async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: '2026-10-14' }, recurrence: 'every 3 days after completion' })
    const tk = (await db.tasks.get(id))!
    expect(planMakeHabit(tk, input({ rule: tk.recurrence! }), '2026-10-14')).not.toBeNull()
    expect(planMakeHabit(tk, input({ rule: tk.recurrence!, mode: 'avoid' }), '2026-10-14')).toBeNull()
    expect(planMakeHabit(tk, input({ rule: 'every 3 days', mode: 'avoid' }), '2026-10-14')).not.toBeNull()
  })
})

describe('a target habit whose series stands past today (#2648)', () => {
  const TODAY = '2026-10-14' // a Wednesday; the week starts on Monday

  async function target(due: string): Promise<string> {
    const id = await habit('Run', 'every day', '2026-10-01')
    await updateTask(id, { habit_target: 4, habit_period: 'week', due: { date: due } })
    return id
  }

  it.each([['tomorrow', '2026-10-15'], ['next week', '2026-10-21']])('checking in with the series due %s records today, counts it and leaves the series', async (_, due) => {
    const id = await target(due)
    const before = (await db.tasks.get(id))!
    expect(checkStateOf(before, await lineageRows(id), TODAY)).toBe('due')
    const r = await checkIn(id, false, { today: TODAY })
    const rec = (await db.tasks.get(occurrenceId(id, TODAY)))!
    expect(rec.completed_at).not.toBeNull()
    expect(rec.skipped).toBe(false)
    expect(r?.recordId).toBe(rec.id)
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe(due)
    const rows = await lineageRows(id)
    expect(checkStateOf(series, rows, TODAY)).toBe('kept')
    expect(targetThread(series, rows, TODAY)?.count).toBe(1)
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe(due)
    expect(targetThread((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.count).toBe(0)
  })

  it('the tiny version records today as tiny', async () => {
    const id = await target('2026-10-15')
    await checkIn(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))).toMatchObject({ tiny: true, skipped: false })
  })

  it('with the series overdue, today is recorded, not the oldest open day', async () => {
    const id = await target('2026-10-05')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, '2026-10-05')))).toBeUndefined()
    expect(targetThread((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.count).toBe(1)
  })

  it('a habit without a target still checks in its current occurrence early', async () => {
    const id = await habit('Read', 'every day', '2026-10-15')
    expect(checkStateOf((await db.tasks.get(id))!, await lineageRows(id), TODAY)).toBe('later')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, '2026-10-15')))?.completed_at).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, TODAY)))).toBeUndefined()
  })
})

describe('the days of an overdue habit', () => {
  const TODAY = '2026-12-23' // a Wednesday
  const day = async (id: string, date: string) => habitDays((await db.tasks.get(id))!, await lineageRows(id), date, date, TODAY)[0]!
  const due = async (id: string) => (await db.tasks.get(id))!.due?.date

  it('can be set from the overdue occurrence to yesterday, not today or later', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    expect((await day(id, '2026-12-21')).state).toBe('pending')
    expect((await day(id, '2026-12-22')).state).toBe('upcoming')
    expect(editableDay(await day(id, '2026-12-21'), TODAY)).toBe(true)
    expect(editableDay(await day(id, '2026-12-22'), TODAY)).toBe(true)
    expect(editableDay(await day(id, TODAY), TODAY)).toBe(false)
    expect(editableDay(await day(id, '2026-12-24'), TODAY)).toBe(false)
  })

  it('a day after the overdue occurrence is recorded without moving the habit', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    expect(await setPastDay(id, '2026-12-22', 'done', 1, TODAY)).not.toBeNull()
    expect((await day(id, '2026-12-22')).state).toBe('done')
    expect(await due(id)).toBe('2026-12-21')
  })

  it('the overdue occurrence moves the habit to its next open day, never past today', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    const r = await setPastDay(id, '2026-12-21', 'done', 1, TODAY)
    expect((await day(id, '2026-12-21')).state).toBe('done')
    expect(await due(id)).toBe('2026-12-22')
    await setPastDay(id, '2026-12-22', 'tiny', 2, TODAY)
    expect((await day(id, '2026-12-22')).state).toBe('tiny')
    expect(await due(id)).toBe(TODAY)
    expect(checkStateOf((await db.tasks.get(id))!, await lineageRows(id), TODAY)).toBe('due')
    expect(habitStats((await db.tasks.get(id))!, await lineageRows(id), TODAY)?.current).toBe(2)
    // One Undo takes back the first change alone.
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, '2026-12-21'))
    expect(!gone || !!gone.deleted_at).toBe(true)
  })

  it('days filled in out of order leave the habit due today', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-21')
    await setPastDay(id, '2026-12-22', 'done', 1, TODAY)
    await setPastDay(id, '2026-12-21', 'skipped', 2, TODAY)
    expect((await day(id, '2026-12-21')).state).toBe('skipped')
    expect((await day(id, '2026-12-22')).state).toBe('done')
    expect(await due(id)).toBe(TODAY)
  })

  it('a habit on some weekdays moves to its next scheduled day', async () => {
    const id = await habit('Run', 'every monday, wednesday, friday', '2026-12-21')
    expect(editableDay(await day(id, '2026-12-22'), TODAY)).toBe(false) // Tuesday is not a Run day
    await setPastDay(id, '2026-12-21', 'done', 1, TODAY)
    expect(await due(id)).toBe(TODAY)
    const tue = await habit('Swim', 'every tuesday, thursday', '2026-12-15')
    await setPastDay(tue, '2026-12-15', 'done', 1, TODAY)
    expect(await due(tue)).toBe('2026-12-17')
  })
})

describe('checking in an overdue habit (#2798)', () => {
  const TODAY = '2026-10-14' // a Wednesday

  it('records today, leaves the skipped-over days unkept and moves the series past today', async () => {
    const id = await habit('Read', 'every day', '2026-10-05')
    const r = await checkIn(id, false, { today: TODAY })
    const rec = (await db.tasks.get(occurrenceId(id, TODAY)))!
    expect(rec).toMatchObject({ skipped: false, tiny: false })
    expect(rec.completed_at).not.toBeNull()
    expect(r?.recordId).toBe(rec.id)
    expect(await db.tasks.get(occurrenceId(id, '2026-10-05'))).toBeUndefined()
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-10-15')
    expect(checkStateOf(series, await lineageRows(id), TODAY)).toBe('kept')
    await undoBatch(r!.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-05')
  })

  it('one day behind: the series still moves past today, not onto today\'s record (#4144)', async () => {
    const id = await habit('Read', 'every day', '2026-10-13')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).not.toBeNull()
    expect(await db.tasks.get(occurrenceId(id, '2026-10-13'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-15')
  })

  it('the tiny version records today as tiny', async () => {
    const id = await habit('Read', 'every day', '2026-10-12')
    await checkIn(id, true, { today: TODAY })
    expect(await db.tasks.get(occurrenceId(id, TODAY))).toMatchObject({ tiny: true, skipped: false })
    expect(await db.tasks.get(occurrenceId(id, '2026-10-12'))).toBeUndefined()
  })

  it('on a day the habit is not scheduled, the late occurrence is checked in as before', async () => {
    const id = await habit('Gym', 'every mon', '2026-10-12')
    await checkIn(id, false, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, '2026-10-12')))?.completed_at).not.toBeNull()
    expect(await db.tasks.get(occurrenceId(id, TODAY))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-10-19')
  })
})

describe('completing an overdue habit as a task (#3564)', () => {
  const TODAY = '2026-12-24' // a Thursday

  it('records today, not the day it fell behind on, with one Undo', async () => {
    const id = await habit('Stretch', 'every day', '2026-12-22')
    const r = await completeUndoable(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, TODAY)))?.completed_at).not.toBeNull()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-22'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-25')
    await undoBatch(r.entry!.id)
    const gone = await db.tasks.get(occurrenceId(id, TODAY))
    expect(!gone || !!gone.deleted_at).toBe(true)
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-22')
  })

  it('a plain repeating task still completes its late occurrence', async () => {
    const id = await createTask({ title: 'Water plants', due: { date: '2026-12-22' }, recurrence: 'every day' })
    await completeUndoable(id, true, { today: TODAY })
    expect((await db.tasks.get(occurrenceId(id, '2026-12-22')))?.completed_at).not.toBeNull()
  })
})

describe('checking in again (#3177)', () => {
  const TODAY = '2026-12-18' // a Friday
  const future = async (id: string) => (await lineageRows(id)).filter((x) => !x.deleted_at && (x.occurrence_date ?? '') > TODAY)

  it('once today is kept, more check-ins complete no later day', async () => {
    const id = await habit('Read', 'every day', TODAY)
    expect(await checkIn(id, false, { today: TODAY })).not.toBeNull()
    for (let i = 0; i < 4; i++) {
      expect(await checkIn(id, false, { today: TODAY })).toBeNull()
      expect(await checkIn(id, true, { today: TODAY })).toBeNull()
    }
    expect(await future(id)).toEqual([])
    const series = (await db.tasks.get(id))!
    expect(series.due?.date).toBe('2026-12-19')
    expect(habitStats(series, await lineageRows(id), TODAY)?.current).toBe(1)
    expect(checkStateOf(series, await lineageRows(id), TODAY)).toBe('kept')
  })

  it('a day the habit is not due checks in the next occurrence early once, never the one after', async () => {
    const TUESDAY = '2026-12-15'
    const id = await habit('Run', 'every mon, wed, fri', '2026-12-16')
    expect(await checkIn(id, false, { today: TUESDAY })).not.toBeNull()
    expect((await db.tasks.get(occurrenceId(id, '2026-12-16')))?.completed_at).not.toBeNull()
    expect(await checkIn(id, false, { today: TUESDAY })).toBeNull()
    expect(await db.tasks.get(occurrenceId(id, '2026-12-18'))).toBeUndefined()
    expect((await db.tasks.get(id))!.due?.date).toBe('2026-12-18')
  })

  it('a kept day reached by checking in an overdue habit stays the only one', async () => {
    const id = await habit('Read', 'every day', '2026-12-17')
    await checkIn(id, false, { today: TODAY })
    await checkIn(id, false, { today: TODAY })
    await checkIn(id, false, { today: TODAY })
    expect(await future(id)).toEqual([])
  })
})
