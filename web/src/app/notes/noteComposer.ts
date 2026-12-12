// New note from anywhere (OpenSpec change capture-to-note, D1, D2): whether the
// composer's dialog is open. Tiny, on the first load; the dialog itself is lazy.
import { createStore } from '../../lib/store'

const open = createStore('note composer', false)

/**
 * New note: on the Notes page in Stream mode the page's own composer takes focus;
 * anywhere else the composer opens in a dialog.
 */
export function openNoteComposer(): void {
  const field = document.querySelector<HTMLTextAreaElement>('[data-stream-field]')
  if (field) { field.focus(); return }
  open.set(true)
}

export function closeNoteComposer(): void {
  open.set(false)
}

export const useNoteComposer = (): boolean => open.use()

/** Whether the dialog is open. @internal */
export const noteComposerOpen = (): boolean => open.get()
