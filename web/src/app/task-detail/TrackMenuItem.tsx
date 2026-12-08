// The Start or Stop item of the panel's task menu (OpenSpec change time-tracking, design D5).
// Its own module, so the task menu does not bring the Time entries dialog (TimeTab) into the first load.
import { t } from '../../lib/i18n'
import { keysOf } from '../../lib/shortcuts'
import { toggleTracking, useRunningEntry } from '../../lib/timeEntries'
import type { Task } from '../../lib/types'
import { MenuItem } from '../../ui'
import { act } from '../actionError'

export function TrackMenuItem({ task }: { task: Task }) {
  const running = useRunningEntry()
  const stop = running?.task_id === task.id
  if (task.deleted_at || (!stop && task.completed_at)) return null
  return <MenuItem label={stop ? t('Stop tracking') : t('Start tracking')} icon={stop ? 'square' : 'timer'} shortcut={keysOf('list.track')} onSelect={() => act(toggleTracking(task.id))} />
}
