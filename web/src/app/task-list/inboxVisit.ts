// An Inbox visit (OpenSpec change inbox-scheduled-held): while the Inbox list is on
// screen, a task scheduled out of it keeps its row (lib/inboxHold, D2) and the offer
// names where it went, with Open (D3). Leaving the Inbox ends every hold.
import { useEffect } from 'react'
import { currentDateTime, logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { enterInbox, takeMoved } from '../../lib/inboxHold'
import { movedWhere } from '../addedWhere'
import { ACTION_TOAST_MS, rewordToasts, type BulkToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { selectTask } from '../signals'

/** "Date changed" becomes "Moved to Friday" with Open, for a batch that scheduled tasks out of the Inbox. */
export function rewordMoved(toast: BulkToast): BulkToast {
  const tasks = toast.action ? null : takeMoved(toast.undoId)
  const where = tasks && movedWhere(tasks, logicalToday(), currentDateTime())
  if (!tasks || !where) return toast
  const open = () => {
    if (tasks.length === 1) selectTask.set(tasks[0].id)
    navigate({ view: where.view })
  }
  return { ...toast, label: where.label, ttl: toast.ttl ?? ACTION_TOAST_MS, action: { label: t('Open'), run: open } }
}

/** Marks the Inbox list as on screen while `on`. */
export function useInboxVisit(on: boolean): void {
  useEffect(() => {
    if (!on) return
    const leave = enterInbox()
    const off = rewordToasts(rewordMoved)
    return () => { off(); leave() }
  }, [on])
}
