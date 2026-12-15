import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { SyncStatusView } from './SyncStatus'
import { SidebarBrandLine } from './SidebarBrandLine'

// The sync status at the sidebar's end (OpenSpec change sync-indicator-attention, app-shell
// "Sync status is quiet"): nothing while healthy, so the brand line keeps its place; a warning
// (offline, stale) or an error (signed out, locked, a refused change) takes that one-line slot.
const meta: Meta = { title: 'Screens/Sync status' }
export default meta

const now = 1_760_000_060_000
const base = { pending: 0, lastSyncedAt: now - 60_000 as number | null, error: null as string | null, retrying: false }

/** The sidebar's end on its tinted column, expanded (16 rem) or as the icon rail. */
function End({ children, rail = false }: { children: ReactNode; rail?: boolean }) {
  return <div className={`bg-(--sidebar-bg) [--sidebar-bg:var(--color-sidebar)] ${rail ? 'w-12 px-1.5' : 'w-64 px-3'} py-3`}>{children}</div>
}

const view = (status: Partial<typeof base> & { state: Parameters<typeof SyncStatusView>[0]['status']['state'] }, rail = false): StoryObj => ({
  render: () => <End rail={rail}><SyncStatusView status={{ ...base, ...status }} now={now} compact={rail} fallback={<SidebarBrandLine collapsed={rail} />} /></End>,
})

/** Synced or syncing: the brand line, no indicator. */
export const Healthy = view({ state: 'syncing', pending: 2 })
export const Offline = view({ state: 'offline', pending: 3, lastSyncedAt: now - 3 * 3_600_000 })
export const Stale = view({ state: 'idle', lastSyncedAt: now - 3_600_000 })
export const SignedOut = view({ state: 'unauthenticated' })
export const Locked = view({ state: 'locked' })
export const SyncError = view({ state: 'error', error: 'A change could not be accepted and stays on this device.' })
export const RailWarning = view({ state: 'offline', pending: 3 }, true)
export const RailError = view({ state: 'error', error: 'The server answered 500.' }, true)
