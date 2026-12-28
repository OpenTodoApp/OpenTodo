// The project's notes on its page (OpenSpec change project-notes-together, design D1, D2):
// after the tasks, a Notes group with the project's standalone notes that are not shelved,
// the most recently changed first, at most PROJECT_NOTES_SHOWN with "Show all" opening Notes
// narrowed to the project. Each row is the Notes page's own row and menu (Pin; for an editor
// Make task, Turn into task and Delete); an editor also gets New note in the header. Nothing
// is drawn when the project has no such notes. A lazy chunk: the notes table is not part of
// the first load.
import { useMemo } from 'react'
import { t } from '../lib/i18n'
import { isFavourite, setFavourite } from '../lib/favourites'
import { useLabels, useMembership, useUserPrefsRow } from '../lib/localData'
import { noteEntries, type NoteEntry } from '../lib/noteList'
import { createNote } from '../lib/noteOps'
import { useNoteRowsLoaded } from '../lib/noteRows'
import { canEditTasks, roleOf } from '../lib/sharing'
import type { Label, Note, Project } from '../lib/types'
import { Button, ListGroupHeader } from '../ui'
import { act } from './actionError'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { NoteMenu, NoteRow } from './notes/NoteRow'
import { deleteNote, makeTask, turnNoteIntoTask } from './notes/noteActions'
import { openCollection } from './notes/noteCollections'
import { openNote } from './notes/openNote'
import { navigate } from './router'
import { relativeLabel } from './task-detail/RelativeTime'

/** How many notes the group lists before "Show all". */
export const PROJECT_NOTES_SHOWN = 5

/** The project's standalone notes on the lists: not deleted, not shelved, newest change first. */
export function projectNotes(notes: readonly Note[], projectId: string): NoteEntry[] {
  return noteEntries([], [], notes.filter((n) => n.project_id === projectId && !n.shelved_at))
}

export default function ProjectNotesGroup({ project }: { project: Project }) {
  const rows = useNoteRowsLoaded()
  const labels = useLabels()
  const membership = useMembership(project.id)
  const dt = useDateTimeFormat()
  const prefs = useUserPrefsRow()
  const entries = useMemo(() => (rows ? projectNotes(rows, project.id) : []), [rows, project.id])
  if (entries.length === 0 || membership === undefined) return null
  const editable = canEditTasks(roleOf(project.id, new Map(membership ? [[project.id, membership]] : [])))
  const labelById = new Map(labels.map((l) => [l.id, l]))
  const now = Date.now()
  const newNote = () => act(createNote({ project_id: project.id }).then((id) => navigate({ view: 'notes', id })))
  return (
    <section className="mb-4 mt-2" aria-label={t('Notes')} data-project-notes={project.id}>
      <ListGroupHeader title={t('Notes')} count={entries.length} countLabel={(n) => t('{n, plural, one {# note} other {# notes}}', { n })}
        actions={editable ? <Button variant="ghost" size="sm" icon="plus" onClick={newNote} data-project-notes-new>{t('New note')}</Button> : undefined} />
      <ul className="space-y-px" aria-label={t('Notes')}>
        {entries.slice(0, PROJECT_NOTES_SHOWN).map((entry) => (
          <NoteRow key={entry.key} entry={entry}
            labels={entry.labels.map((l) => labelById.get(l)).filter((l): l is Label => !!l && !l.deleted_at)}
            updated={entry.updated ? relativeLabel(entry.updated, now, (ms) => dt.formatInstant(ms, 'date')) : ''}
            updatedTitle={entry.updated ? dt.formatInstant(entry.updated, 'datetime') : undefined}
            onOpen={() => openNote(entry)}
            menu={<NoteMenu pinned={isFavourite(prefs, 'note', entry.id)} onPin={() => act(setFavourite('note', entry.id, !isFavourite(prefs, 'note', entry.id)))}
              onMakeTask={editable ? () => void makeTask(entry.id) : undefined}
              onTurnIntoTask={editable ? () => void turnNoteIntoTask(entry.id) : undefined} onDelete={editable ? () => void deleteNote(entry.id) : undefined} />} />
        ))}
      </ul>
      {entries.length > PROJECT_NOTES_SHOWN && (
        <Button variant="ghost" size="sm" className="ms-7 mt-1 text-muted" onClick={() => openCollection(project.id, project.name)} data-project-notes-all>
          {t('Show all ({n})', { n: entries.length })}
        </Button>
      )}
    </section>
  )
}
