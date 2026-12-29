// Today's card opens the same actions as the habit board, at the pointer or focused control.
import type { Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { ActionMenu } from '../../ui'
import { habitActionItems } from './HabitRow'

export default function HabitCardMenu({ task, kept, today, at, onClose }: {
  task: Task; kept: boolean; today: string; at: { x: number; y: number }; onClose: () => void
}) {
  return <ActionMenu label={t('More ways to check in {title}', { title: task.title || t('Untitled') })}
    groups={[{ items: habitActionItems(task, kept ? 'kept' : 'due', today) }]} width="sm:w-56" align="start"
    open onOpenChange={(open) => { if (!open) onClose() }}
    trigger={<span className="sr-only" />} triggerClassName="sr-only"
    triggerProps={{ tabIndex: -1, style: { /* physical: at the pointer */ position: 'fixed', left: at.x, top: at.y } }} />
}
