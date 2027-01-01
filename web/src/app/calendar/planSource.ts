// The planning list's source (time-blocking "Planning list and phone agenda", OpenSpec
// change plan-list-sources): the Inbox, tasks without a date, earlier tasks, a project,
// a label or a saved view. The choice is a per-device key ("label:<id>", "view:<id>"),
// remembered like the project choice was; a source that is gone reads as the Inbox.
import { localDueOf } from '../../lib/dates'
import { projectPath } from '../../lib/projects'
import { t } from '../../lib/i18n'
import { inboxTasks } from '../../lib/inbox'
import { compareDueThenPriority } from '../../lib/ordering'
import { archivedIds, listed } from '../../lib/dayLists'
import type { Label, Project, Section, Task, View } from '../../lib/types'
import { isDashboard, runView, type ViewContext } from '../../lib/views'
import { readString, writeString } from '../../lib/deviceStorage'

export const TRAY_KEY = 'opentodo.calendar.tray'
/** The list shows at most this many tasks. */
export const PLAN_LIST_LIMIT = 200

export function readTray(): string {
  return readString(TRAY_KEY) ?? 'inbox'
}

export function saveTray(source: string): void {
  writeString(TRAY_KEY, source) // per-device convenience only
}

export type PlanSourceKind = 'list' | 'project' | 'label' | 'view'

export interface PlanSource {
  key: string
  kind: PlanSourceKind
  label: string
  /** A project's or label's stored colour. */
  color?: string | null
}

export interface PlanSourceData {
  projects: readonly Project[]
  labels: readonly Label[]
  views: readonly View[]
}

/** The Time sectors source (time-sectors D5): grouped by sector, offered while the switch is on. */
export const SECTORS_SOURCE = 'sectors'

/**
 * Every source the picker offers: the lists (with Time sectors while `sectors` is on),
 * live projects, labels, list views. A remembered Time sectors source with the switch
 * off is not offered, so it reads as the Inbox (resolveSource).
 */
export function planSources({ projects, labels, views }: PlanSourceData, opts: { sectors?: boolean } = {}): PlanSource[] {
  return [
    { key: 'inbox', kind: 'list', label: t('Inbox') },
    { key: 'nodate', kind: 'list', label: t('No date') },
    { key: 'overdue', kind: 'list', label: t('Earlier') },
    ...(opts.sectors ? [{ key: SECTORS_SOURCE, kind: 'list', label: t('Time sectors') } as PlanSource] : []),
    ...projects.filter((p) => !p.archived && !p.deleted_at).map((p): PlanSource => ({ key: `project:${p.id}`, kind: 'project', label: p.name, color: p.color })),
    ...labels.filter((l) => !l.deleted_at).map((l): PlanSource => ({ key: `label:${l.id}`, kind: 'label', label: l.name, color: l.color })),
    ...views.filter((v) => !v.deleted_at && !isDashboard(v)).map((v): PlanSource => ({ key: `view:${v.id}`, kind: 'view', label: v.name })),
  ]
}

/** The chosen source, or the Inbox when it is gone (a deleted label, an archived project). */
export function resolveSource(key: string, sources: readonly PlanSource[]): PlanSource {
  return sources.find((s) => s.key === key) ?? sources[0]
}

/**
 * The open tasks of a source, sorted by due date then priority (a view keeps its own
 * order), at most `PLAN_LIST_LIMIT`. Completed, deleted and archived-project tasks never
 * appear, whatever a view's options say.
 */
export function planSourceTasks(source: PlanSource, d: PlanSourceData & { tasks: readonly Task[]; today: string; ctx?: ViewContext }): Task[] {
  const archived = archivedIds(d.projects)
  const usable = (task: Task) => !task.completed_at && !task.deleted_at && listed(task, archived)
  if (source.kind === 'view') {
    const view = d.views.find((v) => `view:${v.id}` === source.key)
    const r = view && d.ctx ? runView(view, d.ctx) : null
    return r?.ok ? r.tasks.filter(usable).slice(0, PLAN_LIST_LIMIT) : []
  }
  const open = d.tasks.filter(usable)
  let out: Task[]
  if (source.key === 'nodate') out = open.filter((task) => !task.due)
  else if (source.key === 'overdue') out = open.filter((task) => task.due && localDueOf(task.due).date < d.today)
  else if (source.kind === 'project') out = open.filter((task) => task.project_id === source.key.slice(8))
  else if (source.kind === 'label') out = open.filter((task) => task.labels.includes(source.key.slice(6)))
  else out = inboxTasks(open, [...d.tasks])
  return out.sort(compareDueThenPriority).slice(0, PLAN_LIST_LIMIT)
}

/**
 * Open tasks anywhere whose title or description holds every typed word, case and
 * accents aside (#3439): a task whose place the person does not remember. Sorted like a
 * list, at most `PLAN_LIST_LIMIT`.
 */
