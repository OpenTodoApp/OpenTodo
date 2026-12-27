// What calendar-clarity adds to the task list page: Colour by on a project's board
// (the card edge and the project menu's choice) and a project's Calendar layout, loaded
// when first shown. The query filter is the Filter menu's Custom… (quick-filters D1).
import { Suspense } from 'react'
import { lazy } from '../../lib/lazy'
import type { ProjectViewMode } from '../../lib/sections'
import { BOARD_COLOR_BY_KEY } from '../../lib/colorBy'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import type { HueName, ActionGroup, ActionItem } from '../../ui'
import { setBoardColumnsBy, type BoardColumnsBy } from '../../lib/desk'
import { COLOR_BY_LABEL, useColorBy } from '../calendar/colorByControls'
import { useProjectPrefsRow } from '../../lib/liveData'
import { mutate } from '../../lib/ops'
import { act } from '../actionError'

// A project's Calendar layout draws CalendarView: its chunk loads with the layout, not the first screen.
const ProjectCalendar = lazy(() => import('../calendar/ProjectCalendar'))


const COLUMNS_LABEL: Record<BoardColumnsBy, () => string> = { sections: () => t('Sections'), status: () => t('Request status'), assignee: () => t('Assignee') }

export interface ListExtras {
  /** A board card's leading edge, or undefined with Colour by Project. */
  edgeOf?: (task: Task) => HueName
  /** The project menu's Colour by, on a board. */
  boardGroups?: ActionGroup[]
  /** The project board's notes preview is on for this user (board-polish D4). */
  cardNotes: boolean
  /** The project board's picture covers are on for this user (board-covers D1). */
  cardCovers: boolean
}

/**
 * `projectId`: the project whose board offers "Show notes on cards" (board-polish D4), personal and synced.
 */
export function useListExtras(board: boolean, projectId: string | null = null, columns: { choices: readonly BoardColumnsBy[]; by: BoardColumnsBy } = { choices: ['sections'], by: 'sections' }): ListExtras {
  // One device choice for every board; Project leaves cards as they were.
  const color = useColorBy(BOARD_COLOR_BY_KEY)
  // The user's own choice for this project's board, also on a shared project and as a viewer.
  const prefs = useProjectPrefsRow(board ? projectId : null)
  const cardNotes = prefs?.card_notes === true
  const cardCovers = prefs?.card_covers === true
  // Columns by section, by request status on a desk (desk-forms D2) or by assignee on a shared project (board-by-assignee), on this device.
  const columnsItem: ActionItem[] = board && projectId && columns.choices.length > 1 ? [{ kind: 'submenu', id: 'columns-by', label: t('Columns'), icon: 'kanban',
    items: columns.choices.map((by) => ({ kind: 'check' as const, id: `columns-by-${by}`, label: COLUMNS_LABEL[by](), checked: columns.by === by,
      onSelect: () => act(setBoardColumnsBy(projectId, by)) })) }] : []
  const boardGroups: ActionGroup[] | undefined = board ? [{ items: [...columnsItem, { kind: 'submenu', id: 'color-by', label: t('Colour by'), icon: 'palette',
    items: (['project', 'label', 'priority'] as const).map((mode) => ({ kind: 'check' as const, id: `color-by-${mode}`, label: COLOR_BY_LABEL[mode], checked: color.mode === mode, onSelect: () => color.setMode(mode) })) },
  ...(projectId ? [{ kind: 'check' as const, id: 'card-notes', label: t('Show notes on cards'), icon: 'text-quote' as const, checked: cardNotes,
    onSelect: () => act(mutate('project_prefs', projectId, { card_notes: !cardNotes })) },
  { kind: 'check' as const, id: 'card-covers', label: t('Show covers on cards'), icon: 'image' as const, checked: cardCovers,
    onSelect: () => act(mutate('project_prefs', projectId, { card_covers: !cardCovers })) }] : [])] }] : undefined
  return {
    edgeOf: board && color.mode !== 'project' ? color.hueOf : undefined,
    boardGroups,
    cardNotes: board && cardNotes,
    cardCovers: board && cardCovers,
  }
}

/** A project's Calendar layout in place of its list. */
export function ProjectCalendarLayout(props: { project: Project; userId?: string; onCycle: () => void; onChoose: (m: ProjectViewMode) => void }) {
  return <Suspense fallback={null}><ProjectCalendar {...props} /></Suspense>
}
