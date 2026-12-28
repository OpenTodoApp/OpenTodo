// Collections (OpenSpec change notes-atlas, design D3): a project's notes, opened from the
// sidebar as the notes list with that project's chip. The chips live on this device; an
// open notes page takes the new chips from the event, a page opened later reads them.
import { writeJSON } from '../../lib/deviceStorage'
import type { Note, Project } from '../../lib/types'
import { navigate } from '../router'

export const NOTE_TOKENS_KEY = 'opentodo.notes.tokens'
export const COLLECTION_EVENT = 'opentodo:notes-collection'

/** How many collections the sidebar and the Sheets list, the fullest first. */
export const COLLECTIONS_SHOWN = 8

/** The projects that hold notes on the lists, the fullest first, each with how many. */
export function noteCollections(notes: readonly Note[], projects: readonly Project[]): { p: Project; n: number }[] {
  const count = new Map<string, number>()
  for (const n of notes) if (!n.deleted_at && !n.shelved_at && n.project_id) count.set(n.project_id, (count.get(n.project_id) ?? 0) + 1)
  return projects.filter((p) => !p.deleted_at && !p.archived && count.has(p.id))
    .map((p) => ({ p, n: count.get(p.id) as number }))
    .sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name))
    .slice(0, COLLECTIONS_SHOWN)
}

export function openCollection(id: string, name: string) {
  const tokens = [{ key: 'in' as const, id, name }]
  writeJSON(NOTE_TOKENS_KEY, tokens)
  window.dispatchEvent(new CustomEvent(COLLECTION_EVENT, { detail: tokens }))
  navigate({ view: 'notes' })
}

/** The address of Notes narrowed to a project (project-notes-native D2), for a native list that opens a route. */
export function collectionPath(id: string): string {
  return `/notes?project=${encodeURIComponent(id)}`
}

/** The project of `/notes?project=<id>`, taken once as the page's chip and dropped from the address. */
export function takeCollectionParam(): { key: 'in'; id: string; name: string }[] | null {
  const params = new URLSearchParams(location.search)
  const id = params.get('project')
  if (!id) return null
  params.delete('project')
  const rest = params.toString()
  history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}`)
  // The chip shows the project's current name; the name is looked up by id (noteQuery chipText).
  const tokens = [{ key: 'in' as const, id, name: '' }]
  writeJSON(NOTE_TOKENS_KEY, tokens)
  return tokens
}
