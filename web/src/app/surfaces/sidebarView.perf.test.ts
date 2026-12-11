// The `sidebar` view's time budget (native-tablet-android task 1.5): 200 projects in a tree with
// folders, 60 labels and 30 views stay under 4 ms of CPU. The view is worked out again on every
// change the sidebar sees, so it must stay well inside a frame.
//
// Measured as this thread's CPU time, the median of seven runs (listView.perf.test.ts).
import { describe, expect, it } from 'vitest'
import { buildProjectTree } from '../../lib/projects'
import type { Label, Project, View } from '../../lib/types'
import { sidebarView, type SidebarInput } from './sidebarView'

const cpuMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]

// Twenty folders of nine projects each, and twenty projects at the top.
const projects: Project[] = []
for (let f = 0; f < 20; f++) {
  projects.push({ id: `f${f}`, name: `Folder ${f}`, color: '#2563eb', position: f, archived: false, parent_id: null, created_at: 1, deleted_at: null } as Project)
  for (let c = 0; c < 9; c++) projects.push({ id: `f${f}c${c}`, name: `Project ${f}.${c}`, color: '#16a34a', position: c, archived: false, parent_id: `f${f}`, created_at: 1, deleted_at: null } as Project)
}
for (let i = 0; i < 20; i++) projects.push({ id: `p${i}`, name: `Top ${i}`, color: '#dc2626', position: 20 + i, archived: false, parent_id: null, created_at: 1, deleted_at: null } as Project)
const labels = Array.from({ length: 60 }, (_, i) => ({ id: `l${i}`, name: `label${i}`, color: '#9333ea' }) as Label)
const views = Array.from({ length: 30 }, (_, i) => ({ id: `v${i}`, name: `View ${i}` }) as View)
const input: SidebarInput = {
  primary: [{ id: 'inbox', route: { view: 'inbox' }, label: 'Inbox', icon: 'inbox', count: 12 }, { id: 'today', route: { view: 'today' }, label: 'Today', icon: 'calendar-check', count: 4 }],
  more: [{ id: 'completed', route: { view: 'completed' }, label: 'Completed', icon: 'circle-check-big' }],
  favourites: projects.slice(0, 5).map((p) => ({ kind: 'project' as const, id: p.id, item: p })),
  tree: buildProjectTree(projects), collapsed: new Set(['f3', 'f7']),
  projectCounts: new Map(projects.map((p, i) => [p.id, i % 7])),
  labels, labelCounts: new Map(labels.map((l, i) => [l.id, i % 5])),
  views, viewCounts: new Map(views.map((v, i) => [v.id, { ok: true, count: i }])),
  open: { more: false, projects: true, labels: true, filters: true },
  route: '/project/f2c4', locked: false,
}

describe('the sidebar view', () => {
  it('takes under 4 ms of CPU for 200 projects, 60 labels and 30 views', () => {
    for (let i = 0; i < 20; i++) sidebarView(input)
    const ms = median(Array.from({ length: 7 }, () => {
      const t0 = cpuMs()
      for (let i = 0; i < 20; i++) sidebarView(input)
      return (cpuMs() - t0) / 20
    }))
    expect(projects.length).toBe(220)
    expect(sidebarView(input).selected).toBe('/project/f2c4')
    expect(ms, `${ms.toFixed(2)} ms for the sidebar`).toBeLessThan(4)
  })
})
