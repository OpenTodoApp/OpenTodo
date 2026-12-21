// The open amount dialog (habit-targets D2): which habit's day, and whether it sets the
// day's amount (Set amount…) or adds to it (a check-in that asks how much, habit-ask-amount D1).
import { createStore } from '../../lib/store'

export const amountTarget = createStore<{ seriesId: string; date: string; add?: boolean } | null>('habitAmount', null)

export function openSetAmount(seriesId: string, date: string): void {
  amountTarget.set({ seriesId, date })
}

/** The check-in of a habit that asks how much: the amount typed adds to the day. */
export function openAddAmount(seriesId: string, date: string): void {
  amountTarget.set({ seriesId, date, add: true })
}
