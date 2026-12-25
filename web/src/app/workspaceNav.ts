// Moving between workspaces (OpenSpec change workspaces, design D5): the
// current workspace is device state; switching keeps the view when it exists
// in the target workspace (the Inbox stays the Inbox) and opens the Inbox
// otherwise; opening an entity of another workspace switches first and says so.
import { useEffect, useRef } from 'react'
import { t } from '../lib/i18n'
import { ALL_WORKSPACES, onCurrentWorkspaceGone, readWorkspaceState, switchTo, workspaceLabel, workspaceOfEntity, type PartitionedKind, type WorkspaceState } from '../lib/workspaces'
import { getTask, useWorkspaceState } from '../lib/localData'
import type { Task } from '../lib/types'
import { showBulkToast } from './bulk/toastStore'
import { moveWithUndo } from './undoable'
import { focusHeading, pageHeading } from './pageFocus'
import { navigate, type Route } from './router'
import { leavesAll } from './combinedViews'

/** Views whose content belongs to one workspace's entities: switching leaves them for the Inbox. */
const ENTITY_VIEWS: ReadonlySet<Route['view']> = new Set(['project', 'label', 'view', 'place', 'task'])

/** The route to show after switching from `route` (to `target`, ALL_WORKSPACES for All workspaces). */
export function routeAfterSwitch(route: Route, target = ''): Route {
  if (target === ALL_WORKSPACES) return leavesAll(route) ? { view: 'today' } : route
  return ENTITY_VIEWS.has(route.view) ? { view: 'inbox' } : route
}

/** Switches the device to `id` (or ALL_WORKSPACES) from `route`; focus lands on the page heading. */
export async function switchWorkspace(id: string, route: Route, focus = false): Promise<void> {
  await switchTo(id)
  const next = routeAfterSwitch(route, id)
  if (next !== route) navigate(next)
  if (focus) {
    // After the views re-render on the new workspace's data; nothing to focus once the
    // document is gone (a page unloading, or a test environment torn down before the tick).
    setTimeout(() => {
      if (typeof document === 'undefined') return
      const h = pageHeading(document.querySelector('main'))
      if (h) focusHeading(h)
    }, 50)
  }
}

/**
 * Before opening an entity: when it belongs to another workspace, switch the
 * device there and show "Switched to <name>". Resolves once switched.
 */
export async function followEntity(kind: PartitionedKind, id: string, opts: { panel?: boolean } = {}): Promise<boolean> {
  const ws = await workspaceOfEntity(kind, id)
  if (!ws) return false
  const state = await readWorkspaceState()
  // The task panel opens over All workspaces without switching (all-workspaces D7).
  if (opts.panel && state.all) return false
  // In All workspaces every entity's own workspace is a switch, the default one's too (all-workspaces D7).
  if (ws === state.current && !state.all) return false
  await switchWithToast(ws, state)
  return true
}

async function switchWithToast(ws: string, state: WorkspaceState): Promise<void> {
  await switchTo(ws)
  const w = state.list.find((x) => x.id === ws)
  showBulkToast(t('Switched to {name}', { name: workspaceLabel(w?.name ?? '', w?.default ?? false) }), null, { ttl: 4000 })
}

/**
 * In All workspaces, opening a view it doesn't combine switches to a workspace (D7):
 * the entity's own (followEntity), the Activity page's, else the default workspace,
 * where quick add files.
 */
async function leaveAll(route: Route): Promise<void> {
  if (!leavesAll(route) || ENTITY_VIEWS.has(route.view)) return
  const state = await readWorkspaceState()
  if (!state.all) return
  await switchWithToast(route.view === 'workspace-activity' && state.list.some((w) => w.id === route.id) ? route.id : state.defaultId, state)
}

export { workspaceLabel }

/** The route an entry of the workspaces group opens: the native frame sends it back, and the web app switches there. */
export const workspaceSwitchPath = (id: string): string => `/workspaces/${encodeURIComponent(id)}`

