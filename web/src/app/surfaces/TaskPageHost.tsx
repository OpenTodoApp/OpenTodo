// The `task-page` view's provider (native-task-page D1): mounted by the channel host while an
// iPhone's native task page is open, one feed per open page, each sending its task's view again
// whenever the task, its subtasks, labels, reminders, comments or attachments change, and
// answering `not-found` for a task that is gone. Its own chunk, as TaskSheetHost.
import { useEffect, useMemo, useState } from 'react'
import type { ShellChannelErrorCode, ShellTaskPage } from '../../generated/bridge'
import { useEncryption } from '../../lib/e2ee'
import { resolveLabels } from '../../lib/labels'
import { useMembershipMap, useTaskReminders } from '../../lib/liveData'
import { useLiveTasks } from '../../lib/liveTasks'
import { useLabels, useLiveCommentCount, useProjects, useSubtasks, useTaskAttachments } from '../../lib/localData'
import { roleOf } from '../../lib/sharing'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { usePersons } from '../people/usePeopleModel'
import { useToday, useViewerZone } from '../useViews'
import { taskPageView } from './taskPageView'

export interface TaskPageSub {
  id: string
  emit: (view: ShellTaskPage) => void
  fail: (code: ShellChannelErrorCode, message?: string) => void
}

export interface TaskPageFeed {
  subs: Set<TaskPageSub>
  /** Tells the host the subscriptions changed. */
  changed: () => void
}

export default function TaskPageHost({ feed }: { feed: TaskPageFeed }) {
  const [subs, setSubs] = useState<TaskPageSub[]>(() => [...feed.subs])
  useEffect(() => {
    feed.changed = () => setSubs([...feed.subs])
    feed.changed()
  }, [feed])
  return <>{subs.map((s, i) => <PageFeed key={`${s.id}:${i}`} sub={s} />)}</>
}

function PageFeed({ sub }: { sub: TaskPageSub }): null {
  const live = useLiveTasks()
  const projects = useProjects()
  const members = useMembershipMap()
  const labels = useLabels()
  const { resolved } = useDateTimeFormat()
  const zone = useViewerZone()
  const today = useToday()
  const persons = usePersons()
  const subtasks = useSubtasks(sub.id)
  const reminderList = useTaskReminders(sub.id)
  const reminders = reminderList.length
  const comments = useLiveCommentCount(sub.id)
  const attachments = useTaskAttachments(sub.id).length
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const byId = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  useEffect(() => {
    if (locked) { sub.fail('locked'); return }
    // Still reading the tasks: the page waits for them.
    if (!live) return
    const task = live.find((x) => x.id === sub.id)
    if (!task || task.deleted_at) { sub.fail('not-found', 'no such task'); return }
    const project = task.project_id ? projects.find((p) => p.id === task.project_id && !p.deleted_at) : undefined
    sub.emit(taskPageView(task, {
      today, zone, dateTime: resolved, project, readOnly: roleOf(task.project_id, members) === 'viewer',
      people: persons?.with(task).map((p) => p.name),
      labels: resolveLabels(task.labels ?? [], byId), subtasks, reminders, reminderList, comments, attachments,
    }))
  }, [sub, live, projects, members, resolved, zone, today, persons, byId, subtasks, reminders, reminderList, comments, attachments, locked])
  return null
}
