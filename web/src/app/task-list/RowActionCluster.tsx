// Revealed row actions (OpenSpec change rows-v2, task-list-presentation "Revealed
// row actions", design D7): Edit (row-edit-action D1) or Show details (row-expand D2),
// Schedule, Priority and More at the row's right edge, in
// the place of the trailing group while the pointer is over the row or focus is
// inside the cluster itself (inbox-row-polish D1: the cursor on the row's open control
// alone does not reveal them, so they never cover the title as `j` and `k` move). They are real buttons at all times (reachable by Tab, never hover-only);
// CSS shows them only on a fine pointer from 768 px, and on touch they are not
// displayed at all, so they are neither tab stops nor heard there. Each writes through
// the same path as its key: Priority as one undo step, More through the list's
// actions menu, Schedule through the panel's Do on editor.
import { Suspense, useRef, useState, type KeyboardEvent } from 'react'
import { lazy } from '../../lib/lazy'
import { act } from '../actionError'
import { priorityShort } from '../../lib/priority'
import { keysOf } from '../../lib/shortcuts'
import type { Priority, Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { priorityUndoable } from '../../lib/undoActions'
import { Icon, IconButton, Menu, MenuItem } from '../../ui'
import { slotAction, slotLabel, useSlotState } from './slotActions'
import { focusMenuLabel, runFocusPress, useFocusMenuState } from '../focus/focusRequest'
import { useRoute } from '../router'

const RowSchedule = lazy(() => import('./RowSchedule'))


/** Keeps a focused action fully visible above the toast and the selection bar (WCAG 2.2 2.4.11). */
function reveal(el: HTMLElement) {
  el.scrollIntoView?.({ block: 'nearest' })
}

export function RowActionCluster({ task, onMore, force = false, editable = true, details, onEdit }: {
  task: Task
  /** The user may change the task: Schedule, Priority and More; a viewer's cluster has Show details only. */
  editable?: boolean
  /** Show details / Hide details (row-expand D2), when the row can expand and offers no Edit. */
  details?: { expanded: boolean; controls: string; onToggle: () => void }
  /** Edit (row-edit-action D1): the list's inline editor, as F2 opens it; it takes Show details' place. */
  onEdit?: () => void
  /** Opens the row menu, as `.` does; without it the cluster has no More button. */
  onMore?: (from: HTMLElement) => void
  /** Stories: shown as if hovered (the visual gate cannot hover). */
  force?: boolean
}) {
  const [scheduling, setScheduling] = useState(false)
  const schedule = useRef<HTMLButtonElement>(null)
  // Take a slot / Give back the slot on Today with a limit (today-closed-list D3); personal, so viewers too.
  const slot = useSlotState(task.id)
  const slotRun = slotAction(task.id, slot)
  // Add to today's focus / Remove from focus on Today (fewer-destinations D5), as `f` does; personal, so viewers too.
  const onToday = useRoute().view === 'today'
  const focus = useFocusMenuState(task)
  // Esc on an action goes back to the row's open control.
  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key !== 'Escape' || scheduling) return
    const open = e.currentTarget.closest('li')?.querySelector<HTMLElement>('[data-row-open]')
    if (!open) return
    e.preventDefault()
    e.stopPropagation()
    open.focus()
  }
  // Hidden actions take no clicks: the trailing group's origin link stays under the pointer.
  // A focused part of the row's facts (a cut project name takes focus to show it whole) is never
  // covered by the actions that its focus would reveal over the row's end (WCAG 2.4.11, large text),
  // nor is the urgency score while it has the focus (urgency-sort D4).
  const shown = force || scheduling ? 'opacity-100' : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100 group-has-[[data-project]_:focus-visible]:pointer-events-none! group-has-[[data-project]_:focus-visible]:opacity-0! group-has-[[data-row-meta]_:focus-visible]:pointer-events-none! group-has-[[data-row-meta]_:focus-visible]:opacity-0! group-has-[[data-urgency-chip]:focus-visible]:pointer-events-none! group-has-[[data-urgency-chip]:focus-visible]:opacity-0!'
  return (
    <span data-row-actions="" onKeyDown={onKeyDown} onFocus={(e) => reveal(e.target as HTMLElement)}
      className={`absolute top-px inset-e-1 z-raised hidden items-center gap-2 rounded-control border border-strong bg-pop px-0.5 shadow-2 transition-opacity duration-(--duration-ui) md:pointer-fine:flex ${shown}`}>
      {editable && onEdit ? (
        <IconButton icon="pencil" size="sm" label={t('Edit')} shortcut={keysOf('list.edit-inline')} data-row-action="edit"
          // The editor replaces the actions: the click must not reach the row as a click on its empty area.
          onClick={(e) => { e.stopPropagation(); onEdit() }} />
      ) : details && (
        <IconButton icon="chevron-down" size="sm" label={details.expanded ? t('Hide details') : t('Show details')}
          shortcut={keysOf(details.expanded ? 'list.collapse' : 'list.expand')} aria-expanded={details.expanded}
          aria-controls={details.expanded ? details.controls : undefined} data-row-action="details" onClick={details.onToggle}
          className={details.expanded ? '[&_svg]:rotate-180' : undefined} />
      )}
      {slot && slotRun && (
        <IconButton icon={slot === 'waiting' ? 'arrow-up' : 'undo-2'} size="sm" label={slotLabel(slot)} data-row-action="slot" onClick={slotRun} />
      )}
      {onToday && focus && (
        <IconButton icon={focus === 'remove' ? 'x' : 'sun'} size="sm" label={focusMenuLabel(focus)} shortcut={keysOf('today.focus')}
          aria-pressed={focus === 'remove'} data-row-action="today-focus" onClick={() => runFocusPress(task.id)} />
      )}
      {editable && <>
      <IconButton ref={schedule} icon="calendar-days" size="sm" label={t('Schedule')} aria-haspopup="dialog" aria-expanded={scheduling}
        data-row-action="schedule" onClick={() => setScheduling(true)} />
      <Menu kind="menu" label={`${t('Priority')}: ${priorityShort(task.priority)}`} tip={t('Priority')} tipShortcut={keysOf('list.priority')} align="end" width="sm:w-40"
        triggerProps={{ 'data-row-action': 'priority' }}
        trigger={<Icon name="flag" size="sm" />}
        triggerClassName="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm">
        {([1, 2, 3, 4] as Priority[]).map((p) => (
          <MenuItem key={p} label={priorityShort(p)} checked={task.priority === p} onSelect={() => act(priorityUndoable(task.id, p))} />
        ))}
      </Menu>
      {onMore && <IconButton icon="ellipsis" size="sm" label={t('More actions')} shortcut={keysOf('list.actions')} data-row-action="more" onClick={(e) => onMore(e.currentTarget)} />}
      </>}
      {scheduling && (
        <Suspense fallback={null}>
          <RowSchedule task={task} anchor={schedule} onClose={() => setScheduling(false)} />
        </Suspense>
      )}
    </span>
  )
}
