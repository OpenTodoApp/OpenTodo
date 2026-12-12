// The note editor's latest selection (OpenSpec change notes-assistant, D3): which
// note and the selected text, kept when focus leaves the editor, so a command picked
// from the palette (which takes focus) still knows what was selected. Tiny.
import { resettable } from './moduleState'

/** The longest passage a note command sends. */
export const MAX_SELECTION = 4000

let last: { entity: string; id: string; text: string } | null = null
resettable('note selection', () => { last = null })

export function recordNoteSelection(entity: string, id: string, text: string): void {
  last = text.trim() ? { entity, id, text: text.slice(0, MAX_SELECTION) } : last?.id === id ? null : last
}

/** The text selected in standalone note `id`, or '' when none is. */
export function noteSelectionOf(id: string): string {
  return last?.entity === 'note' && last.id === id ? last.text : ''
}
