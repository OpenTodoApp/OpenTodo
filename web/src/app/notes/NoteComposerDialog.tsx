// The Stream's composer in a dialog (OpenSpec change capture-to-note, D1): the same
// field, the same `#project` and `@label` reading and the same draft, over any screen.
import { useRef } from 'react'
import { t } from '../../lib/i18n'
import { useLabels, useMembershipMap, useProjects } from '../../lib/localData'
import { canEditTasks, roleOf } from '../../lib/sharing'
import { Dialog } from '../../ui'
import { createNoteWithUndo } from './noteActions'
import { closeNoteComposer } from './noteComposer'
import { StreamComposer } from './NotesStream'

export default function NoteComposerDialog() {
  const projects = useProjects()
  const labels = useLabels()
  const memberships = useMembershipMap()
  const field = useRef<HTMLTextAreaElement>(null)
  return (
    <Dialog title={t('New note')} onClose={closeNoteComposer} size="md" placement="sheet" testId="note-composer-dialog">
      <StreamComposer projects={projects} labels={labels} inputRef={field} autoFocus bare
        writable={(pid) => canEditTasks(roleOf(pid, memberships))}
        onEscape={closeNoteComposer} onSaved={closeNoteComposer}
        onSave={(f) => createNoteWithUndo({ ...f, project_id: f.project_id ?? null })} />
    </Dialog>
  )
}
