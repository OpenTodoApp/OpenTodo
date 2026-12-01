// The sidebar toggle on the sidebar's edge (OpenSpec change sidebar-edge-toggle, D2, D3):
// a small round button centred on the boundary between the sidebar and the page, level
// with the sidebar's header row. With a mouse it shows while the pointer is over the
// sidebar or it has keyboard focus (index.css, `[data-sidebar-edge]`); on touch and while
// the sidebar is the icon rail it always shows. From 1024 px, where the sidebar collapses.
import { Icon, Tooltip } from '../ui'
import { keysOf } from '../lib/shortcuts'
import { t } from '../lib/i18n'

/** Centred on the boundary beside the expanded sidebar; beside the rail 6 px further out, so it keeps 10 px from the workspace picture (D2). */
const COLUMN = '-inset-e-3'
const RAIL = '-inset-e-4.5'
/**
 * On touch (D3): the circle keeps its 24 px (index.css lifts the 44 px minimum every touch
 * button gets), and a 44 px target reaches mostly toward the page (3 px into the sidebar), never over the workspace
 * control or Search inside the sidebar.
 */
const TOUCH = "pointer-coarse:before:absolute pointer-coarse:before:-inset-y-2.75 pointer-coarse:before:-inset-s-1 pointer-coarse:before:-inset-e-4.5 pointer-coarse:before:content-['']"

export function SidebarEdgeToggle({ collapsed, onToggle, controls }: {
  /** The sidebar is the icon rail. */
  collapsed: boolean
  onToggle: () => void
  /** The id of the sidebar it shows and hides. */
  controls: string
}) {
  const label = collapsed ? t('Show sidebar') : t('Hide sidebar')
  return (
    <Tooltip label={label} shortcut={keysOf('global.sidebar')} side="right">
      <button type="button" aria-label={label} aria-expanded={!collapsed} aria-controls={controls} onClick={onToggle} data-sidebar-edge
        className={`absolute top-[calc(max(0.75rem,var(--safe-top))+0.25rem)] hidden size-6 items-center justify-center rounded-full border border-default bg-surface text-muted shadow-1 outline-none hover:text-strong focus-visible:ring-2 focus-visible:ring-focus lg:flex ${collapsed ? RAIL : COLUMN} ${TOUCH}`}>
        <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} size="xs" />
      </button>
    </Tooltip>
  )
}
