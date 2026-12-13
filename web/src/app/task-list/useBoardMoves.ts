// A project board's column moves and folds (board-view, board-polish), with its
// Completed column (board-completed-column): a move there completes the task as its
// checkbox does, a completed card moved to a section reopens there in one batch.
// A move to another column is one step with Undo (undo-coverage).
import { useCallback, type RefObject } from 'react'
import { COMPLETED_COLUMN, isFieldColumn } from '../../lib/listGroups'
import { dropTasks } from '../taskDrop'
import { effectiveSection, setSectionCollapsed } from '../../lib/sections'
import { reopenInto } from './boardReopen'
import type { Section, Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { act } from '../actionError'
import { sectionMoveWithUndo } from '../undoable'

export function useBoardMoves(projectId: string | null, collapsedSections: readonly string[], sectionMap: Map<string, Section>,
  complete: RefObject<(id: string, completed: boolean) => Promise<void>>) {
  const toggleSection = useCallback((key: string, force?: boolean) => {
    // '' is the Inbox's sections (inbox-sections D2); null a list without sections.
    if (projectId === null) return
    // The Completed column is folded by default: its key in the fold state means unfolded (D2).
    if (key === COMPLETED_COLUMN) act(setSectionCollapsed(projectId, key, !(force ?? collapsedSections.includes(key))))
    else act(setSectionCollapsed(projectId, key, force ?? !collapsedSections.includes(key)))
  }, [projectId, collapsedSections])
  /** Move a top-level task to a section ('' = none); a no-op when it is already there. */
  const moveToSection = useCallback((task: Task, key: string) => {
    // A status or assignee column sets that field as a drop on it does; a completed card stays in Completed (board-by-assignee).
    if (isFieldColumn(key)) {
      if (!task.completed_at) act(dropTasks(key, [task.id]))
      return
    }
    if (key === COMPLETED_COLUMN) {
      if (!task.completed_at) act(complete.current(task.id, true))
      return
    }
    if (task.completed_at) return act(reopenInto(task, key || null))
    if ((effectiveSection(task, sectionMap) ?? '') === key) return
    const name = key ? sectionMap.get(key)?.name || t('Untitled section') : t('No section')
    act(sectionMoveWithUndo(task.id, key || null, name))
  }, [sectionMap, complete])
  return { toggleSection, moveToSection }
}
