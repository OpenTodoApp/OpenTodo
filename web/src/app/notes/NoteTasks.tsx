// Tasks from this note (OpenSpec change note-tasks, design D4): under an open note,
// the tasks made from it, open ones first, then done ones; each ticks and opens.
// Nothing is drawn when there are none.
import { useMemo } from 'react'
import { t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { tasksFromNote } from '../../lib/noteOrigins'
import { PRIORITY_RING } from '../../lib/priority'
import { Icon } from '../../ui'
import { completeWithUndo } from '../undoable'
import { openNote } from './openNote'

export function NoteTasks({ noteId, readOnly }: { noteId: string; readOnly: boolean }) {
  const all = useLiveTasks()
  const tasks = useMemo(() => (all ? tasksFromNote(all, noteId) : []), [all, noteId])
  if (tasks.length === 0) return null
  return (
    <section aria-label={t('Tasks from this note')} className="linked-refs" data-note-tasks={noteId}>
      <h2 className="linked-refs__head">{t('Tasks from this note')}</h2>
      <ul className="space-y-0.5">
        {tasks.map((task) => (
          <li key={task.id} className="flex min-h-8 items-center gap-2 rounded-control px-2 hover:bg-sunken pointer-coarse:min-h-12 dark:hover:bg-raised" data-note-task={task.id}>
            <button type="button" aria-pressed={!!task.completed_at} disabled={readOnly}
              aria-label={task.completed_at ? t('Reopen {title}', { title: task.title }) : t('Complete {title}', { title: task.title })}
              onClick={() => void completeWithUndo(task.id, !task.completed_at)}
              className="touch-target inline-flex size-5 shrink-0 items-center justify-center rounded-full">
              <span data-check-mark className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${task.completed_at ? 'border-accent bg-accent text-on-accent' : `${PRIORITY_RING[task.priority]} hover:bg-success-soft`}`}>
                {task.completed_at && <Icon name="check" size={10} />}
              </span>
            </button>
            <button type="button" onClick={() => openNote({ source: 'task', id: task.id })}
              className={`user-text min-w-0 flex-1 text-start text-body max-md:line-clamp-2 md:truncate ${task.completed_at ? 'text-faint line-through' : 'text-default'}`}>
              {task.title || <span className="italic text-faint">{t('Untitled')}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
