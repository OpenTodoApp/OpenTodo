import { setMeta } from './db'
import { useMeta } from './localData'

/**
 * The in-app reminder cards on this device (reminders-in-app-switch D1, GitHub issue
 * #3261): a device meta key, true while they are hidden. Push and system
 * notifications are not affected.
 */
export const REMINDER_CARDS_HIDDEN_KEY = 'reminders.cardsHidden'

/** Whether this device shows reminders as cards inside the app. */
export function useReminderCardsShown(): boolean {
  return useMeta<unknown>(REMINDER_CARDS_HIDDEN_KEY, false) !== true
}

export function setReminderCardsShown(on: boolean): Promise<void> {
  return setMeta(REMINDER_CARDS_HIDDEN_KEY, !on)
}
