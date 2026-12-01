// The sidebar footer (quiet-sidebar D5, app-shell "Compact sidebar on a desktop"): one
// row. The account control (avatar and name) opens the account menu with Settings,
// Help, Keyboard shortcuts and Sign out; then the assistant launcher, notifications
// and, from 1024 px, the collapse control. The icon rail stacks them.
// While an entry runs, its pill takes the name's place in the same row (sidebar-v2 D6),
// and so does a Focus break's (focus-break-visible D2).
// Under the row, the brand line: the app's mark, name and version (sidebar-brand-and-row-grid D1).
// While sync needs attention, its status takes the brand line's place (sync-indicator-attention D2).
import { useState } from 'react'
import { PersonAvatar } from './PersonAvatar'
import { IconButton, Menu, MenuItem, MenuSeparator, SidebarItem } from '../ui'
import { keysOf } from '../lib/shortcuts'
import type { User } from '../lib/types'
import { t } from '../lib/i18n'
import { SignOutDialog } from './SignOutDialog'
import { openFeedback } from '../lib/feedbackRequest'
import { NotificationBell } from './NotificationBell'
import { navigate, type Route } from './router'
import { SyncStatus } from './SyncStatus'
import { RelayIndicator } from './RelayIndicator'
import { BreakPill, RunningPill, TrackingAnnouncer, useBreakShown, useRunning } from './TrackingIndicator'
import { SidebarBrandLine } from './SidebarBrandLine'

const ACTIVE = 'bg-selected font-medium text-strong'
const IDLE = 'text-faint hover:bg-sunken hover:text-default dark:hover:bg-raised'
/** Below 768 px every control of the row keeps a touch-height target. */
const TOUCH = 'max-md:min-h-11 max-md:min-w-11 touch-target'

export function SidebarFooter({ route, user, collapsed, onSearch, onShortcuts, onFeedback = openFeedback, onAssistant, onToggleCollapse, onSignOut }: {
  route: Route
  user: User
  /** The icon rail. */
  collapsed: boolean
  onSearch?: () => void
  onShortcuts?: () => void
  /** Opens "Something isn't working" (feedback-door); the shell closes the drawer first. */
  onFeedback?: () => void
  onAssistant?: () => void
  onToggleCollapse?: () => void
  /** Signs out of this device, after the same confirmation as Settings → Account. */
  onSignOut?: () => void
}) {
  const [signingOut, setSigningOut] = useState(false)
  const name = user.name || user.email
  // The account control is the current place while Settings, Import or Help is open.
  const current = route.view === 'settings' || route.view === 'import' || route.view === 'help'
  const running = useRunning()
  // A Focus break takes the same place while no entry runs (focus-break-visible D2).
  const resting = useBreakShown(running, route)
  // The name shows unless the pill has its place; the menu stays named by the person.
  const named = !collapsed && !running && !resting
  return (
    <div className={`shrink-0 pb-[max(0.75rem,var(--safe-bottom))] pt-2 ${collapsed ? 'px-1.5' : 'px-3'}`} data-sidebar-footer data-footer-row={!collapsed || undefined}>
      <TrackingAnnouncer running={running} />
      <div className={`flex items-center gap-0.5 ${collapsed ? 'flex-col' : 'min-w-0'}`} data-footer-icons>
        <Menu kind="menu" label={collapsed ? t('Account menu for {name}', { name }) : name} namedByContent={named} title={name}
          align="start" width="sm:w-64" tip={name} tipSide={collapsed ? 'right' : 'top'}
          triggerProps={{ 'aria-current': current ? 'page' : undefined, 'data-account-menu': true }}
          triggerClassName={`flex min-h-9 items-center gap-2 rounded-control py-1 text-start text-body pointer-fine:min-h-8 ${TOUCH} ${collapsed ? 'w-full justify-center px-0' : named ? 'min-w-10 flex-1 px-1.5' : 'shrink-0 px-1.5'} ${current ? ACTIVE : IDLE}`}
          trigger={<>
            <PersonAvatar id={user.id} name={name} />
            {/* On touch the name shows whole or not at all (touch-sidebar-names): the avatar alone names the control then. */}
            {named && <span className="ui-whole min-w-0 flex-1 truncate"><span>{name}</span></span>}
          </>}>
          <MenuItem label={t('Settings')} icon="settings" shortcut={keysOf('go.settings')} onSelect={() => navigate({ view: 'settings' })} data-settings-button />
          <MenuItem label={t('Help')} icon="circle-help" shortcut={keysOf('go.help')} onSelect={() => navigate({ view: 'help' })} data-help-button />
          <MenuItem label={t("Something isn't working")} icon="messages-square" onSelect={onFeedback} data-feedback-button />
          {onShortcuts && <MenuItem label={t('Keyboard shortcuts')} icon="keyboard" shortcut={keysOf('global.help')} onSelect={onShortcuts} data-shortcuts-button />}
          {onSignOut && <>
            <MenuSeparator />
            {/* After the menu closed and gave focus back to the account control, so Escape returns there. */}
            <MenuItem label={t('Sign out')} icon="log-out" danger onSelect={() => setTimeout(() => setSigningOut(true), 0)} data-sign-out-button />
          </>}
        </Menu>
        {/* The running time entry (time-tracking D6): in the row, never a line of its own. */}
        {running && <RunningPill running={running} collapsed={collapsed} />}
        {resting && <BreakPill session={resting} collapsed={collapsed} />}
        {onAssistant && <IconButton icon="message-circle" label={t('Assistant')} shortcut={keysOf('global.assistant')} size="sm" className={`shrink-0 ${TOUCH}`} onClick={onAssistant} aria-haspopup="dialog" data-assistant-launcher />}
        <NotificationBell compact={collapsed} />
        <RelayIndicator />
        {collapsed && onSearch && <SidebarItem icon="search" label={t('Search and commands')} collapsed onClick={onSearch} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" data-palette-button />}
        {/* The header carries the toggle (precision-shell D2); the collapsed rail keeps an Expand button here. */}
        {onToggleCollapse && collapsed && (
          <IconButton icon={collapsed ? 'panel-left-open' : 'panel-left-close'} label={collapsed ? t('Expand sidebar') : t('Collapse sidebar')} shortcut={keysOf('global.sidebar')} size="sm"
            className="hidden lg:inline-flex" onClick={onToggleCollapse} data-sidebar-collapse aria-expanded={false} />
        )}
      </div>
      {/* The brand line ends the sidebar (sidebar-brand-and-row-grid D1): quiet, it opens About. A sync
          that needs attention takes its slot, the same height, so nothing moves (sync-indicator-attention D2). */}
      <SyncStatus compact={collapsed} fallback={<SidebarBrandLine collapsed={collapsed} />} />
      {signingOut && onSignOut && <SignOutDialog onConfirm={onSignOut} onCancel={() => setSigningOut(false)} />}
    </div>
  )
}
