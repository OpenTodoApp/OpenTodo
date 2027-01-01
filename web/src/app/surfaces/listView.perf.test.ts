// The `list` view's time budget (native-lists-android task 1.6): working out a project's view
// for 200 rows in three sections, with its completed tasks folded, on the 10,000-task account
// stays under 8 ms of CPU. The list model's groups are the phone list's own and already made;
// this measures what the channel adds on each change (todayView.perf.test.ts).
//
// Measured as this thread's CPU time, the median of seven runs (derive.perf.test.ts).
import { describe, expect, it } from 'vitest'
import type { ListGroup, ListRow } from '../../lib/listGroups'
import { MAX_MESSAGE } from '../../lib/shellChannel'
import { progressMap } from '../../lib/subtasks'
import type { Label, Project, Task } from '../../lib/types'
import { listView, type ListInput } from './listView'

const TODAY = '2026-10-22'
const cpuMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]

const projects = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `Project ${i}`, color: ['blue', 'red', 'green', 'orange'][i % 4] }) as unknown as Project)
const labels = Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, name: `label-${i}` }) as unknown as Label)
const tasks: Task[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: `t${i}`, title: `Task number ${i} with a title of usual length`,
  project_id: i % 3 ? projects[i % 40].id : null, parent_id: i >= 9_000 ? `t${i % 200}` : null,
  due: i < 200 ? { date: i < 30 ? '2026-10-20' : TODAY, ...(i % 5 === 0 ? { time: `${String(8 + (i % 10)).padStart(2, '0')}:30` } : {}) } : { date: '2026-11-01' },
  priority: (1 + (i % 4)) as Task['priority'], labels: i % 4 ? [labels[i % 20].id] : [], position: i, created_at: 0,
  completed_at: i >= 9_000 && i % 2 ? 1 : null, deleted_at: null, recurrence: null, deadline: i % 17 === 0 ? '2026-10-25' : null,
}) as unknown as Task)

const row = (t: Task): ListRow => ({ task: t, depth: 0, parent: null, hasChildren: true, collapsed: false, breadcrumb: null })
const section = (id: string, name: string) => ({ id, name, project_id: 'p1' }) as unknown as NonNullable<ListGroup['section']>
const groups: ListGroup[] = [
  { key: 'none', heading: null, section: null, rows: tasks.slice(0, 50).map(row) },
  { key: 's1', heading: 'Doing', section: section('s1', 'Doing'), rows: tasks.slice(50, 120).map(row) },
  { key: 's2', heading: 'Later', section: section('s2', 'Later'), sectionCollapsed: true, rows: tasks.slice(120, 200).map(row) },
]
const input: ListInput = {
  list: 'project', route: '/project/p1', title: 'Project 1', groups, today: TODAY, color: 'blue',
  projectMap: new Map(projects.map((p) => [p.id, p])), labelMap: new Map(labels.map((l) => [l.id, l])), progress: progressMap(tasks),
  fold: { view: 'project', collapsedGroups: new Set(), sectioned: true }, reorderable: () => false, earlierActions: false,
  completed: { tasks: tasks.slice(9_001, 9_101), open: false }, note: { title: 'The plan', route: '/project/p1' }, locked: false,
}

describe('the list view', () => {
  it('keeps 200 rows with six configured choices within the channel budget', () => {
    const rows = groups.map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, task: { ...r.task, id: r.task.id.padStart(36, '0') } })) }))
    const view = listView({ ...input, groups: rows, swipes: { left: ['schedule', 'next-week', 'labels'], right: ['complete', 'move', 'delete'] } })
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 2, kind: 'update', id: 'list', data: view })).length
    expect(view.sections[0].rows[0].swipeLeft?.more).toHaveLength(2)
    expect(bytes).toBeLessThan(MAX_MESSAGE)
  })

  it('takes under 8 ms of CPU for 200 rows on the 10,000-task account', () => {
    for (let i = 0; i < 10; i++) listView(input)
    const ms = median(Array.from({ length: 7 }, () => {
      const t0 = cpuMs()
      listView(input)
      return cpuMs() - t0
    }))
    expect(listView(input).sections.reduce((n, s) => n + s.rows.length, 0)).toBe(200)
    expect(ms, `${ms.toFixed(2)} ms for 200 rows`).toBeLessThan(8)
  }, 60_000)
})
