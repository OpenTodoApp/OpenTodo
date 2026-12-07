// What a native surface asks the web page to show (OpenSpec change native-today-android
// D5): selection is web, so the native Today's Select asks the web Today to start it.
import { createStore } from './store'

const selectAsked = createStore<{ view: string; n: number } | null>('surfaceSelect', null)

/** Asks the web list `view` to start selection mode. */
export function requestSelect(view: string): void {
  selectAsked.set({ view, n: Date.now() })
}

/** The pending selection request, read by the web list. */
export const useSelectRequest = selectAsked.use

/** The list took the request: a list mounted later does not start selection again. */
export function takeSelectRequest(): void {
  selectAsked.set(null)
}
