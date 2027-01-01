// What a native surface asks the web page to show (OpenSpec change native-today-android
// D5): selection is web, so the native Today's Select asks the web Today to start it.
import { createStore } from './store'

const selectAsked = createStore<{ view: string; ids: readonly string[]; n: number } | null>('surfaceSelect', null)

/** Asks the web list `view` to start selection mode, with `ids` ticked (a native list's More actions, native-list-select). */
export function requestSelect(view: string, ids: readonly string[] = []): void {
  selectAsked.set({ view, ids, n: Date.now() })
}

/** The pending selection request, read by the web list. */
export const useSelectRequest = selectAsked.use

/** The list took the request: a list mounted later does not start selection again. */
export function takeSelectRequest(): void {
  selectAsked.set(null)
}

const listCovered = createStore('surfaceListCovered', false)

/** The web list owns selection or inline editing. Neither requires keyboard focus. */
export function reportListCovered(covered: boolean): void {
  if (listCovered.get() !== covered) listCovered.set(covered)
}

export const useListCovered = listCovered.use

const frameDrawer = createStore('surfaceFrameDrawer', false)

/** The phone drawer is open in the native frame (#3642): the native list may stay behind it. */
export function reportFrameDrawer(open: boolean): void {
  if (frameDrawer.get() !== open) frameDrawer.set(open)
}

export const useFrameDrawer = frameDrawer.use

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

const pageMenuAsked = createStore<number | null>('surfacePageMenu', null)

/**
 * Asks the page on screen to open its header's menu (native-list-menus D1): a native list's
 * More options, so every item of the web list's menu stays one tap away.
 */
export function requestPageMenu(): void {
  pageMenuAsked.set(Date.now())
}

/** The pending page-menu request, read by the page header's actions. */
export const usePageMenuRequest = pageMenuAsked.use

/** The header took the request. */
export function takePageMenuRequest(): void {
  pageMenuAsked.set(null)
}

const sectionAsked = createStore<{ section: string; what: 'menu' | 'add'; n: number } | null>('surfaceSection', null)

/**
 * Asks the web list on screen for a section's menu (`menu`, the section's id) or for a new
 * section's name field (`add`, the project's id) (native-list-menus D2).
 */
export function requestSection(section: string, what: 'menu' | 'add'): void {
  sectionAsked.set({ section, what, n: Date.now() })
}

/** The pending section request, read by the section heading or Add section. */
export const useSectionRequest = sectionAsked.use

/** The heading or Add section took the request. */
export function takeSectionRequest(): void {
  sectionAsked.set(null)
}
