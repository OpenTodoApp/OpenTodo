// Habit partners for the stories and tests (habit-partners), around a given day.
import type { DayState } from '../../lib/habits'
import type { HabitCheer, HabitPartner, SharedHabit } from '../../lib/habitPartners'
import { addDaysISO } from '../../lib/dates'

const DAY: Record<string, DayState> = { x: 'done', t: 'tiny', '.': 'missed', o: 'pending', '-': 'blank' }

/** A shared habit whose last seven days are written as marks, "x.xt.xo", the last one today. */
export function sharedHabit(title: string, color: string, today: string, marks: string): SharedHabit {
  const days = [...marks].map((c, i) => ({ date: addDaysISO(today, i - 6), state: DAY[c] }))
  return { title, color, rule: 'every day', streak: 3, kept_days: 24, today, today_state: days[6].state, days }
}

export const cheer = (over: Partial<HabitCheer> & { id: string }): HabitCheer => ({ kind: 'cheer', mine: false, text: '', open: true, opens_in: 0, thanked: false, created_at: 0, ...over })

export const partner = (over: Partial<HabitPartner> & { id: string }): HabitPartner => ({
  mode: 'together', status: 'active', person: { id: 'u-marta', name: 'Marta' }, habit_id: null, invited: null, habit: null, days_together: 0, waved_today: false, cheers: [], ...over,
})
