// Sidebar building blocks (OpenSpec change ux-overhaul, app-shell "Sidebar
// structure", design D2): one item for destinations, projects, labels and
// filters, and one group header. The app's Sidebar composes them; drag, keyboard
// moves and live counts stay in the app.
import { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode, type RefObject, useEffect } from 'react'
import { t } from '../../lib/i18n'
import { IconButton } from '../Button'
import { Icon, type IconName } from '../Icon'
import { Kbd } from '../Kbd'
import { Tooltip } from '../Tooltip'

// The row tones (sidebar-v2 D4, precision-shell D5): quiet at rest, default on hover and
// focus over the hover tint, strong on the neutral selected surface when active. The icon
// follows the text; colour is kept for state, so the active icon is not accent.
const ACTIVE = 'bg-selected font-medium text-strong'
const IDLE = 'text-faint hover:bg-hover hover:text-default focus-visible:text-default'

/** A group heading's type (sidebar-v2 D7): More's menu row uses it too, so the two read as one kind. */
export const SIDEBAR_HEADING = 'text-hint font-semibold uppercase tracking-wide text-faint'

export interface SidebarItemProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: ReactNode
  /** An icon from the set, or `leading` for a colour dot or avatar. */
  icon?: IconName
  leading?: ReactNode
  /** A live count, shown quietly on the right. */
  count?: number
  /**
   * When the count is visible (quiet-sidebar D1): `always`, `hover` (while the row is
   * hovered or focused; it keeps its width, so the row never moves) or `hidden`
   * (for assistive technology only). `data-open-count` carries it in every mode.
   * `swap` (sidebar-polish D2) shows it at rest in a slot as wide as the row's menu
   * button, which takes the slot while the row (`ui-swap-row`) is hovered or focused
   * with a fine pointer; the slot is kept while there is no count.
   */
  countMode?: 'always' | 'hover' | 'hidden' | 'swap'
  /** The count as words ("5 open tasks"), part of the row's accessible name. */
  countLabel?: string
  /** A badge (unread changes) or a small marker (shared), before the count. */
  badge?: ReactNode
  /** Marks shown only with the row's trail (the shared mark), after `badge`. */
  reveal?: ReactNode
  /**
   * Where `reveal` and the count go (sidebar-room D4). `inline` (default): after the name,
   * in the row. `room`: in a trail laid over the end of the name with a fine pointer,
   * shown on hover, focus, an open menu and the current row (`ui-room-trail`, the row
   * `ui-room-row`), so the name has the whole row at rest; inline on touch.
   */
  trail?: 'inline' | 'room'
  active?: boolean
  /** Tree depth; indentation is applied by the row that owns the item, this only keeps the slot. */
  depth?: number
  /** Icon rail (app-shell "Resizable sidebar"): the icon only, the name as a tooltip. */
  collapsed?: boolean
}

