// The task's header menu, shared by the docked panel and the task page (OpenSpec
// change task-full-page): Copy link, Help, the parent and recurring task, Version
// history and Time entries (task-panel-timeline D4), time tracking, Focus, the task page, Duplicate, Attach, Remove origin, the
// assistant's Rewrite this, Find a slot and Break this down, Won't do and Delete. The page has no Expand: it already is the page.
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { openHabitForm } from '../habits/habitFormStore'
import { keysOf } from '../../lib/shortcuts'
import { openHelp } from '../../lib/helpRequest'
import { canTurnIntoProject, originRemovedUndoable } from '../../lib/undoActions'
import { taskToProjectWithUndo } from '../undoable'
import { t } from '../../lib/i18n'
import { Icon, Menu, MenuGroup, MenuItem, MenuSeparator } from '../../ui'
import { act } from '../actionError'
import { navigate } from '../router'
import { requestAttach } from './attachRequest'
import { startFocusOn } from '../focus/startFocus'
import { FocusMenuItem } from '../focus/focusRequest'
import { TrackMenuItem } from './TrackMenuItem'
import { showTaskDialog } from './taskDialogs'
import { useFeature } from '../../lib/features'
import { openConnections, useConnected } from '../signals'
import type { TaskDetailModel } from './useTaskDetail'
import { duplicateTask } from '../../lib/duplicate'

/**
 * The phone page's stepping (phone-calm D2): the place in the list and the two steps, and whether this
 * device puts the arrows in the bar instead (phone-task-bar-arrows D1); then the menu keeps only the switch.
 */
export interface TaskMenuStep { position: string; hasPrev: boolean; hasNext: boolean; onStep: (step: 1 | -1) => void; arrows: boolean; onArrows: (on: boolean) => void }

