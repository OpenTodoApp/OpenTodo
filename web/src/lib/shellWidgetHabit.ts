import { logicalToday } from './dates'
import { db } from './db'
import { editableDay, habitDays, habitGoal } from './habits'
import { lineageOf } from './lineage'
import { lineageRows } from './lineageRows'
import { changeAmount, checkIn, uncheckToday, setPastDay } from './habitActions'
import type { HabitActionOp } from './shellActions'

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
  if (op === 'tiny') {
    if (goal > 0) return
    if (day?.state === 'done') await uncheckToday(id, now, today)
    if (day?.state !== 'tiny') await checkIn(id, true, { now, today })
  } else if (op === 'check') {
    if (goal > 0) {
      await checkIn(id, false, { now, today })
    } else {
      if (day?.state === 'tiny') await uncheckToday(id, now, today)
      if (day?.state !== 'done') await checkIn(id, false, { now, today })
    }
  } else if (goal > 0) {
    if (kept || (day?.amount ?? 0) > 0) await changeAmount(id, { exact: 0 }, { now, today })
  } else if (kept) {
    await uncheckToday(id, now, today)
  }
}