/** A destination or an entity in the sidebar: icon or leading, label, badge, count. */
export const SidebarItem = forwardRef<HTMLButtonElement, SidebarItemProps>(function SidebarItem(
  { label, icon, leading, count, countMode = 'always', countLabel, badge, reveal, trail = 'inline', active = false, depth, collapsed = false, className, type = 'button', ...rest },
  ref,
) {
  const room = trail === 'room' && countMode !== 'swap'
  // In the room trail the trail decides when the count shows, so it is not a reveal of its own.
  const quiet = countMode === 'hover' ? (room ? '' : ' ui-reveal') : countMode === 'hidden' ? ' sr-only' : countMode === 'swap' ? ' ui-swap-count' : ''
  const countEl = count ? <span className={`text-meta tabular-nums ${active ? 'text-muted' : 'text-faint'}${quiet}`} data-count data-open-count={count} aria-hidden={countLabel ? true : undefined}>{count}</span> : null
  const button = (
    <button ref={ref} type={type} aria-current={active ? 'page' : undefined} data-sidebar-item data-depth={depth} data-tone={active ? 'active' : 'quiet'}
      className={`flex min-h-9 w-full min-w-0 items-center gap-2 rounded-control py-1.5 text-start text-body transition-[transform,box-shadow] duration-(--duration-emphasis) ease-calm press-selected pointer-fine:min-h-8 pointer-fine:py-1 ${collapsed ? 'justify-center px-0' : 'px-2'} ${active ? ACTIVE : IDLE}${className ? ` ${className}` : ''}`}
      {...rest}>
      {icon ? <span className="flex w-5 shrink-0 justify-center" aria-hidden="true"><Icon name={icon} /></span> : leading ? <span className="flex w-5 shrink-0 items-center justify-center">{leading}</span> : null}
      <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{label}</span>
      {!collapsed && badge}
      {!collapsed && !room && reveal}
      {!collapsed && room ? (
        <span className="ui-room-trail flex shrink-0 items-center gap-2" data-row-trail data-empty={!reveal && !countEl ? '' : undefined}>{reveal}{countEl}</span>
      ) : !collapsed && countEl ? countEl : !collapsed && countMode === 'swap' ? <span className="ui-swap-count" aria-hidden="true" /> : null}
      {count && countLabel ? <span className="sr-only">{`, ${countLabel}`}</span> : null}
    </button>
  )
  return collapsed && typeof label === 'string' ? <Tooltip label={label} side="right">{button}</Tooltip> : button
})

export interface SidebarGroupProps {
  title: string
  /** Collapsible groups show a chevron and hide their children while closed. */
  collapsible?: boolean
  open?: boolean
  onToggle?: () => void
  /** Small actions on the right of the title (All, New). */
  actions?: ReactNode
  /** Accessible name of the group's navigation landmark; defaults to the title. */
  label?: string
  /** A badge on the heading while the group is closed (unread updates in More). */
  badge?: ReactNode
  /** The number of items, shown on the heading while the group is closed (sidebar-groups) and part of its name in every state (sidebar-v2 D5). */
  count?: number
  /** Icon rail: no heading or actions, items only. */
  collapsed?: boolean
  /** Primary-level group (More): no top margin, items in the rail. */
  tight?: boolean
  children: ReactNode
  testId?: string
}

/**
 * A state marker (quiet-sidebar D4, app-shell "Quiet markers in the sidebar"): a small
 * dot in the accent colour, its meaning as hidden text, so the text is part of the
 * name of the row it sits in. Never a filled badge with text.
 */
export function StatusDot({ label, className, ...rest }: { label: string } & HTMLAttributes<HTMLSpanElement> & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <span className={`inline-flex shrink-0 items-center${className ? ` ${className}` : ''}`} {...rest}>
      <span data-dot aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
      <span className="sr-only">{`, ${label}`}</span>
    </span>
  )
}

/** A titled group of items: Filters, Projects, Labels. */
export function SidebarGroup({ title, collapsible = false, open = true, onToggle, actions, label, badge, count, collapsed = false, tight = false, children, testId }: SidebarGroupProps) {
  // "Projects, 12 items" in every state; the visible number only while closed.
  const spoken = count !== undefined ? <span className="sr-only">{`, ${t('{n, plural, one {# item} other {# items}}', { n: count })}`}</span> : null
  const heading = collapsible ? (
    <button type="button" className="flex min-h-6 min-w-0 items-center gap-1 rounded-chip uppercase hover:text-muted focus-visible:text-muted" onClick={onToggle} aria-expanded={open}>
      <Icon name="chevron-right" size="xs" className={`shrink-0 transition-transform duration-(--duration-ui) ${open ? 'rotate-90' : ''}`} /><span className="truncate">{title}</span>
      {!open && count !== undefined && <span data-group-count aria-hidden="true" className="ms-0.5 font-medium normal-case tracking-normal tabular-nums">{count}</span>}
      {spoken}
      {!open && badge}
    </button>
  ) : <span className="flex min-h-6 min-w-0 items-center"><span className="truncate">{title}</span>{spoken}</span>
  return (
    <nav aria-label={label ?? title} data-sidebar-group={title} data-testid={testId}>
      {/* The heading sticks to the top of the sidebar's scroller while its rows scroll (app-shell "Sticky sidebar group headers"); the top padding, not a margin, keeps the column's colour behind it (--sidebar-bg, set by the shell: sidebar-v2 D8). The actions show on hover and focus (D5). */}
      {!collapsed && (
        <div data-sidebar-group-header className={`${tight ? 'pt-2' : 'pt-5 pointer-fine:pt-4'} sticky top-0 z-raised flex items-center justify-between bg-(--sidebar-bg,var(--color-canvas)) px-2 pb-1 ${SIDEBAR_HEADING}`}>
          {heading}
          {/* The title gives way to the actions (it truncates), so at 200% text they never sit on it (accessibility pass). */}
          {actions && <span className="ui-reveal flex shrink-0 items-center gap-1 normal-case" data-group-actions>{actions}</span>}
        </div>
      )}
      {(!collapsible || open || collapsed) && <div className="space-y-0.5">{children}</div>}
    </nav>
  )
}

