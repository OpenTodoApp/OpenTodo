// The palette's search index (design D2): local rows folded into entries while the
// box is open. Tasks are matched by title and notes text (`description`, the plain
// projection of the notes), projects by name and path, plus labels, saved views and
// dashboards and the Settings sections the user can see.
import { describeDue } from '../../lib/dates'
import { inboxParents, isInboxTask, type InboxParentOf } from '../../lib/inbox'
import { UNDECRYPTABLE } from '../../lib/e2ee'
import { stripMarkdown } from '../../lib/noteSearch'
import { originText } from '../../lib/originText'
import { livePeople, waysOf } from '../../lib/persons'
import { originOf } from '../../lib/taskOrigin'
import type { Label, Person, Project, Task, User, View } from '../../lib/types'
import { navigate } from '../router'
import { SETTINGS_SECTIONS, visibleSections } from '../settingsSections'
import { openSetting, visibleEntries } from '../settingsIndex'
import { openTaskInList } from '../signals'
import type { Entry } from './entries'
import { t } from '../../lib/i18n'

export interface IndexSource {
  tasks: readonly Task[]
  projects: readonly Project[]
  labels: readonly Label[]
  views: readonly View[]
  /** The saved people's rows; none while People is off (people-search D1). */
  people?: readonly Person[]
  user: User | null
  today?: string
  /** The name of another workspace an entry belongs to, shown as its marker (workspaces "Palette crosses workspaces"); undefined for the current one. */
  elsewhere?: (kind: 'task' | 'project', row: Task | Project) => string | undefined
}

function projectPath(p: Project, byId: Map<string, Project>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (let q = p.parent_id ? byId.get(p.parent_id) : undefined; q && !seen.has(q.id) && out.length < 4; q = q.parent_id ? byId.get(q.parent_id) : undefined) {
    seen.add(q.id)
    out.unshift(q.name)
  }
  return out
}

/** A task's entry: title and notes text, project, due date and origin id and title (task-origin D10) as secondary text. */
export function makeTaskEntry(projects: readonly Project[], today?: string, elsewhere?: IndexSource['elsewhere'], parentOf?: InboxParentOf): (task: Task) => Entry {
  const byId = new Map(projects.map((p) => [p.id, p]))
  return (tk) => {
    const ws = elsewhere?.('task', tk)
    const undecryptable = !!tk._e2ee?.raw?.title
    // "Inbox" only for a task the Inbox lists: one without a project that is scheduled,
    // done or under a placed parent is elsewhere (GitHub issue 2848).
    const project = tk.project_id ? byId.get(tk.project_id)?.name ?? t('Project') : isInboxTask(tk, parentOf) ? t('Inbox') : t('No project')
    const due = describeDue(tk.due, today)?.label
    const origin = originOf(tk)
    const written = undecryptable ? '' : tk.description.replace(/\s+/g, ' ').trim().slice(0, 2000)
    const shown = undecryptable ? '' : stripMarkdown(tk.description.slice(0, 4000)).slice(0, 2000)
    return {
      kind: 'task', key: `task:${tk.id}`,
      // Undecryptable rows are indexed by what the app shows, never by ciphertext.
      label: undecryptable ? t(UNDECRYPTABLE) : tk.title || t('Untitled'),
      // An import's id is the importer's key, never shown (GitHub issue 945): it reads as its app.
      secondary: [project, due, origin && (origin.kind === 'import' ? originText(origin) : origin.id), origin?.title, shown].filter(Boolean).join(' · '),
      // The notes as written, never shown: a link's address is still found.
      keywords: written === shown ? undefined : written,
      marker: [ws, tk.completed_at ? 'completed' : undefined].filter(Boolean).join(' · ') || undefined,
      run: () => openTaskInList(tk),
    }
  }
}

/** A person's entry: found by how to reach them and their town too, never by what to remember (people-search D1, D3). */
function personEntry(p: Person): Entry {
  // `raw` is there, empty, on every synced row: only the fields in it are ciphertext.
  const raw = p._e2ee?.raw ?? {}
  const label = raw.name ? t(UNDECRYPTABLE) : p.name
  const entry: Entry = { kind: 'person', key: `person:${p.id}`, label, face: { id: p.id, name: label }, run: () => navigate({ view: 'people', id: p.id }) }
  if (raw.name) return entry
  const said = [!raw.nickname && p.nickname, !raw.about && p.about?.replace(/\s+/g, ' ')].filter(Boolean).join(' · ')
  return { ...entry, secondary: said || undefined, keywords: [!raw.lives_in && p.lives_in, ...waysOf(p).map((w) => w.value)].filter(Boolean).join(' ') }
}

/** Entries in kind order (tasks, projects, labels, views, settings); open before completed, live before archived. */
export function buildEntries(src: IndexSource): Entry[] {
  const byId = new Map(src.projects.map((p) => [p.id, p]))
  const live = (task: Task) => !task.deleted_at
  const taskEntry = makeTaskEntry(src.projects, src.today, src.elsewhere, inboxParents(src.tasks))
  const tasks = src.tasks.filter(live)
  const projectEntry = (p: Project): Entry => {
    const path = projectPath(p, byId)
    return {
      kind: 'project', key: `project:${p.id}`, label: p.name, secondary: path.length ? path.join(' › ') : undefined,
      marker: [src.elsewhere?.('project', p), p.archived ? 'archived' : undefined].filter(Boolean).join(' · ') || undefined, run: () => navigate({ view: 'project', id: p.id }),
    }
  }
  const projects = src.projects.filter((p) => !p.deleted_at)
  return [
    ...tasks.filter((tk) => !tk.completed_at).map(taskEntry),
    ...tasks.filter((item) => item.completed_at).map(taskEntry),
    ...projects.filter((p) => !p.archived).map(projectEntry),
    ...projects.filter((p) => p.archived).map(projectEntry),
    ...livePeople(src.people ?? []).map(personEntry),
    ...src.labels.filter((l) => !l.deleted_at).map((l): Entry => ({ kind: 'label', key: `label:${l.id}`, label: `@${l.name}`, run: () => navigate({ view: 'label', id: l.id }) })),
    ...src.views.filter((v) => !v.deleted_at).map((v): Entry => ({
      kind: 'view', key: `view:${v.id}`, label: v.name, secondary: v.kind === 'dashboard' ? t('Dashboard') : t('Saved view'),
      ...(v.icon ? { catalogueIcon: v.icon } : {}), run: () => navigate({ view: 'view', id: v.id }),
    })),
    ...(src.user ? visibleSections(src.user) : []).map((s): Entry => ({
      kind: 'settings', key: `settings:${s.id}`, label: t('Settings: {section}', { section: s.label }), secondary: s.description(src.user!), icon: s.icon,
      run: () => navigate({ view: 'settings', section: s.id }),
    })),
    // Individual settings (settings-navigation "Settings search"): the same index as the settings list's search.
    ...(src.user ? visibleEntries(src.user) : []).map((e): Entry => {
      const section = SETTINGS_SECTIONS.find((s) => s.id === e.section)!
      const page = e.page ? section.pages?.find((p) => p.id === e.page) : undefined
      const parts = [t('Settings'), section.label]
      if (page && page.label !== e.label) parts.push(page.label)
      parts.push(e.label)
      return {
        kind: 'settings', key: `setting:${e.section}:${e.cardId}:${e.rowKey ?? 'card'}`, label: parts.join(' › '), secondary: e.description, icon: section.icon, keywords: e.keywords,
        run: () => openSetting(src.user!, e),
      }
    }),
  ]
}
