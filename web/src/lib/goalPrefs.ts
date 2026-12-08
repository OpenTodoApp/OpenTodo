// The Goals switch on the device (OpenSpec change goals, design D1):
// user_prefs.goals === 'on' turns Goals on; empty or unknown means off (unknown preserved).
import { useUserPrefsRow } from './localData'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export function goalsEnabled(prefs: Pick<UserPrefs, 'goals'> | null | undefined): boolean {
  return prefs?.goals === 'on'
}

export function useGoalsEnabled(): boolean {
  return goalsEnabled(useUserPrefsRow())
}

export function setGoalsOn(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { goals: on ? 'on' : '' })
}