export function planSearchTasks(query: string, d: { projects: readonly Project[]; tasks: readonly Task[] }): Task[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const archived = archivedIds(d.projects)
  return d.tasks
    .filter((task) => !task.completed_at && !task.deleted_at && listed(task, archived))
    .filter((task) => {
      const text = fold(`${task.title} ${task.description ?? ''}`)
      return words.every((w) => text.includes(w))
    })
    .sort(compareDueThenPriority)
    .slice(0, PLAN_LIST_LIMIT)
}

/** One group of a project's or a saved view's planning list (plan-list-sections D1): its heading and its rows. */
export interface PlanGroup {
  key: string
  /** Null for a project's tasks outside any section, listed first without a heading. */
  heading: string | null
  rows: { task: Task; depth: number }[]
}

const byPosition = (a: Task, b: Task) => a.position - b.position || (a.id < b.id ? -1 : 1)

/**
 * The planning list in groups (plan-list-sections D1, GitHub issue #3169), or null for a flat
 * list. A project keeps its sections and its own order, a subtask right under its parent one
 * step in; a saved view keeps its own grouping. At most `PLAN_LIST_LIMIT` rows in all.
 */
export function planSourceGroups(source: PlanSource, d: PlanSourceData & { tasks: readonly Task[]; today: string; ctx?: ViewContext; sections?: readonly Section[] }): PlanGroup[] | null {
  const archived = archivedIds(d.projects)
  const usable = (task: Task) => !task.completed_at && !task.deleted_at && listed(task, archived)
  if (source.kind === 'view') {
    const view = d.views.find((v) => `view:${v.id}` === source.key)
    const r = view && d.ctx ? runView(view, d.ctx) : null
    if (!r?.ok || r.groups.length < 2) return null
    let left = PLAN_LIST_LIMIT
    return r.groups.map((g) => {
      const rows = g.tasks.filter(usable).slice(0, Math.max(0, left)).map((task) => ({ task, depth: 0 }))
      left -= rows.length
      return { key: g.key, heading: g.heading, rows }
    }).filter((g) => g.rows.length > 0)
  }
  if (source.kind !== 'project') return null
  const projectId = source.key.slice(8)
  const own = (d.sections ?? []).filter((x) => x.project_id === projectId && !x.deleted_at)
  // An archived section's tasks leave the list with it (archive-sections).
  const shelved = new Set(own.filter((x) => x.archived_at).map((x) => x.id))
  const open = d.tasks.filter((task) => task.project_id === projectId && usable(task) && !(task.section_id && shelved.has(task.section_id)))
  const ids = new Set(open.map((task) => task.id))
  const children = new Map<string, Task[]>()
  for (const task of open) {
    if (task.parent_id && ids.has(task.parent_id)) children.set(task.parent_id, [...(children.get(task.parent_id) ?? []), task])
  }
  const sections = own.filter((x) => !x.archived_at).sort((a, b) => a.position - b.position)
  const live = new Set(sections.map((x) => x.id))
  let left = PLAN_LIST_LIMIT
  const walk = (roots: Task[]): PlanGroup['rows'] => {
    const rows: PlanGroup['rows'] = []
    const visit = (task: Task, depth: number) => {
      if (left <= 0) return
      rows.push({ task, depth })
      left--
      for (const child of (children.get(task.id) ?? []).sort(byPosition)) visit(child, depth + 1)
    }
    for (const root of roots.sort(byPosition)) visit(root, 0)
    return rows
  }
  // A subtask goes with its parent; a top-level task in a deleted section reads as outside any section.
  const roots = open.filter((task) => !task.parent_id || !ids.has(task.parent_id))
  const sectionOf = (task: Task) => (task.section_id && live.has(task.section_id) ? task.section_id : null)
  const groups: PlanGroup[] = [
    { key: 'none', heading: null, rows: walk(roots.filter((task) => !sectionOf(task))) },
    ...sections.map((x) => ({ key: x.id, heading: x.name, rows: walk(roots.filter((task) => sectionOf(task) === x.id)) })),
  ]
  return groups.filter((g) => g.rows.length > 0)
}

/**
 * Where a task to plan comes from, under its title (#3890): its project, unless the list
 * is that one project, then its parent task when the parent is not just above it.
 * "Homelab › Set up OIDC"; undefined when there is nothing to add.
 */
export function planContext(task: Task, d: { projects: ReadonlyMap<string, Project>; tasks: ReadonlyMap<string, Task>; source: PlanSource; nested?: boolean }): string | undefined {
  const parts: string[] = []
  const project = task.project_id && d.source.key !== `project:${task.project_id}` ? d.projects.get(task.project_id) : undefined
  if (project) parts.push(projectPath(project, d.projects) ?? project.name)
  const parent = task.parent_id && !d.nested ? d.tasks.get(task.parent_id) : undefined
  if (parent) parts.push(parent.title || t('Untitled'))
  return parts.length ? parts.join(' › ') : undefined
}
