// Opening a task's `note` origin (OpenSpec change note-tasks, design D2): the
// note in the app, or a message when it is gone. The check runs on activation,
// so a task row never subscribes to the notes.
import { t } from '../lib/i18n'
import { noteIsLive } from '../lib/noteLive'
import { showActionToast } from './bulk/toastStore'
import { navigate } from './router'

/** Opens the note `id` names, or says it is gone when it is not on the device or is in the Trash. */
export async function openNoteOrigin(id: string): Promise<void> {
  if (await noteIsLive(id)) navigate({ view: 'notes', id })
  else showActionToast(t('This note is no longer here.'))
}
