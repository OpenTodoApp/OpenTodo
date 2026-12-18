// The Inbox as list | detail (OpenSpec change inbox-split, design D1 to D3). From
// 1024 px the Inbox keeps a permanent detail pane in the shell's panel slot: the
// task under the cursor shows there (j and k, a click), "No task selected" stands
// in while there is none, and Enter opens the task as its page. Narrower screens
// keep the plain list, and a task opens as its page as everywhere else. With the side
// panel preference the Inbox keeps the side panel instead (task-side-panel D7): `on` is
// then false and only the header's meta and the count come from here.
import { useEffect, useMemo, useRef } from 'react'
import { t } from '../../lib/i18n'
import type { ListRow } from '../../lib/listGroups'
import { InboxEmptyPane } from '../InboxEmptyPane'
import { panelTaskId, setPanelTaskId, setTaskSplit, taskSplitDocks, watchPanelTaskId } from '../panel'
import { useSidePanel, useSidePanelChosen } from '../sidePanel'
import { useInboxCount } from '../tabCounts'

export function useInboxSplit({ inbox, on, rows, selectedId, setSelectedId, ticking, dockId = selectedId }: {
  /** The page is the Inbox. */
  inbox: boolean
  /** The Inbox keeps its own split (the page preference). */
  on: boolean
  /** The Inbox's own rows. */
  rows: readonly ListRow[]
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  /** Rows are ticked: a bulk selection opens nothing (bulk-edit), so the pane stays empty meanwhile. */
  ticking: boolean
  /** The task the pane follows: the cursor's, or the one an edit kept there (row-edit-action D3). */
  dockId?: string | null
}): { meta: string | undefined; count: number } {
  // The Inbox's one number, counted as the sidebar and the tab bar count it (state-fixes).
  const count = useInboxCount(inbox)
  // With nothing to sort the list's own empty state says so, and the slot stays closed.
  useEffect(() => {
    if (!on) return
    return setTaskSplit(true, count > 0 ? () => <InboxEmptyPane count={count} /> : undefined)
  }, [on, count])

  // The detail follows the cursor (D1): a new cursor row docks its task, no cursor empties the
  // pane. While rows are ticked it stays empty, and the cursor's task comes back once they clear,
  // unless a bulk action took its row out of the list (issue 841).
  // `listed` is a dependency, not read from a ref: the cursor is often set before the rows
  // load, and the task must dock once its row arrives (not on every later change of the rows,
  // so a pane closed by hand stays closed).
  const lastSelected = useRef<string | null>(null)
  const listed = !!dockId && rows.some((r) => r.task.id === dockId)
  useEffect(() => {
    const was = lastSelected.current
    lastSelected.current = dockId
    if (!on || !taskSplitDocks()) return
    if (ticking) { if (panelTaskId()) setPanelTaskId(null); return }
    if (dockId && dockId !== panelTaskId()) { if (listed) setPanelTaskId(dockId) }
    else if (!dockId && was && panelTaskId() === was) setPanelTaskId(null)
  }, [on, dockId, ticking, listed])

  // Closing the docked task (its Close, Esc inside it) clears the cursor too, so the pane and the list agree;
  // that includes a task kept there while another row was edited (row-edit-action D3).
  // Watched, not subscribed, so the list does not draw again for the pane following the cursor (row-click-modes D4).
  const live = useRef({ selectedId, dockId, setSelectedId, ticking })
  live.current = { selectedId, dockId, setSelectedId, ticking }
  useEffect(() => {
    if (!on) return
    return watchPanelTaskId((id, was) => {
      const l = live.current
      if (!l.ticking && was && !id && taskSplitDocks() && (l.selectedId === was || l.dockId === was)) l.setSelectedId(null)
    })
  }, [on])

  // The header says how much is left to sort (D3).
  return { meta: inbox && count > 0 ? t('{n} to sort', { n: count }) : undefined, count }
}

/**
 * A task list's split (task-side-panel D2, D7): with the side panel preference every list,
 * the Inbox included, keeps the side panel; otherwise the Inbox keeps its own split.
 */
export function useListSplit({ on = true, inbox, rows, ownRows, selectedId, setSelectedId, ticking, dockId = selectedId }: {
  /** False where the page shows something other than the list: a project's Calendar layout keeps the calendar's own (calendar-side-panel D2). */
  on?: boolean
  inbox: boolean
  rows: readonly ListRow[]
  ownRows: readonly ListRow[]
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  ticking: boolean
  /** The task beside the list follows this: the cursor's, or the one an edit kept there (row-edit-action D3). */
  dockId?: string | null
}): { meta: string | undefined } {
  const side = useSidePanelChosen()
  const split = useInboxSplit({ inbox, on: inbox && !side, rows: ownRows, selectedId, setSelectedId, ticking, dockId })
  // The panel follows the cursor only while its row is in the list: a bulk action that took
  // every ticked row out leaves the cursor on a task no longer listed, which must not open (issue 841).
  const listed = useMemo(() => (dockId && rows.some((r) => r.task.id === dockId) ? dockId : null), [rows, dockId])
  useSidePanel({ on, selectedTaskId: listed, ticking, hasRows: rows.length > 0, inboxCount: inbox ? split.count : undefined })
  return { meta: split.meta }
}
