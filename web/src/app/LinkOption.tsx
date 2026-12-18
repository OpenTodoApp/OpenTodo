// One row of the `[[` link picker (OpenSpec change note-links, design D3): the
// item's icon and title, then a faint second line (its project, or a subtask's
// parent); a done task or an archived project reads muted. A habit, while Habits is
// on, shows the habit mark and its kept measure instead (habit-notes D4). Lazy chunk only.
import type { LinkKind } from '../lib/noteLinkGrammar'
import type { LinkCandidate } from '../lib/linkPicker'
import { t } from '../lib/i18n'
import { Icon, type IconName } from '../ui'

export const LINK_ICON: Record<LinkKind, IconName> = { note: 'notebook-pen', task: 'circle-check-big', project: 'folder' }
/** The habit mark (habit-notes D4): a link to a habit while Habits is on, in the picker and in rendered links. */
export const HABIT_ICON: IconName = 'leaf'
/** Show connections (notes-graph D3), wherever it is offered. */
export const CONNECTIONS_ICON: IconName = 'waypoints'

/** The group a row is listed under: lines of notes (note-block-refs) after the notes, tasks and projects. */
export function linkGroup(c: LinkCandidate): LinkKind | 'line' {
  return c.line ? 'line' : c.kind
}

export function linkGroupLabel(group: LinkKind | 'line'): string {
  return group === 'line' ? t('Lines in notes') : group === 'note' ? t('Notes') : group === 'task' ? t('Tasks') : t('Projects')
}

export function LinkOption({ c }: { c: LinkCandidate }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2" data-link-option={c.kind}>
      <Icon name={c.habit ? HABIT_ICON : c.day ? 'calendar-days' : c.line ? (c.line.task ? 'list-checks' : 'text-quote') : LINK_ICON[c.kind]} size="sm" className="shrink-0 text-muted" />
      <span className={`user-text min-w-0 truncate ${c.done ? 'text-muted line-through' : ''}`}>{c.title}</span>
      {c.habit?.measure && <span className="ms-auto shrink-0 text-meta tabular-nums text-muted" data-link-measure>{c.habit.measure}</span>}
      {c.secondary && !c.habit?.measure && <span className="user-text ms-auto min-w-0 max-w-[45%] shrink truncate text-meta text-faint">{c.secondary}</span>}
    </span>
  )
}
