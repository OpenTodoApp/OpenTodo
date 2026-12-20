import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

/** Reminder notifications make a sound unless the account turned it off (reminder-sound D1). */
export function reminderSoundOn(row: Partial<UserPrefs> | null | undefined): boolean {
  return row?.reminder_sound !== 'off'
}

export function setReminderSound(on: boolean): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { reminder_sound: on ? 'on' : 'off' })
}
