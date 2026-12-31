// The `task-sheet` view's provider (native-task-sheet D1): mounted by the channel host while an
// iPhone's quick sheet is open, it sends each sheet its task's view again whenever the task, its
// project or the day changes, and answers `not-found` for a task that is gone. Its own chunk.
import { useEffect } from 'react'
import type { ShellChannelErrorCode, ShellTaskSheet } from '../../generated/bridge'
import { useEncryption } from '../../lib/e2ee'
import { useLiveTasks } from '../../lib/liveTasks'
import { useMembershipMap, useProjects } from '../../lib/localData'
import { has } from '../../lib/shell'
import { roleOf } from '../../lib/sharing'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useToday, useViewerZone } from '../useViews'
import { taskSheetView } from './taskSheetView'
import { usePersons } from '../people/usePeopleModel'

export interface TaskSheetSub {
  id: string
  emit: (view: ShellTaskSheet) => void
  fail: (code: ShellChannelErrorCode, message?: string) => void
}

export interface TaskSheetFeed {
  subs: Set<TaskSheetSub>
  /** Tells the host a sheet subscribed, so it answers at once. */
  added: () => void
}

export default function TaskSheetHost({ feed }: { feed: TaskSheetFeed }): null {
  const live = useLiveTasks()
  const projects = useProjects()
  const members = useMembershipMap()
  const { resolved } = useDateTimeFormat()
  const zone = useViewerZone()
  const today = useToday()
  const persons = usePersons()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  useEffect(() => {
    const send = () => {
      for (const sub of [...feed.subs]) {
        if (locked) { sub.fail('locked'); continue }
        // Still reading the tasks: the sheet waits for them.
        if (!live) continue
        const task = live.find((x) => x.id === sub.id)
        if (!task || task.deleted_at) { sub.fail('not-found', 'no such task'); continue }
        const project = task.project_id ? projects.find((p) => p.id === task.project_id && !p.deleted_at) : undefined
        sub.emit(taskSheetView(task, { today, zone, dateTime: resolved, project, readOnly: roleOf(task.project_id, members) === 'viewer', people: persons?.with(task).map((p) => p.name), dayPicker: has('day-picker') }))
      }
    }
    feed.added = send
    send()
  }, [feed, live, projects, members, resolved, zone, today, locked, persons])
  return null
}
