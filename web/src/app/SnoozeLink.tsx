import { Dialog } from '../ui'
import { t } from '../lib/i18n'
import { shell } from '../lib/shell'
import { pendingSnooze } from '../lib/shellActions'
import SnoozeUntil from './SnoozeUntil'

export default function SnoozeLink({ id, at }: { id: string; at: number }) {
  const confirm = shell()?.confirmSnooze
  if (!confirm) return null
  const close = () => pendingSnooze.set(null)
  return (
    <Dialog title={t('Snooze')} onClose={close}>
      <SnoozeUntil firing={at} onCancel={close} onSnooze={(until) => { confirm(id, at, until); close() }} />
    </Dialog>
  )
}