/** The workspace a `workspaceSwitchPath` names, or null for any other route. */
export function workspaceOfSwitchPath(path: string): string | null {
  const m = /^\/workspaces\/([^/?#]+)$/.exec(path)
  if (!m) return null
  try { return decodeURIComponent(m[1]!) } catch { return null }
}

/**
 * The shell's part: an address, a notification or a palette result naming an
 * entity of another workspace switches the device there first (workspaces
 * "Links and notifications across workspaces"; the address format does not
 * change), and when the current workspace is gone the device is back in the
 * default one with a toast.
 */
export function useWorkspaceFollow(route: Route, panelTask: string | null): void {
  const key = route.view === 'project' || route.view === 'task' || route.view === 'label' || route.view === 'view' ? `${route.view}:${route.id}` : ''
  useEffect(() => {
    if (!key) return
    const [kind, id] = key.split(':') as [PartitionedKind, string]
    void followEntity(kind, id)
  }, [key])
  useEffect(() => { if (panelTask) void followEntity('task', panelTask, { panel: true }) }, [panelTask])
  // When the address changes, not on the first one: the launch's start view decides that (startView).
  // leaveAll reads the stored choice, so an address opened before the state is loaded is still followed.
  const view = route.view === 'workspace-activity' ? `${route.view}:${route.id}` : route.view
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return
    shown.current = view
    void leaveAll(route)
    // Only the address matters; the route object changes identity with every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])
  useEffect(() => onCurrentWorkspaceGone((names) => {
    navigate({ view: 'inbox' })
    showBulkToast(names[0] ? t('{name} is no longer available', { name: names[0] }) : t('That workspace is no longer available'), null, { ttl: 5000 })
  }), [])
}

/** The current workspace's name while the account has more than one, else undefined (quick add's placeholder; in All workspaces, the default workspace's, where it files). */
export function useWorkspaceName(): string | undefined {
  const state = useWorkspaceState()
  if (state.list.length <= 1) return undefined
  const w = state.list.find((x) => x.id === state.current)
  return w ? workspaceLabel(w.name, w.default) : undefined
}

/**
 * After quick add put a task in the Inbox: with more than one workspace the
 * toast offers "Move to <other workspace>" (the default workspace, or the first
 * other one from it).
 */
export async function offerMoveToWorkspace(taskId: string): Promise<void> {
  const state = await readWorkspaceState()
  if (state.list.length <= 1) return
  if (!isInboxTask(await getTask(taskId))) return
  const other = state.list.find((w) => w.id !== state.current && w.default) ?? state.list.find((w) => w.id !== state.current)
  if (!other) return
  const here = state.list.find((w) => w.id === state.current)
  showBulkToast(t('Added to {name}', { name: here ? workspaceLabel(here.name, here.default) : '' }), null, {
    ttl: 5000,
    // Only an Inbox task moves to another workspace's Inbox (workspaces "Move an Inbox task"); one given a project or a parent since stays.
    action: { label: t('Move to {name}', { name: workspaceLabel(other.name, other.default) }), run: () => { void moveInboxTask(taskId, workspaceLabel(other.name, other.default), other.id) } },
  })
}

const isInboxTask = (task: Task | undefined): boolean => !!task && !task.project_id && !task.parent_id

async function moveInboxTask(taskId: string, name: string, workspaceId: string): Promise<void> {
  if (isInboxTask(await getTask(taskId))) await moveWithUndo(taskId, null, name, workspaceId)
}

/** The account's other workspaces, by name: the targets of "Move to workspace…". */
export function useOtherWorkspaces(): { id: string; name: string }[] {
  const state = useWorkspaceState()
  return state.list.filter((w) => state.all || w.id !== state.current).map((w) => ({ id: w.id, name: workspaceLabel(w.name, w.default) }))
}
