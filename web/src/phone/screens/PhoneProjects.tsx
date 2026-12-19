// The Projects tab on a phone (OpenSpec change calm-mobile, phone-ui "The Projects tab
// as cards"): each top-level project as an outlined card with its mark, its name, how
// many of its tasks are done out of all ("2 of 7"), a progress bar in segments in its
// colour and its next open task (an area or a reusable list: its open tasks instead, no bar, project-flow "Areas", reusable-lists), after Notes, Habits and Calendar as tiles, each only while its feature
// is on (first, phone-steady-places D2); then New project. A card counts its sub-projects too, and opens the project,
// which lists them. Everything is read from the device's rows, so it holds offline and
// follows sync. The archived projects stay in the desktop page (/projects#archived).
import { useMemo, useState } from 'react'
import { readCalendarMode } from '../../lib/calendarMode'
import { useFeature, type FeatureId } from '../../lib/features'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { t } from '../../lib/i18n'
import { useAllTaskRows, useProjects, useProjectsLoaded } from '../../lib/localData'
import { createProject } from '../../lib/ops'
import { summarizeProjects } from '../../lib/projectHealth'
import { buildProjectTree } from '../../lib/projects'
import { isReusable } from '../../lib/reusable'
import { useMinuteNow } from '../../lib/timeEntries'
import type { Project, Task } from '../../lib/types'
import { EmptyState, hueFor, Icon, IconButton, MenuItem, PageBody, PageHeader, Skeleton, type IconName } from '../../ui'
import { NamePrompt } from '../../app/NamePrompt'
import { ProjectMark } from '../../app/ProjectMark'
import { navigate, type Route } from '../../app/router'
import { requestTemplateDialog } from '../../app/TemplateDialogHost'
import { useToday, useViewerZone } from '../../app/useViews'

/** More tasks than this draw the bar as this many segments, filled by share. */
const SEGMENTS = 10

export interface ProjectCardModel { project: Project; done: number; total: number; open: number; ongoing: boolean; next: string | null }

/** Each top-level project with its counts (sub-projects included) and its next open task: the earliest due, then the first listed. */
export function projectCards(projects: readonly Project[], tasks: readonly Task[], summaries: ReadonlyMap<string, { open: number; done: number; area?: boolean }>): ProjectCardModel[] {
  const tree = buildProjectTree(projects)
  const rootOf = new Map<string, string>()
  const walk = (id: string, root: string) => { rootOf.set(id, root); for (const c of tree.nodes.get(id)?.children ?? []) walk(c.id, root) }
  for (const r of tree.roots) walk(r.id, r.id)
  const next = new Map<string, Task>()
  for (const task of tasks) {
    if (task.completed_at || task.deleted_at || !task.project_id || task.parent_id) continue
    const root = rootOf.get(task.project_id)
    if (!root) continue
    const was = next.get(root)
    if (!was || dueKey(task) < dueKey(was)) next.set(root, task)
  }
  return tree.roots.map((n) => {
    const s = summaries.get(n.id) ?? { open: 0, done: 0 }
    return { project: n.item, done: s.done, total: s.done + s.open, open: s.open, ongoing: !!s.area || isReusable(n.item), next: next.get(n.id)?.title || null }
  })
}

const dueKey = (x: Task) => `${x.due?.date ?? '9999-99-99'}${x.due?.time ?? '99'}`

