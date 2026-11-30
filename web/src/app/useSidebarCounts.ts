import { useMemo, useRef } from 'react'
import { t } from '../lib/i18n'
import { useFieldDefs, useLiveSections } from '../lib/localData'
import { taskIndexOf, useLiveTasks, useOpenTasks } from '../lib/liveTasks'
import { rollUpCounts, type ProjectTree } from '../lib/projects'
import { patchSidebarCounts, sidebarCounts, type CountLookups, type SidebarCounts } from '../lib/sidebarCounts'
import { liveProgress } from '../lib/subtasks'
import { Derived } from '../lib/taskDelta'
import { useTrackedTotals } from '../lib/timeEntries'
import type { Label, Project, Task, View } from '../lib/types'
import { useSettledValue } from '../lib/useSettledValue'
import { evaluateViews } from '../lib/views'
import { useWorkspaceFilter } from './useWorkspaceFilter'
import { useAssigneeDirectory, useToday, useViewerZone } from './useViews'

/**
 * A count as words, the part of a sidebar row's accessible name that carries it
 * (quiet-sidebar D2). Project counts show on hover, and at all times where there is no
 * hover; filter and label rows show none. A `tip` on a destination (the Review entry's
 * rhythm text, weekly-review "Rhythm markers") is its tooltip.
 */
export const openTasksLabel = (n: number | undefined): string | undefined => (n ? t('{n, plural, one {# open task} other {# open tasks}}', { n }) : undefined)

/** The parents and subtasks of a snapshot, for the Inbox count. */
const lookups = (tasks: readonly Task[]): CountLookups => ({ parentOf: (id) => taskIndexOf(tasks).get(id), hasChildren: (id) => liveProgress(tasks).has(id) })

/**
 * Every saved view with its live open-task count over the sidebar's open tasks, in
 * one pass; tracked time and custom fields are part of the context so `tracked` and field views count too
 * (time-tracking D4).
 */
function useViewCounts(views: View[], today: string, labels: Label[], projects: Project[], tasks: Task[]) {
  const tracked = useTrackedTotals()
  const directory = useAssigneeDirectory()
  // A view that names a workspace counts every workspace's tasks (group-mentions D6).
  const live = useWorkspaceFilter()
  const sections = useLiveSections()
  // Custom field definitions, so a view on a field counts what it lists (issue 901).
  const fields = useFieldDefs()
  // Counted once the writes stop (list-rendering-at-scale D6): evaluating every saved
  // view over 10,000 tasks ran after each completion, in front of the next one. The
  // workspace context is made again with every write too (its partition reads the tasks).
  const { counted, ws } = useSettledValue(useMemo(() => ({ counted: tasks, ws: live }), [tasks, live]))
  return useMemo(() => evaluateViews(views, { today, labels, projects, tasks: counted, sections, fields, ...tracked, ...directory, ...ws }, 0), [views, today, labels, projects, counted, sections, fields, tracked, directory, ws])
}

/**
 * The sidebar's counts: the destinations', each project's (rolled up into a collapsed
 * parent), and every saved view's.
 */
export function useSidebarCounts({ userId, tree, collapsed, views, labels, allProjects }: { userId: string; tree: ProjectTree; collapsed: ReadonlySet<string>; views: View[]; labels: Label[]; allProjects: Project[] }) {
  const openTasks = useOpenTasks()
  const liveTasks = useLiveTasks()
  const zone = useViewerZone()
  // Re-read every minute, so the counts move to the new day at midnight.
  const today = useToday()
  // The same Today number the app icon badge shows (app-icon-badge).
  // Worked out from the rows each write changed (incremental-list-updates D2); deferred and
  // parked tasks are not counted (someday-and-evening D2). The Inbox looks up parents among every live task.
  const live = liveTasks ?? openTasks
  const countsOf = useRef(new Derived<SidebarCounts, [string, string, string]>(
    (tasks, today, _zone, userId) => sidebarCounts(tasks, today, userId, lookups(tasks)),
    (prev, changes, tasks, today, _zone, userId) => patchSidebarCounts(prev, changes, tasks, today, userId, lookups(tasks)),
  )).current
  const own = countsOf.get(live, today, zone, userId)
  const counts = useMemo(() => ({ inbox: own.inbox.size, today: own.today, assigned: own.assigned, byProject: rollUpCounts(own.own, tree, collapsed) }), [own, tree, collapsed])
  // Every saved view with its live open-task count (the Filters group lists them all,
  // sidebar-favourites): each list view's compiled query runs over the open tasks this
  // sidebar already observes, in one pass.
  const viewCounts = useViewCounts(views, today, labels, allProjects, openTasks)
  return { own, counts, viewCounts, today }
}
