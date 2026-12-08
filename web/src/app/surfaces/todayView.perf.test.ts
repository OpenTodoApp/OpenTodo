// The `today` view's time budget (native-today-android task 1.4): working out the view for
// 200 rows on the 10,000-task account stays under 8 ms of CPU. The list model's groups and
// the subtask progress are the phone Today's own and already made; this measures what the
// channel adds on each change: the rows, their facts and actions, the tiles and cards.
//
// Measured as this thread's CPU time, the median of seven runs (derive.perf.test.ts).
import { describe, expect, it } from 'vitest'
import type { ListGroup, ListRow } from '../../lib/listGroups'
import { progressMap } from '../../lib/subtasks'
import type { Label, Project, Task } from '../../lib/types'
import { todayView, type TodayInput } from './todayView'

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
const groups: ListGroup[] = [
  { key: 'earlier', heading: 'Earlier', rows: tasks.slice(0, 30).map(row) },
  { key: 'today', heading: null, rows: tasks.slice(30, 200).map(row), daySlot: {} },
]
const input: TodayInput = {
  title: 'Today', subtitle: 'Thursday 22 October', groups, today: TODAY,
  projectMap: new Map(projects.map((p) => [p.id, p])), labelMap: new Map(labels.map((l) => [l.id, l])), progress: progressMap(tasks),
  collapsedGroups: new Set(), reorderable: (g) => g.key === 'today',
  glance: { done: 3, total: 173, next: tasks[30], late: 30, open: 170 }, formatTime: (t) => t,
  briefing: { mode: 'today', facts: [], open: 170, planned: 0 }, habits: true, locked: false,
}

describe('the today view', () => {
  it('takes under 8 ms of CPU for 200 rows on the 10,000-task account', () => {
    for (let i = 0; i < 10; i++) todayView(input)
    const ms = median(Array.from({ length: 7 }, () => {
      const t0 = cpuMs()
      todayView(input)
      return cpuMs() - t0
    }))
    expect(todayView(input).sections.reduce((n, s) => n + s.rows.length, 0)).toBe(200)
    expect(ms, `${ms.toFixed(2)} ms for 200 rows`).toBeLessThan(8)
  }, 60_000)
})
