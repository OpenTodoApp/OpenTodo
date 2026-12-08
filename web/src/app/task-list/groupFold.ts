// Whether a list's group is folded, and how it opens or folds (native-lists-android D3): the
// rules the web list's headings follow, in one place, so a native list folding a group stores
// the fold exactly where the web list does. A project's or the Inbox's section is the account's
// (`setSectionCollapsed`, an op); a group with its own open key (Blocked, Done today, a section's
// Later) is the list's; Today's Earlier and a summarised Upcoming day have their device rules;
// any other headed group folds on this device.
import { BLOCKED_OPEN_KEY, earlierCollapsed, type ListGroup } from '../../lib/listGroups'
import { groupKey, setGroupCollapsed } from '../collapsedGroups'

/** The key a summarised later day of Upcoming opens under (sidebar-brand-and-row-grid D8). */
export const summaryOpenKey = (key: string): string => `${key}:open`

export interface FoldContext {
  view: string
  /** The device's folds (useCollapsedGroups). */
  collapsedGroups: ReadonlySet<string>
  /** Upcoming's later days drawn as closed bars (useCalmUpcoming). */
  summarised?: ReadonlySet<string>
  /** A project's or the Inbox's sections: folded as the board's columns are (useBoardMoves). */
  sectioned: boolean
  onToggleSection: (key: string) => void
  /** The list's own open keys (useListModel's toggleCollapsed). */
  toggleCollapsed: (key: string) => void
}

export interface GroupFold {
  /** The group can be folded: it has a heading, or is a section. */
  foldable: boolean
  collapsed: boolean
  /** Opens (true) or folds (false) the group; nothing when it already is. */
  setOpen: (open: boolean) => void
}

const NONE: GroupFold = { foldable: false, collapsed: false, setOpen: () => {} }

export function groupFold(g: ListGroup, c: FoldContext): GroupFold {
  if (g.section !== undefined && c.sectioned) {
    const collapsed = !!g.sectionCollapsed
    return { foldable: true, collapsed, setOpen: (open) => { if (open === collapsed) c.onToggleSection(g.section?.id ?? '') } }
  }
  if (g.folded !== undefined) {
    const collapsed = g.folded
    return { foldable: true, collapsed, setOpen: (open) => { if (open === collapsed) c.toggleCollapsed(g.openKey ?? BLOCKED_OPEN_KEY) } }
  }
  if (!g.heading) return NONE
  // Today's Earlier group (page-rhythm D5): folded above five tasks until this device chooses;
  // Upcoming's Start with Today shares the choice (upcoming-start-with-today D2).
  if ((c.view === 'today' || c.view === 'upcoming') && g.key === 'earlier') {
    const collapsed = earlierCollapsed(c.collapsedGroups, g.rows.length)
    return {
      foldable: true, collapsed,
      setOpen: (open) => {
        if (open !== collapsed) return
        setGroupCollapsed('today', 'earlier', !open)
        setGroupCollapsed('today', 'earlier:open', open)
      },
    }
  }
  // A summarised later day is closed until this device opens it.
  if (c.summarised?.has(g.key)) {
    const collapsed = !c.collapsedGroups.has(groupKey(c.view, summaryOpenKey(g.key)))
    return { foldable: true, collapsed, setOpen: (open) => { if (open === collapsed) setGroupCollapsed(c.view, summaryOpenKey(g.key), open) } }
  }
  const collapsed = c.collapsedGroups.has(groupKey(c.view, g.key))
  return { foldable: true, collapsed, setOpen: (open) => { if (open === collapsed) setGroupCollapsed(c.view, g.key, !open) } }
}