export function PhoneProjects() {
  const all = useProjects()
  const loaded = useProjectsLoaded() !== undefined
  const tasks = useAllTaskRows()
  const today = useToday()
  const zone = useViewerZone()
  const now = useMinuteNow(true)
  const [creating, setCreating] = useState(false)
  // A card is the project with its sub-projects, as a folded row of the desktop table sums them.
  const summaries = useMemo(() => summarizeProjects({ projects: all, tasks, today, now, zone, rollUp: () => true }), [all, tasks, today, now, zone])
  const cards = useMemo(() => projectCards(all, tasks, summaries), [all, tasks, summaries])
  const tiles: { id: FeatureId; label: string; icon: IconName; on: boolean; to: Route }[] = [
    { id: 'notes', label: t('Notes'), icon: 'notebook-pen', on: useFeature('notes'), to: { view: 'notes' } },
    { id: 'habits', label: t('Habits'), icon: 'leaf', on: useHabitsEnabled(), to: { view: 'habits' } },
    { id: 'calendar', label: t('Calendar'), icon: 'calendar-days', on: useFeature('calendar'), to: { view: readCalendarMode() } as Route },
  ]
  const shown = tiles.filter((x) => x.on)
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
  return (
    <PageBody width="list" data-testid="projects-page" data-phone-projects>
      <PageHeader title={t('Projects')} help="projects" barActions
        actions={<IconButton icon="plus" size="sm" label={t('New project')} className="touch-target" onClick={() => setCreating(true)} />}
        overflow={<>
          <MenuItem label={t('From a template…')} icon="copy" onSelect={requestTemplateDialog} />
          <MenuItem label={t('Archived projects')} icon="archive" onSelect={() => navigate({ view: 'projects', archived: true })} />
        </>} />
      {/* First, so they keep their place whatever the number of projects (phone-steady-places D2). */}
      {shown.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-3" data-feature-tiles>
          {shown.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => navigate(x.to)} data-feature-tile={x.id}
                className={`flex w-full flex-col items-start gap-2 rounded-phone-card border border-default bg-surface px-3.5 py-3 text-start hover:bg-hover dark:bg-raised ${focus}`}>
                <Icon name={x.icon} className="text-muted" />
                <span className="text-body font-medium text-strong">{x.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loaded && <Skeleton shape="row" count={4} label={t('Loading the list…')} />}
      {loaded && cards.length === 0 && (
        <EmptyState icon="folder" title={t('No projects yet')}
          body={t('Projects hold tasks; labels describe them. Create a project to group work in the sidebar.')} />
      )}
      {loaded && cards.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label={t('Projects')}>
          {cards.map((c) => <li key={c.project.id}><ProjectCard {...c} /></li>)}
        </ul>
      )}
      {loaded && (
        <button type="button" onClick={() => setCreating(true)} data-new-project
          className={`mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-phone-card border border-dashed border-default text-body text-muted hover:bg-hover ${focus}`}>
          <Icon name="plus" />{t('New project')}
        </button>
      )}
      {creating && (
        <NamePrompt title={t('New project')} label={t('Project name')} confirm={t('Create')} onCancel={() => setCreating(false)}
          onSubmit={async (name) => {
            const id = await createProject({ name })
            setCreating(false)
            navigate({ view: 'project', id })
          }} />
      )}
    </PageBody>
  )
}

function ProjectCard({ project, done, total, open, ongoing, next }: ProjectCardModel) {
  const name = project.name || t('Untitled')
  // An area never finishes (project-flow "Areas") and a reusable list is restocked, not finished:
  // what is left, as the sidebar counts it, and no bar.
  const count = ongoing ? t('{n, plural, one {# open task} other {# open tasks}}', { n: open }) : t('{done} of {total}', { done, total })
  const segments = ongoing ? 0 : Math.min(total, SEGMENTS)
  const filled = total > SEGMENTS ? Math.round((done / total) * SEGMENTS) : done
  return (
    <button type="button" onClick={() => navigate({ view: 'project', id: project.id })} data-project-card={project.id}
      className="flex w-full flex-col gap-3 rounded-phone-card border border-default bg-surface px-4 py-3.5 text-start hover:bg-hover dark:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
      <span className="flex w-full items-center gap-2.5">
        <ProjectMark project={project} />
        <span className="min-w-0 flex-1 truncate text-body font-semibold text-strong">{name}</span>
        {(ongoing ? open : total) > 0 && <span className="shrink-0 text-meta text-faint tabular-nums" data-project-count>{count}</span>}
      </span>
      {segments > 0 && (
        <span aria-hidden data-hue={project.color ? hueFor(project.color) : undefined} className="flex w-full gap-1" data-project-progress>
          {Array.from({ length: segments }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < filled ? (project.color ? 'bg-hue-solid' : 'bg-accent') : 'bg-sunken'}`} />)}
        </span>
      )}
      {next && <span className="flex w-full min-w-0 items-center gap-1.5 text-meta text-muted" data-project-next><Icon name="arrow-right" size="xs" className="shrink-0 text-faint" /><span className="truncate">{next}</span></span>}
    </button>
  )
}
