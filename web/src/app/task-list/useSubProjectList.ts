// A project's sub-projects in its list (OpenSpec change subproject-inline): the direct
// sub-projects with their rolled-up counts, and the open tasks of the ones open in place,
// worked out for those only, from an index of open tasks by project and then from the
// rows each write changed (D7).
import { useMemo, useRef } from 'react'
import { appendTo } from '../../lib/collections'
import { listed } from '../../lib/dayLists'
import { isInlineOpen, patchViewTasks, withCompletedInPlace, type SubProjectList } from '../../lib/listGroups'
import { openTopLevelCountsByProject } from '../../lib/liveTasks'
import { useLiveSections } from '../../lib/localData'
import { buildProjectTree, rollUpCounts, type ProjectNode } from '../../lib/projects'
import { Derived, patchSorted, perList } from '../../lib/taskDelta'
import type { Project, Task } from '../../lib/types'

// Each project's own list keeps its tasks when it is archived, so no archived set here.
const open = (task: Task) => !task.completed_at && listed(task)
const NO_NODES: ProjectNode[] = []
const NO_TASKS: Task[] = []
const NO_PARENTS = { parentOf: () => undefined, hasChildren: () => false, taskOf: () => undefined, blocked: () => false, blocksAParent: () => false }

/** Every project's open tasks, in the snapshot's order (by id). */
const openByProject = perList<Map<string, Task[]>>((tasks) => {
  const m = new Map<string, Task[]>()
  for (const task of tasks) if (task.project_id && open(task)) appendTo(m, task.project_id, task)
  return m
}, (prev, changes) => {
  const next = new Map(prev)
  for (const c of changes) {
    for (const id of new Set([c.before?.project_id, c.after?.project_id])) {
      if (!id) continue
      const list = patchSorted(next.get(id) ?? NO_TASKS, [{ id: c.id, after: c.after?.project_id === id ? c.after : undefined }], open).list
      if (list.length) next.set(id, list)
      else next.delete(id)
    }
  }
  return next
})

/** One open sub-project's tasks: looked up in the index, then patched from each write. */
const ownTasks = () => new Derived<Task[], [string, readonly Project[]]>(
  (tasks, id) => openByProject(tasks).get(id) ?? NO_TASKS,
  (prev, changes, _tasks, id, projects) => patchViewTasks(prev, changes, { view: 'project', id }, projects, '', NO_PARENTS),
)

/**
 * The project's Sub-projects group for its list layout (`on`), with `offered` when the
 * rows offer their arrow; `keep` is the view's query and duration filters.
 */
export function useSubProjectList(projectId: string | null, on: boolean, offered: boolean, allTasks: readonly Task[], projects: readonly Project[],
  collapsed: ReadonlySet<string>, keep: ((task: Task) => boolean) | null, withDone = false): { has: boolean; list: SubProjectList | undefined } {
  const tree = useMemo(() => buildProjectTree(projects), [projects])
  const children = (projectId && tree.nodes.get(projectId)?.children) || NO_NODES
  // Top-level tasks, as the sidebar counts them (count-top-level-tasks).
  const own = useMemo(() => openTopLevelCountsByProject(allTasks), [allTasks])
  const counts = useMemo(() => rollUpCounts(own, tree, new Set(tree.nodes.keys())), [own, tree])
  const sections = useLiveSections()
  // Per open sub-project: its tasks, and the filtered list kept while they and the filters are the same (D7).
  const cache = useRef(new Map<string, { own: ReturnType<typeof ownTasks>; src?: readonly Task[]; keep?: typeof keep; all?: readonly Task[]; out?: readonly Task[] }>()).current
  const list = useMemo(() => {
    if (!on || !children.length) return undefined
    const base = { children, counts, offered, sections }
    const tasks = new Map<string, readonly Task[]>()
    const walk = (nodes: readonly ProjectNode[]) => {
      for (const n of nodes) {
        if (!isInlineOpen(base, n, collapsed)) continue
        let c = cache.get(n.id)
        if (!c) cache.set(n.id, (c = { own: ownTasks() }))
        const open = c.own.get(allTasks, n.id, projects)
        // With the page's completed tasks kept in place, a sub-project's join its rows too (completed-in-place D3).
        const all = withDone ? allTasks : undefined
        if (c.src !== open || c.keep !== keep || c.all !== all) {
          const shown = keep ? open.filter(keep) : open
          Object.assign(c, { src: open, keep, all, out: all ? withCompletedInPlace(shown, all, n.id, keep) : shown })
        }
        tasks.set(n.id, c.out!)
        walk(n.children)
      }
    }
    walk(children)
    for (const id of cache.keys()) if (!tasks.has(id)) cache.delete(id)
    return { ...base, tasks }
  }, [on, children, counts, offered, sections, collapsed, allTasks, projects, keep, cache, withDone])
  return { has: children.length > 0, list }
}
