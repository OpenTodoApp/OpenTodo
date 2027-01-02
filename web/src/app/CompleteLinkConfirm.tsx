// The question a complete link asks (OpenSpec change complete-link, design D2): an NFC
// tag or a shortcut opens `/task/<id>?complete` in the signed-in app, which shows the
// task's title and completes it only on Complete, as ticking its row does (a repeating
// task moves to its next occurrence, with Undo). A task this device does not have, or one
// the user may only view, gets Close alone; one already done asks nothing (its page shows it).
// Loaded when a link asks.
import { useEffect } from 'react'
import { useMembershipMap, useTask } from '../lib/localData'
import { pendingCompleteLink } from '../lib/shellActions'
import { canEditTasks, roleOf } from '../lib/sharing'
import { t } from '../lib/i18n'
import { Button, Dialog, DialogFooter } from '../ui'
import { act } from './actionError'
import { completeWithUndo } from './undoable'
import { AndroidTaskBanner } from './AndroidTaskBanner'

export default function CompleteLinkConfirm({ id }: { id: string }) {
  const task = useTask(id)
  const editable = canEditTasks(roleOf(task?.project_id, useMembershipMap()))
  const close = () => pendingCompleteLink.set(null)
  const done = !!task && !task.deleted_at && task.completed_at != null
  useEffect(() => { if (done) pendingCompleteLink.set(null) }, [done])
  if (task === undefined || done) return null
  const open = !!task && !task.deleted_at
  const ready = open && editable
  const why = !open ? t('This task no longer exists.') : !editable ? t('Read-only: you are a viewer of this shared project.') : null
  return (
    <Dialog title={t('Complete task')} onClose={close} testId="complete-link">
      <div className="space-y-4">
        {open && <p className="user-text text-body text-strong" data-complete-link-title>{task.title || t('Untitled')}</p>}
        {why && <p className="text-body text-muted" data-complete-link-why>{why}</p>}
        <AndroidTaskBanner confirming={id} />
        <DialogFooter>
          <Button variant={ready ? 'secondary' : 'primary'} onClick={close} data-autofocus={ready ? undefined : true}>{ready ? t('Cancel') : t('Close')}</Button>
          {ready && <Button variant="primary" onClick={() => { close(); act(completeWithUndo(task.id, true)) }} data-autofocus data-complete-link-confirm>{t('Complete')}</Button>}
        </DialogFooter>
      </div>
    </Dialog>
  )
}
