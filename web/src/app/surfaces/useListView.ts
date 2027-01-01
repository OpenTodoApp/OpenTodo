// The live `list` view of one route (native-lists-android D1, D2): the phone list's own model
// (useListModel), Upcoming's calm days and events, a project's completed tasks and note, the
// Inbox's routines, handed to listView(). Mounted by the channel host only while a surface
// subscribes to the route. `fold` applies a fold where the web list stores it (D3).
import { useCallback, useMemo } from 'react'
import { customSwipes, swipeSettings } from '../swipeSettings'
import { useRowDetails } from './useRowDetails'
import { useNoteRows } from '../../lib/noteRows'
import { projectNoteCards } from './projectNotes'
import type { ShellListView } from '../../generated/bridge'
import { act } from '../actionError'
import { briefingHead } from '../Briefing'
import { useDeadlineDates } from '../../lib/deadlineDates'
import { useFullTitles } from '../../lib/fullTitles'
import { useEncryption } from '../../lib/e2ee'
import { formatInstant } from '../../lib/dates'
import { percentOf, projectProgressOf, shareOf, showsProgress } from '../../lib/progress'
import { notesPreview } from '../../lib/notesPreview'
import { inMaintenance } from '../../lib/reviewCadence'
import { projectLine } from '../projectLine'
import { t } from '../../lib/i18n'
import { dayOrderRows, dayOrderSiblings, EMPTY_SECTIONS, subProjectLead, type ListGroup } from '../../lib/listGroups'
import type { UndoableResult } from '../../lib/undoActions'
import type { ReorderList } from '../../lib/listReorder'
import { has } from '../../lib/shell'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { cachedInbox, inboxLines, useRoutinesSeen } from '../../lib/rules/inbox'
import { useHasRoutines } from '../../lib/rules/hasRoutines'
import { useRules } from '../../lib/rules/store'
import { setSectionCollapsed } from '../../lib/sections'
import { useCurrentUserId } from '../../lib/sharing'
import { formatTime as hhmmOf } from '../../lib/calendar'
import { useCollapsedGroups } from '../collapsedGroups'
import { useUpcomingAgenda, useUpcomingList } from '../calendar/UpcomingAgenda'
import { parseRoute, routePath, type Route } from '../router'
import { useInboxCount } from '../tabCounts'
import { emptyTitle } from '../task-list/ListChrome'
import { useCalmUpcoming } from '../task-list/ListGroups'
import { groupFold, type FoldContext } from '../task-list/groupFold'
import { useListModel, type ListRoute } from '../task-list/useListModel'
import { useDayBriefing } from '../task-list/useListReady'
import { boardGroups, COMPLETED_SECTION, listView, notNative, type NativeList } from './listView'

export interface LiveList {
  /** The view, or null until the tasks are read. */
  view: ShellListView | null
  /** Opens (true) or folds (false) a section of the list, where the web list stores the fold. */
  fold: (section: string, open: boolean) => boolean
  /**
   * A drag's drop between `above` and `below` (native-list-reorder), written where the web list's drop writes it; in
   * `section` when it is another section of the list (native-list-move). Null when it writes nothing.
   */
  reorder: (id: string, above?: string, below?: string, section?: string) => Promise<UndoableResult | null>
  /** Move up (-1) or Move down (1) in the row's section (native-row-menu); null at the edge. */
  step: (id: string, step: -1 | 1) => Promise<UndoableResult | null>
  /** Ticked rows dragged together (native-list-select), written as the web list's drag of ticked rows; null when it writes nothing. */
  gather: (ids: readonly string[], above?: string, below?: string, section?: string) => Promise<UndoableResult | null>
}

const NATIVE: readonly string[] = ['inbox', 'upcoming', 'project', 'label'] satisfies NativeList[]
const INBOX: ListRoute = { view: 'inbox' }

/** The list route a path names, or null when the `list` view does not draw it (D5). */
export function nativeListRoute(path: string): ListRoute | null {
  const r: Route = parseRoute(path)
  return NATIVE.includes(r.view) ? (r as ListRoute) : null
}

