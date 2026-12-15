// Confirmation dialog (OpenSpec change ui-primitives, design D9): replaces the
// browser's confirm(). Focus starts on Cancel; a destructive one ignores outside taps.
import { useState, type ReactNode } from 'react'
import { Dialog, DialogFooter } from '../overlay/Dialog'
import { Button } from '../Button'
import { ErrorText } from '../ErrorText'
import { t } from '../../lib/i18n'

export interface ConfirmDialogProps {
  title: string
  /** What happens, in the user's terms (e.g. "3 open tasks lose this label."). */
  consequence: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** Destructive (the default): an alert dialog that ignores outside taps. */
  danger?: boolean
  /** May return a promise; the confirm button is busy until it settles, then the dialog closes. */
  onConfirm: () => unknown
  onClose: () => void
}

export function ConfirmDialog({ title, consequence, confirmLabel, cancelLabel = t('Cancel'), danger = true, onConfirm, onClose }: ConfirmDialogProps) {
  const [error, setError] = useState<string | null>(null)
  const confirm = async () => {
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }
  return (
    <Dialog title={title} onClose={onClose} dismissable={!danger} role={danger ? 'alertdialog' : 'dialog'} testId="confirm-dialog">
      <div className="space-y-4">
        <div className="text-body text-default">{consequence}</div>
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} data-autofocus>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} className={danger ? 'border border-current' : undefined}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </div>
    </Dialog>
  )
}
