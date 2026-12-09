// The workspace control (OpenSpec change workspaces, design D6): the sidebar's
// header row names the current workspace and opens the switcher, a menu of the
// account's workspaces with their Inbox and Today counts, "New workspace" and
// "Manage workspaces". It is not a destination and adds no row. It shows the
// workspace's own picture and its name on one line (sidebar-brand-and-row-grid D1);
// the app's mark and name are in the brand line at the sidebar's end. Switching is
// device state.
import { useMemo } from 'react'
import { Icon, Menu, MenuItem, MenuSeparator, StatusDot } from '../ui'
import { WorkspaceMark } from './WorkspaceMark'
import { t } from '../lib/i18n'
import { archivedIds, assignedToSomeoneElse, listed } from '../lib/dayLists'
import { inboxParents, isInboxTask } from '../lib/inbox'
import { useTasksOfEveryWorkspace } from '../lib/liveTasks'
import { useMe } from '../lib/sharing'
import { useSettledValue } from '../lib/useSettledValue'
import { useProjectsOfEveryWorkspace, useWorkspaceState } from '../lib/localData'
import { useUnreadCounts } from '../lib/feed'
import type { Workspace } from '../lib/types'
import { inToday } from '../lib/views'
import { ALL_WORKSPACES, Partition } from '../lib/workspaces'
import { requestNewWorkspace } from './NewWorkspaceDialog'
import { navigate, type Route } from './router'
import { useToday } from './useViews'
import { switchWorkspace, workspaceLabel } from './workspaceNav'

export { WorkspaceMark } from './WorkspaceMark'

type Counts = Map<string, { inbox: number; today: number; unread: number }>

/** Inbox, Today and unread counts per workspace, from every workspace's tasks. */
function useWorkspaceCounts(): Counts {
  const state = useWorkspaceState()
  const projects = useProjectsOfEveryWorkspace()
  // Counted once the writes stop, as the sidebar's view counts (list-rendering-at-scale D6).
  const every = useTasksOfEveryWorkspace()
  const tasks = useSettledValue(every)
  const today = useToday()
  const unread = useUnreadCounts()
  const me = useMe()
  return useMemo(() => {
    const out: Counts = new Map(state.list.map((w) => [w.id, { inbox: 0, today: 0, unread: 0 }]))
    if (!tasks || state.list.length === 0) return out
    const p = new Partition(state.defaultId, state.list.map((w) => w.id), projects, tasks)
    const parents = inboxParents(tasks)
    const archived = archivedIds(projects)
    for (const task of tasks) {
      if (task.completed_at || !listed(task, archived)) continue
      const c = out.get(p.taskRow(task))
      if (!c) continue
      if (isInboxTask(task, parents)) c.inbox++
      if (inToday(task, today) && !assignedToSomeoneElse(task, me)) c.today++
    }
    for (const [pid, n] of unread.byProject) {
      const c = out.get(p.project(pid))
      if (c) c.unread += n
    }
    return out
  }, [state, projects, tasks, today, unread, me])
}

/** The current workspace and its shown name, for the icon rail's picture and its tooltip; `all` in All workspaces. */
export function useCurrentWorkspace(): { workspace: Workspace | undefined; name: string; all: boolean } {
  const state = useWorkspaceState()
  if (state.all) return { workspace: undefined, name: t('All workspaces'), all: true }
  const workspace = state.list.find((w) => w.id === state.current)
  return { workspace, name: workspace ? workspaceLabel(workspace.name, workspace.default) : t('Personal'), all: false }
}

/** The sidebar header's control. `collapsed` is the icon rail: the picture alone, the name in the tooltip. */
export function WorkspaceControl({ route, collapsed = false }: { route: Route; collapsed?: boolean }) {
  const state = useWorkspaceState()
  const counts = useWorkspaceCounts()
  const all = !!state.all
  const current = state.list.find((w) => w.id === state.current)
  const name = all ? t('All workspaces') : current ? workspaceLabel(current.name, current.default) : t('Personal')
  const isCurrent = (id: string) => !all && id === state.current
  const elsewhere = state.list.filter((w) => !isCurrent(w.id) && (counts.get(w.id)?.unread ?? 0) > 0)
  // All workspaces' Today count: the sum of the counted workspaces' (D1).
  const allToday = (state.shown ?? state.list.map((w) => w.id)).reduce((n, id) => n + (counts.get(id)?.today ?? 0), 0)
  const updates = elsewhere.length > 0 ? t('Updates in {names}', { names: elsewhere.map((w) => workspaceLabel(w.name, w.default)).join(', ') }) : ''
  return (
    <div data-workspace-control className={`flex min-w-0 ${collapsed ? 'justify-center' : 'flex-1'}`}>
      <Menu kind="menu" label={updates ? t('Workspace: {name}, {updates}', { name, updates }) : t('Workspace: {name}', { name })} title={t('Workspaces')}
        align="start" width="sm:w-72" tip={collapsed || updates ? (updates || name) : undefined} tipSide={collapsed ? 'right' : 'bottom'}
        triggerProps={{ 'data-workspace-trigger': true }}
        triggerClassName={`flex min-h-9 min-w-0 items-center gap-2 rounded-control text-start hover:bg-sunken focus-visible:bg-sunken pointer-fine:min-h-8 dark:hover:bg-raised ${collapsed ? 'relative min-w-9 justify-center px-1.5' : 'flex-1 px-1'}`}
        trigger={<>
          <WorkspaceMark workspace={current} all={all} />
          {!collapsed && <span className="user-text min-w-0 flex-1 truncate text-body font-semibold text-strong" data-workspace-name>{name}</span>}
          {updates && <StatusDot label={updates} data-workspace-updates />}
          {!collapsed && <span aria-hidden className="text-faint"><Icon name="chevron-down" size="xs" /></span>}
        </>}>
        {/* All workspaces first, with two or more workspaces (all-workspaces D1). */}
        {state.list.length > 1 && (
          <MenuItem label={t('All workspaces')} description={t('{today} today', { today: allToday })} checked={all}
            onSelect={() => { if (!all) void switchWorkspace(ALL_WORKSPACES, route, true) }} data-workspace-item={ALL_WORKSPACES} />
        )}
        {state.list.map((w) => {
          const c = counts.get(w.id)
          const desc = t('{inbox} in Inbox · {today} today', { inbox: c?.inbox ?? 0, today: c?.today ?? 0 })
          return (
            <MenuItem key={w.id} label={workspaceLabel(w.name, w.default)} description={desc} checked={isCurrent(w.id)}
              marker={(c?.unread ?? 0) > 0 && !isCurrent(w.id) ? <StatusDot label={t('Updates')} /> : undefined}
              onSelect={() => { if (!isCurrent(w.id)) void switchWorkspace(w.id, route, true) }} data-workspace-item={w.id} />
          )
        })}
        <MenuSeparator />
        <MenuItem icon="activity" label={t('Activity')} onSelect={() => navigate({ view: 'workspace-activity', id: state.current })} data-workspace-activity />
        <MenuItem icon="plus" label={t('New workspace')} onSelect={requestNewWorkspace} data-new-workspace />
        <MenuItem icon="settings" label={t('Manage workspaces')} onSelect={() => navigate({ view: 'settings', section: 'workspaces' })} data-manage-workspaces />
      </Menu>
    </div>
  )
}
