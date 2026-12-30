// The Projects tab as a native list (native-projects D1): the phone's web page (PhoneProjects)
// in the `list` view of `/projects`, for a shell that lists `projects-native`. Each top-level
// project is a card with the same numbers the web card shows, the places above them (Notes,
// Habits, Calendar) and New project. Every word and every action comes from here; the shell
// draws it and sends the actions back as `project` intents.
import type { ShellListPlace, ShellListView, ShellProjectAction, ShellProjectCard } from '../../generated/bridge'
import { t } from '../../lib/i18n'
import type { Project, Task } from '../../lib/types'
import { projectCards, type ProjectCardModel } from '../../phone/screens/PhoneProjects'
import { routePath, type Route } from '../router'
import { hueHex, listWords } from './listParts'

export interface ProjectsInput {
  projects: readonly Project[]
  tasks: readonly Task[]
  summaries: ReadonlyMap<string, { open: number; done: number; area?: boolean }>
  /** Which projects are favourites (the sidebar's list). */
  favourite: (id: string) => boolean
  /** The places shown above the cards, in their order: those whose feature is on. */
  places: readonly { id: string; label: string; icon: string; route: Route }[]
  locked?: boolean
}

const action = (id: string, label: string, icon: string, project: ShellProjectAction['project'], destructive = false): ShellProjectAction =>
  ({ id, label, icon, project, ...(destructive ? { destructive: true } : {}) })

/** One card, with the same count the web card shows. */
export function projectCard(c: ProjectCardModel, favourite: boolean): ShellProjectCard {
  const name = c.project.name || t('Untitled')
  const count = c.ongoing
    ? (c.open > 0 ? t('{n, plural, one {# open task} other {# open tasks}}', { n: c.open }) : '')
    : (c.total > 0 ? t('{done} of {total}', { done: c.done, total: c.total }) : '')
  const mark = hueHex(c.project.color)
  return {
    id: c.project.id,
    name,
    ...(mark ? { mark } : {}),
    ...(count ? { count } : {}),
    ...(!c.ongoing && c.total > 0 ? { done: c.done, total: c.total } : {}),
    ...(c.next ? { next: c.next } : {}),
    ...(favourite ? { favourite: true } : {}),
    route: routePath({ view: 'project', id: c.project.id }),
    a11y: [name, count, c.next ?? ''].filter(Boolean).join(', '),
    menu: [
      favourite
        ? action('unfavourite', t('Unpin from sidebar'), 'pin-off', { action: 'favourite', id: c.project.id, on: false })
        : action('favourite', t('Pin to sidebar'), 'pin', { action: 'favourite', id: c.project.id, on: true }),
      action('archive', t('Archive'), 'archive', { action: 'archive', id: c.project.id }, true),
    ],
  }
}

/** The `list` view of `/projects`. Locked: the title alone, as every list. */
export function projectsView(input: ProjectsInput): ShellListView {
  const base = { view: 'projects', title: t('Projects'), words: listWords(), native: true, menu: [], tiles: [], cards: [], sections: [] }
  if (input.locked) return { ...base, locked: true }
  const cards = projectCards(input.projects, input.tasks, input.summaries).map((c) => projectCard(c, input.favourite(c.project.id)))
  const places: ShellListPlace[] = input.places.map((p) => ({ id: p.id, label: p.label, icon: p.icon, route: routePath(p.route) }))
  return {
    ...base,
    locked: false,
    projects: cards,
    places,
    create: { label: t('New project'), title: t('New project'), field: t('Project name'), confirm: t('Create'), cancel: t('Cancel') },
    projectMenu: [
      action('template', t('From a template…'), 'copy', { action: 'template' }),
      action('archived', t('Archived projects'), 'archive', { action: 'archived' }),
    ],
    ...(cards.length === 0 ? { empty: { title: t('No projects yet'), body: t('Projects hold tasks; labels describe them. Create a project to group work in the sidebar.') } } : {}),
  }
}
