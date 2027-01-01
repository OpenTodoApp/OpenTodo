// Hide until start time (GitHub issue #3195, OpenSpec change start-time-due-today): with the
// account's synced `user_prefs.start_time_hold` on, a task due today whose start time is later
// today stays out of Today until then. Off by default, so Today lists it all day as before.
import { currentUserPrefsRow } from './localData'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export function startTimeHolds(row: Pick<UserPrefs, 'start_time_hold'> | null | undefined = currentUserPrefsRow()): boolean {
  return row?.start_time_hold === 'on'
}

/** Chooses for the account as one synced op; works offline. */
export function setStartTimeHolds(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { start_time_hold: on ? 'on' : '' })
}
