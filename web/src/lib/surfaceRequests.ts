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

const selecting = createStore<string | null>('surfaceSelecting', null)

/** The web list `view` is in selection mode (null: none is), for a native surface to step aside. */
export function reportSelecting(view: string | null): void {
  if (selecting.get() !== view) selecting.set(view)
}

export const useSelecting = selecting.use

const pickerAsked = createStore<{ id: string; picker: string; n: number } | null>('surfacePicker', null)

/**
 * Asks the web list on screen to open the row actions' `picker` for task `id` (native-lists-android
 * D4): Move to project from a native list's hold menu, the sheet the list's own row menu opens.
 */
export function requestRowPicker(id: string, picker: string): void {
  pickerAsked.set({ id, picker, n: Date.now() })
}

/** The pending picker request, read by the web list. */
export const useRowPickerRequest = pickerAsked.use

/** The list took the request. */
export function takeRowPickerRequest(): void {
  pickerAsked.set(null)
}

const rowMenuAsked = createStore<{ id: string; n: number } | null>('surfaceRowMenu', null)

/** Asks the web list on screen to open task `id`'s row menu (native-row-menu): a native row's More actions. */
export function requestRowMenu(id: string): void {
  rowMenuAsked.set({ id, n: Date.now() })
}

/** The pending row menu request, read by the web list. */
export const useRowMenuRequest = rowMenuAsked.use

/** The list took the request. */
export function takeRowMenuRequest(): void {
  rowMenuAsked.set(null)
}
