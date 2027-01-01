import { logicalToday } from './dates'
import { db } from './db'
import { editableDay, habitDays, habitGoal, isAvoidHabit, isOpenHabit, isGraduated } from './habits'
import { lineageOf } from './lineage'
import { lineageRows } from './lineageRows'
import { changeAmount, checkIn, isOverdueToday, uncheckToday, setPastDay } from './habitActions'

export type HabitActionOp = 'check' | 'tiny' | 'uncheck'

export interface HabitUrlEntry {
  id: string
  date: string
  op: HabitActionOp
  amount?: number
}

/** A Habit widget toggle: `<habitId>@<YYYY-MM-DD>:check|tiny|uncheck`. */
const HABIT_ENTRY = /^(.+)@(\d{4}-\d{2}-\d{2}):(check|tiny|uncheck)(?:~([\d.eE+-]+))?$/

// Coalesce repeated taps on the same day. The last absolute intent wins.
export async function storeHabits(entries: string[], stored: HabitUrlEntry[]): Promise<boolean> {
  const pending = new Map<string, HabitUrlEntry>()
  for (const raw of entries) {
    const m = HABIT_ENTRY.exec(raw)
    if (!m) continue
    const key = m[1] + '@' + m[2]
    if (pending.size >= 50 && !pending.has(key)) continue
    const entry: HabitUrlEntry = { id: m[1], date: m[2], op: m[3] as HabitActionOp }
    if (m[4]) {
      const amount = Number(m[4])
      if (!Number.isFinite(amount) || amount < 0) continue
      entry.amount = amount
    }
    pending.set(key, entry)
  }
  let ok = pending.size > 0
  for (const entry of pending.values()) {
    try {
      if (await applyWidgetHabit(entry.id, entry.date, entry.op, Date.now(), entry.amount)) stored.push(entry)
      else ok = false
    } catch { ok = false }
  }
  return ok
}

/**
 * Apply the widget's check or Undo to the stored logical date through habitActions.
 * A repeated request for the same state leaves the op log unchanged.
 */
export async function applyWidgetHabit(id: string, date: string, op: HabitActionOp, now = Date.now(), amount?: number): Promise<boolean> {
  const today = logicalToday(undefined, now)
  if (date > today) return false
  const series = await db.tasks.get(id)
  if (!series || !isOpenHabit(series) || isAvoidHabit(series) || isGraduated(series)) return false
  const rows = await lineageRows(id)
  const ids = lineageOf(series, rows).map((p) => p.task.id)
  const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
  const [day] = habitDays(series, rows, date, date, today, { tallies })
  if (!day || day.date !== date) return false
  const due = series.due?.date
  // Clearing the earliest check can leave a blank day. A retried Undo is already complete.
  if (date < today && date !== due && !editableDay(day, today)) return op === 'uncheck' && amount == null && day.state === 'blank'
  if (habitGoal(series) > 0) {
    if (op === 'tiny' || (op === 'uncheck' && amount != null)) return false
    const target = op === 'uncheck' ? 0 : amount
    if (target != null) {
      if (target === 0 ? !day.amount : (day.amount ?? 0) >= target) return true
      return !!await changeAmount(id, { exact: target }, { now, today, date })
    }
    // Older widgets sent a step without an absolute target.
    return !!await changeAmount(id, { add: series.habit_step || 1 }, { now, today, date })
  }
  if (amount != null) return false
  const kept = day.state === 'done' || day.state === 'tiny'
  if (op === 'uncheck') {
    if (!kept) return true
    return date === today ? !!await uncheckToday(id, now, today) : !!await setPastDay(id, date, 'clear', now, today)
  }
  const choice = op === 'tiny' ? 'tiny' : 'done'
  if (day.state === choice) return true
  // Only the named occurrence, or one that rolls forward to today, may advance
  // the series. A weekly habit still due last Tuesday must record today's tap.
  if (!kept && (due === date || (date === today && isOverdueToday(series, today)))) {
    return !!await checkIn(id, op === 'tiny', { now, today: date })
  }
  return !!await setPastDay(id, date, choice, now, today)
}
