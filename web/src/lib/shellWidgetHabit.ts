import { logicalToday } from './dates'
import { db } from './db'
import { editableDay, habitDays, habitGoal } from './habits'
import { lineageOf } from './lineage'
import { lineageRows } from './lineageRows'
import { changeAmount, checkIn, uncheckToday, setPastDay } from './habitActions'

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
      await applyWidgetHabit(entry.id, entry.date, entry.op, Date.now(), entry.amount)
      stored.push(entry)
    } catch { ok = false }
  }
  return ok
}

/**
 * The Habit widget's toggle (android-habit-widget D3): checks in or takes back today's check-in
 * through habitActions (op log), applying each check-in to its stored logical date. Idempotent when the habit is already in the requested state.
 */
export async function applyWidgetHabit(id: string, date: string, op: HabitActionOp, now = Date.now(), amount?: number): Promise<void> {
  const today = logicalToday(undefined, now)
  if (date > today) return
  const series = await db.tasks.get(id)
  if (!series) throw new Error('The habit has not synced to this device yet')
  if (!series.habit || series.deleted_at || series.completed_at) return
  const rows = await lineageRows(id)
  const ids = lineageOf(series, rows).map((p) => p.task.id)
  const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
  const [day] = habitDays(series, rows, date, date, today, { tallies })
  if (!day || day.date !== date) return
  const kept = day.state === 'done' || day.state === 'tiny'
  const goal = habitGoal(series)
  if (date < today && date !== series.due?.date && !editableDay(day, today)) return
  if (amount != null && goal > 0) {
    if (op === 'check' && (day.amount ?? 0) < amount) await changeAmount(id, { exact: amount }, { now, today, date })
    return
  }
  if (date < today) {
    if (goal > 0) {
      await changeAmount(id, op === 'uncheck' ? { exact: 0 } : { add: series.habit_step || 1 }, { now, today, date })
    } else if (op === 'uncheck') {
      if (kept) await setPastDay(id, date, 'clear', now, today)
    } else {
      const choice = op === 'tiny' ? 'tiny' : 'done'
      if (day.state === choice) return
      // A delayed tap belongs to the logical day on the widget when the person tapped it.
      if (date === series.due?.date && !kept) await checkIn(id, op === 'tiny', { now, today: date })
      else await setPastDay(id, date, choice, now, today)
    }
    return
  }
  if (goal > 0) {
    if (op === 'check') await checkIn(id, false, { now, today })
    if (op === 'uncheck' && (kept || (day.amount ?? 0) > 0)) await changeAmount(id, { exact: 0 }, { now, today })
    return
  }
  if (op === 'uncheck') {
    if (kept) await uncheckToday(id, now, today)
    return
  }
  const choice = op === 'tiny' ? 'tiny' : 'done'
  if (day.state === choice) return
  // A widget names a day. After a clear or skip the series can already be on
  // tomorrow. A normal check-in would complete that later occurrence early.
  if (kept || (series.due && series.due.date > date)) await setPastDay(id, date, choice, now, today)
  else await checkIn(id, op === 'tiny', { now, today })
}
