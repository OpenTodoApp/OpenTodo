// The standalone notes of the current workspace (OpenSpec change notes-overview,
// design D3): one shared live snapshot of the `notes` table, partitioned like the
// tasks (a note with a project follows its project, one without its own
// `workspace_id`). Imported only by the lazy Notes page and its callers, so the
// first load carries none of it.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { liveSnapshot } from './liveSnapshot'
import { tasksIn, readWorkspaceState } from './workspaces'
import type { Note } from './types'

const NO_NOTES: Note[] = []

const noteRows = liveSnapshot('notes', async () => {
  const [state, projects, notes] = await Promise.all([readWorkspaceState(), db.projects.toArray(), db.notes.toArray()])
  return tasksIn(state, projects, notes)
})

/** Every note row of the current workspace, deleted ones too (the list leaves them out); undefined until loaded. */
export function useNoteRowsLoaded(): Note[] | undefined {
  return noteRows.use()
}

/** Like useNoteRowsLoaded, empty while loading. */
export function useNoteRows(): Note[] {
  return noteRows.use() ?? NO_NOTES
}

/**
 * The note `id` when the database holds it in the current workspace, else null.
 * The shared snapshot reads the table again only after a write commits, so a note
 * this tab has just created is in the database before it is in the snapshot.
 */
async function noteHere(id: string): Promise<Note | null> {
  const note = await db.notes.get(id)
  if (!note) return null
  const [state, projects] = await Promise.all([readWorkspaceState(), db.projects.toArray()])
  return tasksIn(state, projects, [note])[0] ?? null
}

/**
 * One note, live; undefined while loading, null when it does not exist.
 * `anyWorkspace` finds it in every workspace: the daily note is one per day for the
 * account, so it opens from whichever workspace is current (GitHub issue #3190).
 */
export function useNoteRow(id: string | null | undefined, anyWorkspace = false): Note | null | undefined {
  const rows = noteRows.use()
  const row = id && rows ? rows.find((n) => n.id === id) : undefined
  // A loaded snapshot without the note asks the database, so a note just created is not taken for one deleted.
  const miss = !!id && !!rows && !row
  const checked = useLiveQuery(async () => (miss && id ? { id, note: anyWorkspace ? (await db.notes.get(id)) ?? null : await noteHere(id) } : null), [id, miss, anyWorkspace])
  if (!id) return null
  if (!rows) return undefined
  if (row) return row
  return checked?.id === id ? checked.note : undefined
}