export interface SidebarHeaderProps {
  /** The left of the row: the mark and the name today, a workspace switcher later (sidebar-v2 D1). */
  left: ReactNode
  /** The icon rail: this alone, named by `railLabel` in a tooltip. */
  rail: ReactNode
  railLabel: string
  collapsed?: boolean
  /**
   * Add task (sidebar-room D1): a plain plus after search, at the row's end; in the rail,
   * under search. Absent where the space offers no Add task.
   */
  onAdd?: () => void
  addLabel?: string
  addShortcut?: string
  /** Keep Add task's place empty where it is absent (the Notes space), so search does not move between spaces. */
  addSlot?: boolean
  /** Opens search and commands: after the left slot, and in the rail under the workspace's picture (sidebar-room D3). */
  onSearch?: () => void
  searchLabel?: string
  searchShortcut?: string
  /** Buttons between the left slot and search, in the expanded row only (the installed app's Back and Forward). */
  nav?: ReactNode
}

/**
 * The sidebar's first row (sidebar-v2 D1, sidebar-room D1, D3): a slot on the left, then
 * search and commands and, at the row's end, Add task; from 768 px with a fine pointer search
 * is a field with its keys under the row instead (calm-precise-desktop D2); in the icon rail the workspace's
 * picture, search and Add task stacked in the same order, so each keeps its place.
 */
export function SidebarHeader({ left, rail, railLabel, collapsed = false, onAdd, addLabel, addShortcut, addSlot = false, onSearch, searchLabel, searchShortcut, nav }: SidebarHeaderProps) {
  const add = onAdd && addLabel ? onAdd : undefined
  const search = onSearch && searchLabel ? onSearch : undefined
  if (collapsed) {
    return (
      <div data-sidebar-header className="mb-2 flex flex-col items-stretch gap-0.5 pointer-fine:mb-1">
        <div className="flex min-h-9 items-center justify-center pointer-fine:min-h-8">
          <Tooltip label={railLabel} side="right"><span role="img" aria-label={railLabel} className="flex">{rail}</span></Tooltip>
        </div>
        {search && <SidebarItem icon="search" label={searchLabel!} collapsed onClick={search} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-palette-button />}
        {add && <SidebarItem icon="plus" label={addLabel!} collapsed onClick={add} aria-keyshortcuts={addShortcut} data-add-task-button />}
      </div>
    )
  }
  return (<>
    <div data-sidebar-header className="mb-2 flex min-h-9 items-center gap-1 px-1 pointer-fine:mb-1 pointer-fine:min-h-8">
      <div className="me-1 flex min-w-0 flex-1 items-center gap-2">{left}</div>
      {nav}
      {/* From 768 px with a fine pointer search is a field under the row (calm-precise-desktop D2); elsewhere a button in it. */}
      {search && (
        <IconButton icon="search" label={searchLabel!} shortcut={searchShortcut} size="sm" onClick={search} className="md:pointer-fine:hidden"
          aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-palette-button />
      )}
      {add && (
        <IconButton icon="plus" label={addLabel!} shortcut={addShortcut} size="sm" onClick={add}
          aria-keyshortcuts={addShortcut} data-add-task-button />
      )}
      {!add && addSlot && <span aria-hidden="true" className="ui-btn ui-btn--icon ui-btn--ghost ui-btn--sm invisible" data-add-slot />}
    </div>
      {search && (
        <button type="button" onClick={search} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-palette-field
          className="mb-2 hidden h-8 w-full items-center gap-2 rounded-control border border-soft bg-surface px-2.5 text-start text-body text-faint hover:border-strong hover:text-muted md:pointer-fine:flex">
          <Icon name="search" size="sm" />
          <span className="min-w-0 flex-1 truncate">{t('Search')}</span>
          {searchShortcut && <Kbd k={ownKeys(searchShortcut)} only />}
        </button>
      )}
  </>)
}