export function useListView(path: string): LiveList {
  const userId = useCurrentUserId() ?? undefined
  const known = nativeListRoute(path)
  const route = known ?? INBOX
  const list = route.view as NativeList
  const deadlineDates = useDeadlineDates()
  const fullTitles = useFullTitles()
  const m = useListModel(route, userId)
  const swipes = swipeSettings.use()
  const details = useRowDetails(m.display?.rowLayout, m.memberMap, userId)
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const collapsedGroups = useCollapsedGroups()
  const upcoming = list === 'upcoming'
  const upcomingCal = useUpcomingList(upcoming, m.groups, m.today, m.upcomingThrough, m.zone, m.dt.resolved)
  const cal = useUpcomingAgenda(upcoming, m.today, m.upcomingThrough, m.zone)
  const groups = upcomingCal.groups
  const { summarised } = useCalmUpcoming(upcoming, groups, m.rows, !!m.display?.laterInFull, collapsedGroups)
  const inboxCount = useInboxCount(list === 'inbox')
  // Upcoming's lead line, as the phone header's brief briefing opens (phone-ease D3).
  const briefing = useDayBriefing(route)
  const routines = useInboxRoutines(list === 'inbox')
  const project = m.currentProject
  const noteRows = useNoteRows()
  const sectioned = (list === 'project' && !!project) || list === 'inbox'
  // A project's line under its title, as the phone's header reads it (native-lists-polish D3); Public needs the server and stays web.
  const projectMeta = useMemo(() => {
    if (list !== 'project' || !project) return ''
    const share = showsProgress(project) ? shareOf(projectProgressOf(m.allTasks).get(project.id)) : null
    const members = m.memberMap.get(project.id)?.members.length
    return projectLine({ percent: share === null ? null : percentOf(share), members, viewer: m.projectReadOnly, maintenance: inMaintenance(project) })
  }, [list, project, m.allTasks, m.memberMap, m.projectReadOnly])
  // The sections a drag reorders, as the web list's (native-list-reorder): Upcoming's days of the day order, a
  // label's groups, a project's or the Inbox's own sections; only in a shell whose lists send their route.
  const reorderable = useCallback((g: ListGroup): boolean => {
    if (!has('list-reorder')) return false
    if (list === 'upcoming') return !!g.daySlot
    if (list === 'label') return true
    if (list === 'project' && !m.projectEditable) return false
    return !g.subProject && g.laterOf === undefined && g.key !== COMPLETED_SECTION && g.key !== EMPTY_SECTIONS
  }, [list, m.projectEditable])
  // The sections a row is dragged into from another (native-list-move), as the web list's drop: Upcoming's days and
  // parts of a day, the Inbox's and a project's own sections; a label's groups keep their rows.
  const across = useCallback((g: ListGroup): boolean => has('list-move') && list !== 'label' && reorderable(g)
    && (list === 'upcoming' || g.section !== undefined), [list, reorderable])
  // Where ticked rows are dragged together while the list selects (native-list-select), as the web list's drag of
  // ticked tasks: the Inbox's and an editable project's own sections, and Upcoming's days (a drop on a day).
  const together = useCallback((g: ListGroup): boolean => has('list-select') && list !== 'label' && reorderable(g)
    && (list === 'upcoming' ? g.daySlot?.date !== undefined && !g.daySlot.late : g.section !== undefined), [list, reorderable])
  const foldCtx = useMemo(() => ({ view: route.view, collapsedGroups, summarised, sectioned }), [route.view, collapsedGroups, summarised, sectioned])

  const eventsFor = useMemo(() => {
    if (!cal.toggle) return undefined
    return (key: string) => {
      const day = cal.days.get(key)
      if (!day) return undefined
      return [
        ...day.allDay.map((e) => ({ title: e.summary || t('Busy'), when: t('All day') })),
        ...day.timed.map((b) => ({ title: b.event.summary || t('Busy'), when: `${m.dt.formatTime(hhmmOf(b.start))}–${m.dt.formatTime(hhmmOf(b.end))}` })),
      ]
    }
  }, [cal, m.dt])

  // A board in a shell that draws one (native-board D1): its columns are the view's sections.
  const board = list === 'project' && m.board && has('board-native')
  const view = useMemo((): ShellListView | null => {
    const title = list === 'project' ? project?.name ?? t('Project') : list === 'label' ? m.currentLabel?.name ?? t('Label') : list === 'inbox' ? t('Inbox') : t('Upcoming')
    // A board, a timeline, a gone project or label, or a route that is no list: the page shows.
    if (!known || (list === 'project' && (!project || (m.board && !board) || m.timeline)) || (list === 'label' && (!m.currentLabel || m.currentLabel.deleted_at))) return m.loaded || locked ? notNative(title) : null
    if (!m.loaded && !locked) return null
    const filtered = !!(m.duration || m.queryFilter?.query)
    // A project led by its Sub-projects group is not empty (#3180).
    const quiet = m.ownRows.length === 0 && !upcomingCal.hasEvents && !groups.find((g) => g.key === 'all')?.folded && m.liveSections.length === 0
      && (filtered || !subProjectLead(groups))
    // The note's first line with something to show, as plain text.
    const note = notesPreview(project?.description?.split('\n').find((l) => notesPreview(l)))
    const notes = list === 'project' && project ? projectNoteCards(noteRows, project, m.dt) : undefined
    return listView({
      list, route: path, title,
      subtitle: list === 'inbox' && inboxCount > 0 ? t('{n} to sort', { n: inboxCount }) : list === 'label' ? String(m.rows.length) : projectMeta || (briefing ? briefingHead(briefing) : undefined),
      groups: board ? boardGroups(m.columns) : groups, today: m.today, zone: m.zone, dateTime: m.dt.resolved, projectMap: m.projectMap, labelMap: m.labelMap, progress: m.progress, flow: m.flow, hidden: m.display?.hidden, deadlineDates, fullTitles, details,
      memberships: m.memberMap, swipes: customSwipes(swipes) ? swipes : undefined,
      readOnly: m.projectReadOnly,
      // Tree rows carry their fold: a project or the Inbox, and Upcoming with Nest subtasks (native-lists-polish D2).
      folds: m.treeView || m.nested,
      sectionAdd: m.sectionsEditable,
      // Process, as the phone's bar offers it while the Inbox holds tasks (native-lists-polish D1).
      ...(list === 'inbox' && m.ownRows.length > 0 ? { primary: { label: t('Process'), icon: 'inbox', route: routePath({ view: 'triage' }) } } : {}),
      ...(board ? { board: true } : {}),
      ...(list === 'project' && project ? { mark: project.color, layouts: true, ...(m.sectionsEditable ? { addSection: project.id } : {}) } : {}),
      displayOptions: true,
      // As the phone list's rows (ListGroups): a list of one project, a label's or the Inbox leaves the project out.
      showProject: list === 'upcoming',
      ...(m.withSubProjects && project ? { subProjectsOf: project.id } : {}),
      ...(list === 'label' && m.currentLabel ? { omitLabel: m.currentLabel.id } : {}),
      fold: foldCtx,
      // A card moves to another column of sections by a drag on the native board; the web board's order stays (native-board D3).
      reorderable: board ? () => false : reorderable,
      across: board ? (g) => has('list-move') && g.section !== undefined && m.projectEditable : across,
      together: board ? undefined : together,
      select: has('list-select'),
      earlierActions: !!m.upcomingToday,
      eventsFor,
      ...(upcoming && cal.toggle !== undefined ? { eventsShown: cal.toggle } : {}),
      color: list === 'project' ? project?.color : list === 'label' ? m.currentLabel?.color : undefined,
      ...(m.showCompleted && !board ? { completed: { tasks: m.completedTasks, open: m.completedOpen } } : {}),
      ...(note && project ? { note: { title: note, route: routePath({ view: 'project', id: project.id }) } } : {}),
      ...(notes ? { notes } : {}),
      ...(routines ? { routines } : {}),
      ...(quiet ? { empty: filtered ? t('No task matches this filter.') : emptyTitle(list) } : {}),
      locked,
    })
  }, [known, list, project, m, locked, path, inboxCount, groups, upcomingCal.hasEvents, foldCtx, eventsFor, routines, briefing, projectMeta, upcoming, cal.toggle, deadlineDates, fullTitles, reorderable, across, together, details, noteRows, swipes, board])

  const fold = useCallback((section: string, open: boolean): boolean => {
    if (section === COMPLETED_SECTION && m.showCompleted) {
      if (open !== m.completedOpen) m.toggleCollapsed(m.completedKey)
      return true
    }
    const g = groups.find((x) => x.key === section)
    if (!g) return false
    const ctx: FoldContext = {
      ...foldCtx,
      onToggleSection: (key) => { if (m.sectionHome !== null) act(setSectionCollapsed(m.sectionHome, key, !m.collapsedSections.includes(key))) },
      toggleCollapsed: m.toggleCollapsed,
    }
    const f = groupFold(g, ctx)
    if (!f.foldable) return false
    f.setOpen(open)
    return true
  }, [m, groups, foldCtx])

  // The list's own order, as a drag or a step writes it (native-list-reorder, native-row-menu).
  const orderList = useCallback((): ReorderList | null => {
    if (list === 'upcoming') return { kind: 'upcoming', order: dayOrderRows(groups).map((r) => r.task), siblings: (id) => dayOrderSiblings(groups, id) }
    if (list === 'label') {
      if (!m.currentLabel) return null
      const siblings = (id: string) => groups.find((g) => g.rows.some((r) => r.task.id === id))?.rows.map((r) => r.task) ?? []
      return { kind: 'label', id: m.currentLabel.id, tasks: m.rows.map((r) => r.task), siblings }
    }
    if (list === 'project' && !m.projectEditable) return null
    return { kind: 'positions', task: (x) => m.taskMap.get(x), manual: m.listDisplay.onReorder }
  }, [list, groups, m])
  const reorder = useCallback(async (id: string, above?: string, below?: string, section?: string) => {
    const { reorderInList, dropInDayGroup, dropInSection } = await import('../../lib/listReorder')
    // Into another section (native-list-move): another day of Upcoming, another section of the Inbox or a project.
    const into = section !== undefined && has('list-move') ? (board ? boardGroups(m.columns) : groups).find((g) => g.key === section) : undefined
    if (into && list === 'upcoming') {
      const host = { entity: 'user_prefs' as const, id: USER_PREFS_ID, page: 'upcoming' as const }
      const r = await dropInDayGroup(host, dayOrderRows(groups).map((r) => r.task), groups, m.dayParts, { id, section: into.key, above, below })
      if (r !== undefined) return r
    } else if (into && into.section !== undefined && list !== 'label' && (list !== 'project' || m.projectEditable)) {
      const name = into.section ? into.section.name || t('Untitled section') : t('No section')
      const r = await dropInSection((x) => m.taskMap.get(x), { id: into.section?.id ?? null, name }, { id, section: into.key, above, below })
      if (r !== undefined) return r
    }
    if (!above && !below) return null
    const at = orderList()
    return at ? reorderInList(at, id, above, below) : null
  }, [orderList, groups, list, m, board])
  const step = useCallback(async (id: string, by: -1 | 1) => {
    const at = orderList()
    return at ? (await import('../../lib/listReorder')).stepInList(at, id, by) : null
  }, [orderList])

  const gather = useCallback(async (ids: readonly string[], above?: string, below?: string, section?: string) => {
    if (!has('list-select')) return null
    const { gatherInDay, gatherInPositions } = await import('../../lib/listReorder')
    const into = section !== undefined ? groups.find((g) => g.key === section) : undefined
    if (into && !together(into)) return null
    if (list === 'upcoming') return gatherInDay(groups, { ids, section, above, below })
    if (list === 'label' || (list === 'project' && !m.projectEditable)) return null
    const place = into?.section !== undefined ? { id: into.section?.id ?? null } : undefined
    return gatherInPositions((x) => m.taskMap.get(x), place, { ids, section, above, below }, m.listDisplay.onReorder)
  }, [groups, list, m, together])

  return { view, fold, reorder, step, gather }
}

/** The Inbox's routines since the last visit, as its slot shows them from the kept answer. */
function useInboxRoutines(on: boolean): { title: string; summary?: string; route: string } | undefined {
  const has = useHasRoutines()
  const seen = useRoutinesSeen()
  const rules = useRules()
  return useMemo(() => {
    if (!on || !has || !seen) return undefined
    const runs = (cachedInbox()?.runs ?? []).filter((r) => !(seen.hide && r.kind === 'success' && !r.ai_auto))
    const lines = inboxLines(runs, rules, (at) => formatInstant(at, 'datetime'))
    if (!lines.length) return undefined
    return { title: t('Routines since your last visit'), summary: lines.slice(0, 3).map((l) => l.name).join(', '), route: routePath({ view: 'rules' }) }
  }, [on, has, seen, rules])
}
