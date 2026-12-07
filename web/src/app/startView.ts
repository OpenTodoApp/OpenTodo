// Opening the device's start view (OpenSpec `custom-views`): on launch at the app's
// root, and from the sidebar's Tasks space (notes-space D2), through one function.
import { featureOn } from '../lib/features'
import { listOf, rememberList } from '../lib/lastList'
import { getStartView, resolveStartView, type ResolvedStart } from '../lib/views'
import { readWorkspaceState } from '../lib/workspaces'
import { t } from '../lib/i18n'
import { showActionToast } from './bulk/toastStore'
import { navigate, parseRoute } from './router'
import { ROUTE_FEATURES } from './screens'
import { COMBINED_VIEWS } from './combinedViews'

/** Resolves the start view and opens it; `still()` false drops a late answer (the user went elsewhere). */
export async function openStartView(opts: { replace?: boolean; still?: () => boolean } = {}): Promise<void> {
  const start = await withFeatures(await resolveStartView())
  if (opts.still && !opts.still()) return
  const how = { replace: !!opts.replace }
  // All workspaces opens on what it combines, else on Today (all-workspaces D7).
  if ((await readWorkspaceState()).all && !combinedStart(start)) {
    navigate({ view: 'today' }, how)
    if (opts.replace) markLaunch()
    return
  }
  if (start.kind === 'saved') navigate({ view: 'view', id: start.id }, how)
  else if (start.kind === 'last') navigate(start.list, how)
  // A display start view (display-mode D6): the app renders the display instead of the shell.
  else if (start.kind === 'display') navigate(parseRoute(start.path), how)
  else {
    // At the root on launch the Inbox is already shown; from the sidebar it is opened.
    if (start.view !== 'inbox' || !opts.replace) navigate({ view: start.view }, how)
    if (start.removed) showActionToast(t('Your start view was deleted, so the Inbox opened instead.'))
  }
  if (opts.replace) markLaunch()
}

/** Whether a start view is one All workspaces shows. */
function combinedStart(start: ResolvedStart): boolean {
  if (start.kind === 'last') return COMBINED_VIEWS.has(start.list.view)
  return start.kind === 'builtin' && COMBINED_VIEWS.has(start.view)
}

const LAUNCH_MARK = 'startViewLaunch'

/** Marks the history entry the launch opened (start-view-all-projects D7); other keys of its state are kept. */
function markLaunch(): void {
  history.replaceState({ ...((history.state as Record<string, unknown> | null) ?? {}), [LAUNCH_MARK]: true }, '')
}

/** Whether the launch's start view opened this page: it then keeps focus where the browser put it (pageFocus). */
export function openedByLaunch(): boolean {
  return !!(history.state as Record<string, unknown> | null)?.[LAUNCH_MARK]
}

/** A last list whose feature the workspace switched off (the Calendar pages) is gone too: the Inbox opens quietly. */
async function withFeatures(start: ResolvedStart): Promise<ResolvedStart> {
  if (start.kind !== 'last') return start
  const feature = ROUTE_FEATURES[start.list.view]
  if (!feature) return start
  const { current, list, all, shown } = await readWorkspaceState()
  const on = all ? list.some((w) => shown?.includes(w.id) && featureOn(w, feature)) : featureOn(list.find((w) => w.id === current), feature)
  return on ? start : { kind: 'builtin', view: 'inbox', removed: false }
}

/**
 * Remembers `route` for the Last used start view (start-view-last-used): only a list,
 * and only while Last used is this device's start view, so nothing is written otherwise.
 */
export async function recordList(route: { view: string; id?: unknown }): Promise<void> {
  if (listOf(route) && (await getStartView()) === 'last') await rememberList(route)
}
