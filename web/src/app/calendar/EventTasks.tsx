// The tasks of an event (OpenSpec change event-linked-tasks, design D4, variant A):
// the end of an event's popover lists the tasks that follow the event and adds one,
// due on the event's day and already linked, in the workspace's Inbox. Loaded with
// the popover, only for an event the server can follow (one with a link). Typing also
// offers open tasks that match, to link one that already exists (#3897).
import { useMemo, useState, type FormEvent } from 'react'
import { linkedTaskFields, useEventTasks } from '../../lib/eventLink'
import { t } from '../../lib/i18n'
import { useProjects } from '../../lib/localData'
import { useOpenTasks } from '../../lib/liveTasks'
import { createTask, updateTask } from '../../lib/ops'
import type { CalendarEvent, Task } from '../../lib/types'
import { planSearchTasks } from './planSource'
import { Icon, Input } from '../../ui'
import { act } from '../actionError'
import { EventTaskRow } from './EventTaskRow'

export default function EventTasks({ ev, onDone }: { ev: CalendarEvent; onDone?: () => void }) {
  const tasks = useEventTasks(ev.link)
  const [title, setTitle] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    const text = title.trim()
    if (!text) return
    setTitle('')
    act(createTask({ title: text, ...linkedTaskFields(ev) }))
  }
  const open = useOpenTasks()
  const projects = useProjects()
  const matches = useMemo(() => (title.trim().length < 2 ? [] : planSearchTasks(title, { projects, tasks: open }).filter((tk) => tk.event_link !== ev.link && !tk.habit).slice(0, 5)), [title, projects, open, ev.link])
  // An existing task follows the event from its day, keeping its own time.
  const link = (tk: Task) => {
    const f = linkedTaskFields(ev)
    setTitle('')
    act(updateTask(tk.id, { event_link: f.event_link, event_at: f.event_at, due: tk.due ? { ...tk.due, date: f.due.date } : f.due }))
  }
  return (
    <section className="mt-2 space-y-1 border-t border-soft pt-2" aria-label={t('Tasks')} data-event-tasks>
      <p className="text-meta font-medium text-muted">{t('Tasks')}</p>
      {tasks.length > 0 && (
        <ul className="space-y-0.5">
          {tasks.map((tk) => (
            <li key={tk.id}><EventTaskRow task={tk} onDone={onDone} /></li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex items-center gap-1.5" data-event-task-add>
        <Icon name="plus" size="xs" className="shrink-0 text-faint" />
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Add task')} aria-label={t('Add task')}
          className="h-8 flex-1 text-body" />
      </form>
      {matches.length > 0 && (
        <ul className="space-y-0.5" aria-label={t('Link a task that exists')} data-event-task-matches>
          {matches.map((tk) => (
            <li key={tk.id}>
              <button type="button" onClick={() => link(tk)} data-event-task-link={tk.id}
                className="flex min-h-8 w-full items-center gap-1.5 rounded-control px-1 text-start text-body text-default hover:bg-sunken focus-visible:outline-2 focus-visible:outline-focus">
                <Icon name="link" size="xs" className="shrink-0 text-faint" />
                <span className="min-w-0 flex-1 truncate">{t('Link “{title}”', { title: tk.title })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
