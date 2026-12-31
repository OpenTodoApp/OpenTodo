// The views All workspaces shows (OpenSpec change all-workspaces, design D2, D7):
// what it combines, what belongs to no workspace, and what leaves it.
import type { Route } from './router'

/** The places common to the sidebar, phone and tablet, before ordering and feature switches. */
export const COMBINED_PLACES = ['today', 'upcoming', 'calendar'] as const

/** The Calendar is one destination across its modes and dates. */
export const CALENDAR_VIEWS: ReadonlySet<Route['view']> = new Set(['day', 'week', 'month', 'quarter', 'plan'])

/** The views All workspaces combines (all-workspaces D2): Today, Upcoming and the Calendar pages. */
export const COMBINED_VIEWS: ReadonlySet<Route['view']> = new Set(['today', 'upcoming', ...CALENDAR_VIEWS])

/**
 * Views that belong to no workspace (Settings, Help, sign-in and invitation pages):
 * opening one keeps All workspaces. Every other view leaves it (D7).
 */
const ACCOUNT_VIEWS: ReadonlySet<Route['view']> = new Set(['settings', 'theme-editor', 'import', 'invite', 'project-invite', 'workspace-invite', 'reset', 'confirm-email', 'forgot', 'verify', 'public', 'share', 'help', 'display', 'ask'])

/** Whether opening `route` in All workspaces switches to a workspace. */
export function leavesAll(route: Route): boolean {
  return !COMBINED_VIEWS.has(route.view) && !ACCOUNT_VIEWS.has(route.view)
}
