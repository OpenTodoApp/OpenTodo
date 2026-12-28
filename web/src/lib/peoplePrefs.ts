// The People switch on the device (OpenSpec change people, design D1):
// user_prefs.people === 'on' turns People on; empty or unknown means off (unknown preserved).
import { useUserPrefsRow } from './localData'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

export function peopleEnabled(prefs: Pick<UserPrefs, 'people'> | null | undefined): boolean {
  return prefs?.people === 'on'
}

export function usePeopleEnabled(): boolean {
  return peopleEnabled(useUserPrefsRow())
}

export function setPeopleOn(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { people: on ? 'on' : '' })
}
