// The clock a timed start is read against (OpenSpec change start-time, design D2).
// A task with a start date and a start time is deferred on its start day until that
// wall time. The clock is one value, `YYYY-MM-DDTHH:MM` in the device's local time,
// that moves only in `advanceStartClock`: lists worked out from the rows a write
// changed then see the same answer for a row before and after it. When the clock
// passes a timed start, the caller works the lists out again in full.
import { pad, todayISO } from './dateParts'
import { resettable } from './moduleState'
import type { Task } from './types'

/** A local wall minute `YYYY-MM-DDTHH:MM`. */
export function wallMinute(now: number = Date.now()): string {
  const d = new Date(now)
  return `${todayISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

let clock = wallMinute()
resettable('startClock', () => { clock = wallMinute() })

/** The clock timed starts are read against. */
export const startClock = (): string => clock

/** A task's timed start as `YYYY-MM-DDTHH:MM`, or null without a start date and time. */
export function startMoment(task: Pick<Task, 'start' | 'start_time'>): string | null {
  const { start, start_time: time } = task
  return start && start !== 'someday' && time ? `${start}T${time}` : null
}

/**
 * Moves the clock to `now` and says whether it passed a timed start of `tasks`
 * (one after the old clock, at or before the new one): only then do the lists change.
 */
export function advanceStartClock(tasks: readonly Pick<Task, 'start' | 'start_time'>[], now: number = Date.now()): boolean {
  const was = clock
  const next = wallMinute(now)
  if (next === was) return false
  clock = next
  const [lo, hi] = was < next ? [was, next] : [next, was]
  return tasks.some((task) => {
    const at = startMoment(task)
    return at !== null && at > lo && at <= hi
  })
}
