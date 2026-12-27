// Collections (OpenSpec change notes-atlas, design D3): a project's notes, opened from the
// sidebar as the notes list with that project's chip. The chips live on this device; an
// open notes page takes the new chips from the event, a page opened later reads them.
import { writeJSON } from '../../lib/deviceStorage'
import { navigate } from '../router'

export const NOTE_TOKENS_KEY = 'opentodo.notes.tokens'
export const COLLECTION_EVENT = 'opentodo:notes-collection'

export function openCollection(id: string, name: string) {
  const tokens = [{ key: 'in' as const, id, name }]
  writeJSON(NOTE_TOKENS_KEY, tokens)
  window.dispatchEvent(new CustomEvent(COLLECTION_EVENT, { detail: tokens }))
  navigate({ view: 'notes' })
}