/** One platform's keys of a shortcut listed as "Ctrl+K / ⌘+K": ⌘ on Apple devices, the first elsewhere. */
function ownKeys(keys: string): string {
  const all = keys.split(' / ')
  const apple = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
  return (apple && all.find((k) => k.includes('⌘'))) || all[0]
}

/** A group header's action at rest (All, New, Find, a menu's trigger): 24 px square at least, so a fine pointer meets the target size (ux-fixes-phone). */
export const SIDEBAR_GROUP_ACTION = 'inline-flex min-h-6 min-w-6 items-center justify-center rounded-chip px-1.5 text-hint font-medium normal-case text-faint hover:bg-sunken hover:text-muted dark:hover:bg-raised'

/** A small text action in a group header (All, New, Find). */
export const SidebarGroupAction = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }>(function SidebarGroupAction(
  { children, active = false, className, ...rest },
  ref,
) {
  return (
    <button ref={ref} type="button" className={`inline-flex min-h-6 min-w-6 items-center justify-center rounded-chip px-1.5 text-hint font-medium normal-case hover:bg-sunken dark:hover:bg-raised ${active ? 'text-accent' : 'text-faint hover:text-muted'}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </button>
  )
})

/**
 * Marks a scroller's edges for the fade masks of `.ui-scroller` (sidebar-compact-desktop):
 * `data-fade-top` while content is hidden above, `data-fade-bottom` while some is hidden
 * below, so a list that fits shows no fade at all. Sideways (`axis: 'x'`, a tab row, a
 * chart wider than a phone): `data-fade-left` and `data-fade-right` the same way.
 */
export function useScrollEdges(ref: RefObject<HTMLElement | null>, axis: 'x' | 'y' = 'y'): void {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const update = () => {
      frame = 0
      if (axis === 'x') {
        // A row that starts at its right end (a reversed row, or right to left) counts scrollLeft down from 0.
        const max = el.scrollWidth - el.clientWidth
        const style = getComputedStyle(el)
        const fromRight = (style.flexDirection === 'row-reverse') !== (style.direction === 'rtl')
        const left = fromRight ? max + el.scrollLeft : el.scrollLeft
        el.toggleAttribute('data-fade-left', left > 1)
        el.toggleAttribute('data-fade-right', left < max - 1)
        return
      }
      el.toggleAttribute('data-fade-top', el.scrollTop > 1)
      el.toggleAttribute('data-fade-bottom', el.scrollTop + el.clientHeight < el.scrollHeight - 1)
    }
    const later = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    el.addEventListener('scroll', later, { passive: true })
    // The scroller's own size (a resized window) and its content (a group opened or closed).
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(later) : null
    resize?.observe(el)
    // A tab's own width changes the row's (a web font arriving, a count growing).
    if (axis === 'x') for (const child of el.children) resize?.observe(child)
    const content = typeof MutationObserver === 'function' ? new MutationObserver(later) : null
    content?.observe(el, { childList: true, subtree: true })
    return () => {
      el.removeEventListener('scroll', later)
      resize?.disconnect()
      content?.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref, axis])
}
