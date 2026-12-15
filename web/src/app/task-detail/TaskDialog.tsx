// The centred dialog a task opens in with "Open tasks: In a dialog" (OpenSpec change
// task-dialog): the page stays behind a scrim, the docked task's detail fills a large
// card, and Escape, a click on the scrim or the detail's Close closes it. Loaded the
// first time a task opens in it. The shared Dialog's `page` placement
// (design-system-consolidation D8) keeps focus inside, the page inert and plays the exit.
import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'
import { Dialog } from '../../ui'

export default function TaskDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return <Dialog placement="page" title={t('Task details')} onClose={onClose} data-task-dialog>{children}</Dialog>
}
