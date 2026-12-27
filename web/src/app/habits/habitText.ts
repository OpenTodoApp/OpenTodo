// What a habit's days and colour read as (OpenSpec change habits-home, design D8):
// shared by the thread, the month grid, the Habits screen and the Today strip.
import { HUES, hueFor, type HueName } from '../../ui'
import type { DayState, HabitStats } from '../../lib/habits'
import { formatDate } from '../../lib/dates'
import { msg, t, translatedMap } from '../../lib/i18n'
import type { Task } from '../../lib/types'

export const STATE_TEXT = translatedMap<DayState>({
  done: msg('done'), tiny: msg('tiny version'), partial: msg('part of the amount'), skipped: msg('skipped'), slipped: msg('slipped'), missed: msg('missed'), rest: msg('rest day'), pending: msg('due, not done yet'), upcoming: msg('upcoming'), blank: msg('not scheduled'),
})

/** A day's label with ", with a note" when the day has one (habit-notes D3). */
const withNote = (day: string, note: boolean) => note ? `${day}, ${t('with a note')}` : day

/**
 * "6 October, skipped": a day of the month grid; "…, with a note" when the day has one (habit-notes D3).
 * The date is written as the app writes dates ("6. Oktober" in German, "October 6" in US English).
 */
export function dayLabel(iso: string, state: DayState, note = false): string {
  return withNote(`${formatDate(iso, 'dayMonth')}, ${STATE_TEXT[state]}`, note)
}


/** "5 of 8 glasses": an amount habit's day (habit-targets D3). */
export function amountText(amount: number, goal: number, unit?: string): string {
  return unit ? t('{amount} of {goal} {unit}', { amount, goal, unit }) : t('{amount} of {goal}', { amount, goal })
}

/** "Wednesday 11 November, skipped": a day of the thread; "…, 5 of 8 glasses" for an amount habit's day with some. */
export function threadDayLabel(iso: string, state: DayState, note = false, amount?: { amount: number; goal: number; unit?: string }): string {
  const day = withNote(`${formatDate(iso, 'full')}, ${STATE_TEXT[state]}`, note)
  return amount ? `${day}, ${amountText(amount.amount, amount.goal, amount.unit)}` : day
}

/** A stable small hash of an id, so every device picks the same hue. */
function hashOf(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}

/** The habit's hue (D8, habits-polish D5): its own colour, else its project's, else one of the 12 picked by its id. */
export function habitHue(task: Pick<Task, 'id' | 'split_from' | 'habit_color'>, projectColor?: string | null): HueName {
  if (task.habit_color) return hueFor(task.habit_color)
  if (projectColor) return hueFor(projectColor)
  // The pieces of a lineage keep the hue of the first; red is left out, so no habit reads as an alarm.
  const calm = HUES.filter((h) => h.name !== 'red')
  return calm[hashOf(task.split_from?.series ?? task.id) % calm.length].name
}

/** The measure of a row and a chip: "6 of 7", "Back on track", or nothing for a habit without history. */
export function measureText(stats: HabitStats | null, unit?: string): string | null {
  if (!stats) return null
  if (stats.backOnTrack) return t('Back on track')
  // "2 of 3 this week" (habit-targets D1); "5 of 8 glasses" for today's amount (D2).
  if (stats.period) return stats.period === 'week' ? t('{kept} of {of} this week', { kept: stats.kept, of: stats.keptOf }) : t('{kept} of {of} this month', { kept: stats.kept, of: stats.keptOf })
  if (stats.goal) return amountText(stats.amount ?? 0, stats.goal, unit)
  if (stats.keptOf === 0) return null
  return t('{kept} of {of}', { kept: stats.kept, of: stats.keptOf })
}

/** An amount habit's check button (habit-targets D2): "Add one to Water", "Add 2 glasses to Water"; the unit is the user's word, so it is named only past one. */
export function addStepName(step: number, unit: string | undefined, title: string, ask = false): string {
  // The button asks how much (habit-ask-amount D1).
  if (ask) return t('Add an amount to {title}', { title })
  return unit
    ? t('{step, plural, =1 {Add one to {title}} other {Add # {unit} to {title}}}', { step, unit, title })
    : t('{step, plural, =1 {Add one to {title}} other {Add # to {title}}}', { step, title })
}
