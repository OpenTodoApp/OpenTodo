// The display panel of a view (OpenSpec change views-and-display, design D2): how the
// results are shown, never which tasks match. Layout, grouping, order, completed tasks
// and the properties a row shows; the sort direction is folded under "More options".
// Opened from the toolbar's display button; every change applies at once. Project and
// label pages show the same panel with the parts they have (list-display-options D2):
// a part whose value is absent is left out. The panel's content (DisplayOptionsBody)
// loads with the first list that shows the button, after the first screen
// (builtin-view-options: bundle budget).
import { createContext, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { lazy } from '../../lib/lazy'
import { Button, IconButton, Popover } from '../../ui'
import type { FieldDef, GroupBy, RowProperty, SortBy, SortDir, ViewLayout } from '../../lib/types'
import { msg, t, translatedMap } from '../../lib/i18n'
import type { ListGroupBy } from '../../lib/listDisplay'
import type { RowLayout } from '../../lib/rowLayout'
import type { ColorByMode } from '../../lib/colorBy'

const loadBody = () => import('./DisplayOptionsBody').then((m) => ({ default: m.DisplayOptionsBody }))
/** Generic like the component it loads (lazy() drops the type parameter). */
const DisplayOptionsBody = lazy(loadBody) as unknown as <V extends PanelValue>(props: DisplayPanelProps<V>) => ReactNode

export interface ViewDisplay {
  layout: ViewLayout
  groupBy: GroupBy
  sortBy: SortBy
  sortDir: SortDir
  showCompleted: boolean
  hidden: readonly RowProperty[]
  /** The view's own row layout (row-layouts); absent follows the account's. */
  rowLayout?: RowLayout
  /** The Board layout's notes preview (board-polish D4); off by default. */
  cardNotes?: boolean
  /** Nest subtasks, offered only while the layout is List (GitHub issue 1108). */
  subtasks?: boolean
  /** Tasks without a date first under a date order or grouping (GitHub issue #3264). */
  undatedFirst?: boolean
}

/** What the panel shows: a part without a value (layout, completed tasks, row properties) is left out. */
export interface PanelValue {
  groupBy: ListGroupBy
  sortBy: SortBy
  sortDir: SortDir
  layout?: ViewLayout
  showCompleted?: boolean
  /** Keep completed tasks in place, offered on a project's List while they are shown (completed-everywhere D3). */
  completedInPlace?: boolean
  hidden?: readonly RowProperty[]
  /** One line or detailed rows (row-layouts). */
  rowLayout?: RowLayout
  /** Notes on cards, offered only while the layout is Board (board-polish D4). */
  cardNotes?: boolean
  /** Nest subtasks on Today, Upcoming and a saved view's List layout (builtin-view-options D5). */
  subtasks?: boolean
  /** Upcoming's Later days: In full, else Summarised (sidebar-brand-and-row-grid D8). */
  laterInFull?: boolean
  /** Include sub-projects, offered on the List of a project with sub-projects (project-include-subprojects D1). */
  subProjects?: boolean
  /** Tasks without a date first (GitHub issue #3264), under More options; absent where not offered. */
  undatedFirst?: boolean
  /** Empty sections: Hide (true) or Show, a project's List grouped by section (hide-empty-sections); absent where not offered. */
  hideEmptySections?: boolean
}

export const GROUP_LABEL = translatedMap<ListGroupBy>({ project: msg('Project'), due: msg('Due date'), deadline: msg('Deadline'), priority: msg('Priority'), label: msg('Label'), assignee: msg('Assignee'), workspace: msg('Workspace'), none: msg('None'), section: () => t('Section', { context: 'group' }), day: msg('Time of day') })
export const SORT_LABEL = translatedMap<SortBy>({ due: msg('Due date'), priority: msg('Priority'), position: msg('Manual order'), created: msg('Created'), deadline: msg('Deadline'), title: msg('Title'), urgency: msg('Urgency') })

/**
 * The write of choosing an order: Urgency starts most urgent first and Priority starts with
 * priority 1 first (list-display-options "Priority order starts with priority 1"); any other
 * order keeps the direction. The person may reverse it afterwards, and that direction stays.
 */
export const orderPatch = (sortBy: SortBy): { sortBy: SortBy; sortDir?: SortDir } =>
  sortBy === 'urgency' ? { sortBy, sortDir: 'asc' } : sortBy === 'priority' ? { sortBy, sortDir: 'desc' } : { sortBy }
export const LAYOUT_LABEL = translatedMap<ViewLayout>({ list: msg('List'), board: msg('Board') })
export const ROW_LAYOUT_LABEL = translatedMap<RowLayout>({ line: msg('One line'), detailed: msg('Detailed') })
export interface DisplayPanelProps<V extends PanelValue = ViewDisplay> {
  value: V
  onChange: (patch: Partial<V>) => void
  /** Group by choices, in order; a view's by default. */
  groupOptions?: readonly V['groupBy'][]
  /** Order by choices, in order; a view's by default. */
  sortOptions?: readonly SortBy[]
  /** Show on rows choices, in order; every page's by default, a view's add Workspace (row-workspace-chip D2). */
  rowProps?: readonly RowProperty[]
  /** Live definitions used to offer local-only custom-field sorts. */
  sortFields?: readonly FieldDef[]
  /** A board's Colour by (calendar-clarity "Colour by on boards"): a device choice for every board, not part of the view. */
  colorBy?: { mode: ColorByMode; onChange: (mode: ColorByMode) => void }
  /** Today's tiles on a phone (phone-today-tiles-option D1): a device choice, not part of the list's options. */
  tiles?: { shown: boolean; onChange: (on: boolean) => void }
  /** Today's Also show (today-also-shows): a saved view whose tasks Today lists too, synced for the account; '' is none. */
  /** Today's Hide until start time (#3195, start-time-due-today): synced for the account, off by default. */
  startHold?: { on: boolean; onChange: (on: boolean) => void }
  alsoShow?: { value: string; views: readonly { id: string; name: string }[]; onChange: (id: string) => void }
  /** Puts every option back (builtin-view-options D7); given only while an option differs from the default. */
  onReset?: () => void
}

const OPEN_EVENT = 'opentodo:display-options'

/** Opens the display options of a panel drawn without its button (`inMenu`): a phone menu's item (phone-calm D3). */
export function requestDisplayOptions(): void {
  // After the menu that asked has closed and given focus back.
  setTimeout(() => window.dispatchEvent(new Event(OPEN_EVENT)), 0)
}

/** Set by a phone bar whose menu holds Display options: the panels inside draw no button (phone-calm D3). */
export const DisplayInMenuContext = createContext(false)

/** The toolbar's display button and its panel; in a menu (`DisplayInMenuContext`), the panel alone, opened by `requestDisplayOptions`. */
export function DisplayPanel<V extends PanelValue = ViewDisplay>({ lead, trigger, ...props }: DisplayPanelProps<V> & { lead?: ReactNode; trigger?: ReactNode }) {
  // Loaded once the button is on screen, so the panel opens at once.
  useEffect(() => { void loadBody() }, [])
  return <DisplayPopover lead={lead} trigger={trigger}><Suspense fallback={null}><DisplayOptionsBody {...(props as DisplayPanelProps<V>)} /></Suspense></DisplayPopover>
}

/**
 * The display button and its popover around any content (header-diet): `lead` opens the
 * panel (a project's layout, the timeline's scale, the columns), then `children`, the list's options when it has them.
 */
export function DisplayPopover({ lead, trigger, children }: {
  lead?: ReactNode
  /** The button's content in place of the sliders icon: a project's layout by name ("Board ▾", header-diet); it must contain "Display options" for a screen reader. */
  trigger?: ReactNode
  children?: ReactNode
}) {
  const inMenu = useContext(DisplayInMenuContext)
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!inMenu) return
    // Anchored to what has focus then, the menu's button the closed menu gave it back to: a wide screen places the panel under it, and focus returns there.
    const show = () => {
      const at = document.activeElement
      if (at instanceof HTMLButtonElement) anchor.current = at
      setOpen(true)
    }
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [inMenu])
  return (
    <>
      {!inMenu && trigger && <Button ref={anchor} variant="ghost" size="sm" aria-haspopup="dialog" aria-expanded={open}
        data-display-trigger className={`touch-target ${open ? 'bg-selected text-default' : ''}`} onClick={() => setOpen(!open)}>{trigger}</Button>}
      {!inMenu && !trigger && <IconButton ref={anchor} icon="sliders-horizontal" size="sm" label={t('Display options')} aria-haspopup="dialog" aria-expanded={open}
        data-display-trigger className={open ? 'bg-selected text-default' : ''} onClick={() => setOpen(!open)} />}
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={t('Display options')} width="sm:w-[22rem]" className="p-0">
        {lead && <div className={`space-y-2 p-3 text-meta ${children ? 'border-b border-soft' : ''}`} data-display-lead>{lead}</div>}
        {children}
      </Popover>
    </>
  )
}

