// Display options of a project's list, a label's page and the built-in Today, Upcoming,
// Inbox, Anytime, Someday and Assigned to me (OpenSpec changes list-display-options,
// builtin-view-options, nest-subtasks-more-views): the header's
// display button (D2) and the switch back to manual order a drag or keyboard move makes
// while another order is shown (D4), the `r` sequences that change the same options
// from the keyboard (display-keys), and the built-in views' Reset (builtin-view-options D7).
// A project's board offers Order by, its direction (board-order-by D1) and Completed tasks.
// `people`: how many others share a project with you; Today offers Group by Assignee with one or more.
// `todayChanged`: Today keeps a day order, which Reset clears.
import { useCallback, type ReactNode } from 'react'
import { DISPLAY_KINDS, isBuiltinScope, isDefaultDisplay, listSortOptions, offeredGroups, resetListDisplay, setListDisplay, useTodayTiles, type DisplayScope, type ListDisplay } from '../../lib/listDisplay'
import type { RowLayout } from '../../lib/rowLayout'
import type { FieldDef } from '../../lib/types'
import { act } from '../actionError'
import { DisplayPanel, DisplayPopover } from '../views/DisplayPanel'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from '../../ui'
import { useDisplayKeys } from '../views/useDisplayKeys'
import { useStartHoldOption, useTodayViewOption } from './useTodayView'

export function useListDisplay(display: ListDisplay | undefined, scope: DisplayScope | null, shown: boolean, sortFields: readonly FieldDef[], account: RowLayout, todayChanged = false, people = 0, board = false): { control: ReactNode; panel: (lead: ReactNode, trigger?: ReactNode) => ReactNode; onReorder: () => void; tilesShown: boolean } {
  // Today's tiles (phone-today-tiles-option D1): shown unless this device hides them; Cards is offered on a phone's Today only.
  const tiles = useTodayTiles(!useMediaQuery(DESKTOP_HEADER_QUERY) && scope?.kind === 'today')
  // Today's Also show (today-also-shows): a saved view Today lists too.
  const alsoShow = useTodayViewOption(scope?.kind === 'today')
  const startHold = useStartHoldOption(scope?.kind === 'today')
  const kind = scope ? DISPLAY_KINDS[scope.kind] : null
  const sorts = scope && display ? listSortOptions(scope.kind) : []
  const otherOrder = !!display && sorts.includes('position') && !(display.sortBy === 'position' && display.sortDir === 'asc')
  const onReorder = useCallback(() => {
    if (otherOrder && scope) act(setListDisplay(scope, { sortBy: 'position', sortDir: 'asc' }))
  }, [otherOrder, scope])
  const on = display && scope && kind && (shown || board)
  // Group by Assignee only when you share a project with someone, or while it is chosen (group-by-assignee).
  // Group by Project on a project's List while it includes its sub-projects, or while it is chosen (GitHub issue #4064).
  const offered = scope && display ? offeredGroups(scope.kind, display) : kind?.groups ?? []
  const groups = board ? [] : kind && display && !people && display.groupBy !== 'assignee' ? offered.filter((g) => g !== 'assignee') : offered
  // The board's columns are its grouping: the panel shows its order and Completed tasks. A view with a
  // fixed grouping and order (Anytime, Someday, Assigned to me, a place) shows Completed tasks and Nest subtasks.
  const value = board && display ? { groupBy: display.groupBy, sortBy: display.sortBy, sortDir: display.sortDir, showCompleted: display.showCompleted } as ListDisplay
    : kind?.fixed && display ? { subtasks: display.subtasks, showCompleted: display.showCompleted } as ListDisplay : display
  const fields = kind?.fields ? sortFields : []
  const keyed = on && (groups.length > 0 || sorts.length > 0)
  useDisplayKeys(keyed ? { value: display!, groupOptions: groups, sortOptions: sorts, sortFields: fields, set: (patch) => setListDisplay(scope, patch) } : null)
  // A project's layout (and the timeline's scale, the columns) opens the panel: every layout has the button (header-diet).
  const panel = (lead?: ReactNode, trigger?: ReactNode) => on ? (
    <DisplayPanel<ListDisplay> lead={lead} trigger={trigger} value={value!} onChange={(patch) => act(setListDisplay(scope, patch))}
      groupOptions={groups} sortOptions={sorts} sortFields={fields} tiles={tiles.option} alsoShow={alsoShow} startHold={startHold}
      onReset={isBuiltinScope(scope) && (todayChanged || !isDefaultDisplay(scope.kind, display, account)) ? () => act(resetListDisplay(scope)) : undefined} />
  ) : lead ? <DisplayPopover lead={lead} trigger={trigger} /> : null
  const control = panel()
  return { control, panel, onReorder, tilesShown: tiles.shown }
}
