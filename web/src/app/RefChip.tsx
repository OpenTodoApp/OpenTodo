// An internal link as it reads in rendered Markdown and in the editor (OpenSpec
// change note-links, D2, D4, D7). Lazy chunk: Markdown loads it on its first
// internal link, the editor's link node with the editor.
import type { MouseEvent, ReactNode } from 'react'
import { t } from '../lib/i18n'
import { useHabitsEnabled } from '../lib/habitPrefs'
import { PRIORITY_RING } from '../lib/priority'
import { useRefTarget } from '../lib/refTarget'
import { Icon, type IconName } from '../ui'
import { openTaskPanel } from './panel'
import { navigate } from './router'

type RefKind = 'task' | 'note' | 'project'

/** Opens the target of an internal link in place (note-links D7): a task's panel or page, a project, a note. */
export function openRef(kind: RefKind, id: string, line?: string): void {
  if (kind === 'task') openTaskPanel(id)
  else navigate(kind === 'note' ? { view: 'notes', id } : { view: 'project', id })
  if (kind === 'note' && line) showLine(id, line)
}

/** The note's line with this mark, in the middle of the page and lit for a moment, once it is drawn (note-block-refs D4). */
function showLine(id: string, mark: string) {
  const until = Date.now() + 3000
  const look = () => {
    const form = document.querySelector(`[data-note-form="${CSS.escape(id)}"]`)
    const el = form?.querySelector<HTMLElement>(`[data-line-mark="${CSS.escape(mark)}"]`)
    if (!el) {
      if (Date.now() < until) requestAnimationFrame(look)
      return
    }
    el.scrollIntoView({ block: 'center' })
    // The editor draws the light (lib/editorBlockIds): a class set here would be redrawn away.
    window.dispatchEvent(new CustomEvent('opentodo:line-lit', { detail: mark }))
  }
  requestAnimationFrame(look)
}

const REF_ICON: Record<RefKind, IconName> = { note: 'notebook-pen', task: 'circle-check-big', project: 'folder' }

/**
 * An internal link as it reads everywhere (note-links D2): the item's icon and
 * title; muted, not a link, when `title` is null (D4). `onOpen` opens it in place.
 */
export function RefChip({ kind, id, title, label, done, habit, priority, onOpen, tabIndex, line, words }: { kind: RefKind; id: string; title: ReactNode | null; label: ReactNode; done?: boolean; habit?: boolean; priority?: number; onOpen?: (e: MouseEvent) => void; tabIndex?: number
  /** One line of a note, by its mark, and its first words while the note has it (note-block-refs D4). */
  line?: string; words?: string }) {
  if (title === null) return <span className="note-ref" data-ref={kind} data-ref-state="muted"><Icon name={REF_ICON[kind]} size="xs" />{label}</span>
  // A task's circle, shown only when the link is a whole line (live-task-lines D1, D2): ticking it completes the task.
  const check = kind === 'task' && !habit && <TaskLineCheck id={id} done={!!done} priority={priority ?? 4} title={typeof title === 'string' ? title : typeof label === 'string' ? label : ''} />
  return (
    <>{check}<a href={`?${kind}=${id}`} className="note-ref" data-ref={kind} data-ref-line={words ? '' : undefined} data-ref-state={done ? 'done' : 'live'} tabIndex={tabIndex}
      onClick={onOpen ?? ((e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openRef(kind, id, words ? line : undefined) })}>
      {habit ? <HabitMark done={done} /> : <Icon name={REF_ICON[kind]} size="xs" label={done ? t('Done') : undefined} />}{title}
      {words && <><Icon name="chevron-right" size="xs" className="text-faint" /><span className="note-ref__line">{words}</span></>}
    </a></>
  )
}

/**
 * The circle of a task line (live-task-lines D2): the same circle as a task row's, at the
 * line's start; it completes or reopens the task with the row's feedback and one Undo.
 * Hidden by CSS unless the link is the whole line (`.task-line`).
 */
function TaskLineCheck({ id, done, priority, title }: { id: string; done: boolean; priority: number; title: string }) {
  return (
    <button type="button" className="note-ref-check" data-task-line-check={id} aria-pressed={done}
      aria-label={done ? t('Reopen {title}', { title }) : t('Complete {title}', { title })}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void import('./undoable').then((m) => m.completeWithUndo(id, !done)) }}>
      <span data-check-mark className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors duration-(--duration-ui) ${done ? 'bg-faint border-input text-on-accent' : `${PRIORITY_RING[priority] ?? PRIORITY_RING[4]} hover:bg-success-soft`}`}>
        {done && <Icon name="check" size="xs" />}
      </span>
    </button>
  )
}

/** A habit's link (habit-notes D4): the habit mark while Habits is on, the task mark otherwise. Only habit links read the switch. */
function HabitMark({ done }: { done?: boolean }) {
  const on = useHabitsEnabled()
  return <Icon name={on ? 'leaf' : REF_ICON.task} size="xs" label={done ? t('Done') : undefined} />
}

/** A link to a task, note or project, read from the device's rows. */
export default function RefLink({ kind, id, line, children }: { kind: RefKind; id: string; line?: string; children: ReactNode }) {
  const live = useRefTarget(kind, id, line)
  return <RefChip kind={kind} id={id} title={live === undefined ? children : live?.title ?? null} done={live?.done} habit={live?.habit} priority={live?.priority} label={children} line={line} words={live?.words} />
}

