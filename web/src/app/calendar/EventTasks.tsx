// The tasks of an event (OpenSpec change event-linked-tasks, design D4, variant A):
// the end of an event's popover lists the tasks that follow the event and adds one,
// due on the event's day and already linked, in the workspace's Inbox. Loaded with
// the popover, only for an event the server can follow (one with a link).
import { useState, type FormEvent } from 'react'
import { formatShort } from '../../lib/dates'
import { linkedTaskFields, useEventTasks } from '../../lib/eventLink'
import { t } from '../../lib/i18n'
import { createTask } from '../../lib/ops'
import type { CalendarEvent } from '../../lib/types'
import { Icon, Input } from '../../ui'
import { act } from '../actionError'
import { openTaskPanel } from '../panel'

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
  return (
    <section className="mt-2 space-y-1 border-t border-soft pt-2" aria-label={t('Tasks')} data-event-tasks>
      <p className="text-meta font-medium text-muted">{t('Tasks')}</p>
      {tasks.length > 0 && (
        <ul className="space-y-0.5">
          {tasks.map((tk) => (
            <li key={tk.id}>
              <button type="button" data-event-task={tk.id}
                className="flex w-full min-w-0 items-center gap-2 rounded-control px-1 py-1 text-start text-body hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
                onClick={() => { onDone?.(); openTaskPanel(tk.id) }}>
                <Icon name={tk.completed_at ? 'circle-check-big' : 'circle'} size="xs" className="shrink-0 text-faint" />
                <span className={`min-w-0 flex-1 truncate ${tk.completed_at ? 'text-muted line-through' : ''}`}>{tk.title}</span>
                {tk.due && <span className="shrink-0 text-meta text-muted">{formatShort(tk.due.date)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex items-center gap-1.5" data-event-task-add>
        <Icon name="plus" size="xs" className="shrink-0 text-faint" />
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Add task')} aria-label={t('Add task')}
          className="h-8 flex-1 text-body" />
      </form>
    </section>
  )
}