export function TaskActionsMenu({ m, page, readOnly, onOpen, step }: { m: TaskDetailModel; page: boolean; readOnly: boolean; onOpen?: (id: string) => void; step?: TaskMenuStep }) {
  const { task, parent, series } = m
  const connected = useConnected('task', task?.id)
  const habits = useHabitsEnabled()
  const tracking = useFeature('time-tracking')
  // Items of a switched-off feature are not offered (#3503), as the row menu already does.
  const focusOn = useFeature('focus')
  if (!task) return null
  const done = !!task.completed_at
  return (
    <Menu kind="menu" label={t('Task actions')} trigger={<Icon name="ellipsis" size="md" />} triggerClassName={page ? 'ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 py-1.5' : 'ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm touch-target'} width="sm:w-60">
      {step && !step.arrows && <>
        <MenuItem label={t('Next task')} icon="arrow-down" description={step.position} disabled={!step.hasNext} onSelect={() => step.onStep(1)} data-task-next />
        <MenuItem label={t('Previous task')} icon="arrow-up" disabled={!step.hasPrev} onSelect={() => step.onStep(-1)} data-task-prev />
      </>}
      {step && <MenuItem label={t('Arrows in the bar')} checked={step.arrows} description={step.arrows ? step.position : undefined} onSelect={() => step.onArrows(!step.arrows)} data-task-bar-arrows />}
      <MenuItem label={t('Copy link')} icon="link" onSelect={m.copyLink} />
      <MenuItem label={t('Help')} icon="circle-help" description={t('The guide to the task page')} onSelect={() => openHelp('task-panel')} />
      {!page && <MenuItem label={t('Expand')} icon="external-link" description={t('Open the task as a page')} onSelect={() => navigate({ view: 'task', id: task.id })} />}
      {/* What links with the task (notes-graph D3), offered while something does. */}
      {connected && <MenuItem label={t('Show connections')} icon="waypoints" onSelect={() => openConnections('task', task.id)} data-show-connections />}
      {parent && <MenuItem label={t('Open parent task')} icon="corner-down-right" onSelect={() => onOpen?.(parent.id)} />}
      {series && <MenuItem label={t('Open recurring task')} icon="repeat" onSelect={() => onOpen?.(series.id)} />}
      {/* A frame later, once the menu gave focus back to its button: the dialog returns it there on close. */}
      <MenuItem label={t('Version history')} icon="history" onSelect={() => requestAnimationFrame(() => showTaskDialog(task.id, 'history'))} data-open-history />
      {tracking && <MenuItem label={t('Time entries')} icon="timer" onSelect={() => requestAnimationFrame(() => showTaskDialog(task.id, 'time'))} data-open-time />}
      {!readOnly && tracking && <TrackMenuItem task={task} />}
      {!readOnly && focusOn && !done && !task.deleted_at && <MenuItem label={t('Focus on this task')} icon="clock" description={t('One task, a timer, a break when you need one')} onSelect={() => act(startFocusOn(task.id))} />}
      {/* Today's focus is personal (phone-touch-focus): viewers too. */}
      <FocusMenuItem task={task} />
      {m.canPublish && <MenuItem label={m.pageStatus ? t('Task page…') : t('Publish task page…')} icon="globe"
        description={m.online ? t('A page anyone with the link can open, reply to and tick') : t('Task pages need a connection')}
        disabled={!m.online} onSelect={() => m.setPageDialog(true)} data-publish-page />}
      {/* Make it a habit (habits-home D9): while Habits is on, for a task that is not one yet. */}
      {habits && !readOnly && !done && !task.deleted_at && !task.habit && !task.series_id && (
        <MenuItem label={t('Make it a habit')} icon="leaf" onSelect={() => openHabitForm({ taskId: task.id })} data-make-habit />
      )}
      {!readOnly && <MenuItem label={t('Duplicate')} icon="copy" shortcut={keysOf('list.duplicate')} onSelect={() => void duplicateTask(task.id).then((id) => onOpen?.(id))} />}
      {/* The phone page's Attach chip holds both (phone-ease D6). */}
      {!readOnly && !step && <MenuItem label={t('Attach')} icon="paperclip" description={t('Or paste or drop files on the task')} onSelect={() => requestAttach(task.id)} />}
      {!readOnly && !step && <MenuItem label={t('Add a link…')} icon="link" onSelect={() => requestAttach(task.id, 'link')} />}
      {/* The origin's Remove lives here; its row opens the source (task-panel-facets). */}
      {!readOnly && task.origin && <MenuItem label={t('Remove origin')} icon="x" onSelect={() => act(originRemovedUndoable(task.id))} />}
      {/* The assistant's skills on this task (assistant-skills, assistant-in-context), while it is available. */}
      {!readOnly && m.assistantAvailable && (
        <MenuGroup label={t('Assistant')}>
          <MenuItem label={t('Rewrite this')} icon="pencil" onSelect={m.rewrite} data-assistant-rewrite />
          {!done && <MenuItem label={t('Find a slot')} icon="calendar-clock" onSelect={m.findSlot} data-assistant-find-slot />}
          <MenuItem label={t('Break this down')} icon="list" onSelect={m.breakDown} />
        </MenuGroup>
      )}
      {/* A task with subtasks as a project of its own (#1499): they become its tasks, the task goes to the Trash; Undo puts it back. */}
      {!readOnly && !!m.memberships && canTurnIntoProject(task, m.children, m.memberships) && <MenuItem label={t('Turn into a project')} icon="folder" description={t('Its subtasks become the project’s tasks')}
        onSelect={() => void taskToProjectWithUndo(task.id)} data-task-to-project />}
      {/* The task's note as a standalone note (notes-overview D6); its batch and Undo load on first use. */}
      {!readOnly && !task.deleted_at && !!task.description?.trim() && <MenuItem label={t('Move note to a new note')} icon="notebook-pen"
        description={t('The note leaves the task; Undo puts it back')} onSelect={() => void import('../notes/noteActions').then((a) => a.moveNoteOut(task.id))} data-move-note-out />}
      {!readOnly && <MenuSeparator />}
      {/* Won't do (wont-do D3): closed without counting as done; the bulk path gives its toast and Undo. */}
      {!readOnly && !done && !task.deleted_at && <MenuItem label={t("Won't do")} icon="minus" description={t('Close it without counting it as done')} shortcut={keysOf('list.wont-do')}
        onSelect={() => void import('../bulk/BulkActions').then((b) => b.runBulk([task.id], { kind: 'wont-do' }))} data-wont-do />}
      {!readOnly && <MenuItem label={t('Delete')} icon="trash-2" danger onSelect={m.remove} />}
    </Menu>
  )
}
