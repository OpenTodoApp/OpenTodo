// The live `today` view (native-today-android D1): the phone Today's own list model, its
// briefing, glance and day state, handed to todayView(). Mounted by the channel host only
// while a surface subscribes, so a shell that never asks for it pays nothing.
import { useCallback, useMemo } from 'react'
import { withoutLate } from '../../lib/briefing'
import { useDeadlineDates } from '../../lib/deadlineDates'
import { useFullTitles } from '../../lib/fullTitles'
import { useEncryption } from '../../lib/e2ee'
import { formatInstant } from '../../lib/dates'
import { useHabitsEnabled } from '../../lib/habitPrefs'
import { useTaskFeature } from '../../lib/allWorkspaces'
import { useFeature } from '../../lib/features'
import { stripHabits, useHabitOptions } from '../habits/TodayStrip'
import { dayOrderRows, dayOrderSiblings, isTodayProjectGroup, type ListGroup } from '../../lib/listGroups'
import { useMembershipMap, useReviewRow } from '../../lib/localData'
import { dayClosed } from '../../lib/review'
import { canEditTasks, roleOf, useCurrentUserId } from '../../lib/sharing'
import { has } from '../../lib/shell'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import type { UndoableResult } from '../../lib/undoActions'
import type { Task } from '../../lib/types'
import { t } from '../../lib/i18n'
import { glanceOf } from '../../phone/components/TodayGlance'
import { useCollapsedGroups } from '../collapsedGroups'
import { useTodayAgenda } from '../calendar/TodayAgenda'
import { formatTime as hhmmOf } from '../../lib/calendar'
import { useDayBriefing } from '../task-list/useListReady'
import { useListModel } from '../task-list/useListModel'
import { groupFold } from '../task-list/groupFold'
import { useTodayLead } from '../task-list/useTodayLead'
import { customSwipes, swipeSettings } from '../swipeSettings'
import { useRowDetails } from './useRowDetails'
import type { ShellListView } from '../../generated/bridge'
import { todayView, type TodayEvent } from './todayView'

const TODAY = { view: 'today' } as const

export interface LiveToday {
  /** The view, or null until the tasks and the briefing are read. */
  view: ShellListView | null
  /** The day order's tasks, for a reorder (day-manual-order). */
  dayOrder: readonly Task[]
  /** Every live task, for an intent's ids. */
  tasks: readonly Task[]
  /** Opens (true) or folds (false) a group, where the web Today stores the fold (native-lists-android D3). */
  fold: (section: string, open: boolean) => boolean
  /** Move up (-1) or Move down (1) in the row's group (native-row-menu): the day order, or the project's own order when grouped by Project. */
  step: (id: string, step: -1 | 1) => Promise<UndoableResult | null>
  /**
   * A drag's drop in another group (native-list-move), as the web Today's drop: another part of the day, or another
   * project's group. Undefined when the row stayed in its own group (the day order's reorder applies), null when refused.
   */
  move: (id: string, section: string, above?: string, below?: string) => Promise<UndoableResult | null | undefined>
}

export function useTodayView(now: number): LiveToday {
  const userId = useCurrentUserId() ?? undefined
  const deadlineDates = useDeadlineDates()
  const fullTitles = useFullTitles()
  const m = useListModel(TODAY, userId)
  const swipes = swipeSettings.use()
  const details = useRowDetails(m.display?.rowLayout, m.memberMap, userId)
  const briefing = useDayBriefing(TODAY)
  const collapsedGroups = useCollapsedGroups()
  const memberships = useMembershipMap()
  const enc = useEncryption()
  const habits = useHabitsEnabled()
  const taskOn = useTaskFeature()
  const review = useReviewRow()
  const reviewsOn = useFeature('reviews')
  const locked = enc.enabled && !enc.unlocked
  const { groups, today } = m
  const late = (() => { const e = groups.find((g) => g.key === 'earlier'); return e ? e.count ?? e.rows.length : 0 })()
  const listed = useMemo(() => m.ownRows.map((r) => r.task), [m.ownRows])
  const byProject = m.display?.groupBy === 'project'
  const closed = dayClosed(review, today)
  // The same habits and count as the phone's Habits row (TodayHabitsRow).
  const habitOpts = useHabitOptions()
  const habitsKept = useMemo(() => {
    const kept = stripHabits(m.allTasks, today, habitOpts).filter((h) => taskOn(h.task, 'habits'))
    return { done: kept.filter((h) => h.kept).length, total: kept.length }
  }, [m.allTasks, today, habitOpts, taskOn])
  const agenda = useTodayAgenda(true, today, m.zone)
  const events = useMemo((): TodayEvent[] => (!agenda.toggle ? [] : [
    ...agenda.cal.allDay.map((e) => ({ id: e.id, title: e.summary || t('Busy'), when: t('All day') })),
    ...agenda.cal.timed.map((b) => ({ id: b.id, title: b.event.summary || t('Busy'), when: `${m.dt.formatTime(hhmmOf(b.start))}–${m.dt.formatTime(hhmmOf(b.end))}` })),
  ]), [agenda, m.dt])
  const lead = useTodayLead(true, today, m.dt.formatDate(today, 'heading'), listed, m.closed)
  const ready = m.loaded && briefing !== undefined
  const view = useMemo(() => (!ready && !locked ? null : todayView({
    title: t('Today'),
    subtitle: [lead.text, lead.tracked].filter(Boolean).join(' · '),
    groups, today, zone: m.zone, dateTime: m.dt.resolved, projectMap: m.projectMap, labelMap: m.labelMap, progress: m.progress, flow: m.flow, hidden: m.display?.hidden, deadlineDates, fullTitles, details,
    memberships: m.memberMap, swipes: customSwipes(swipes) ? swipes : undefined,
    // With Nest subtasks on, a parent row carries its fold (native-lists-polish D2).
    folds: m.nested,
    collapsedGroups,
    reorderable: (g: ListGroup) => g.key !== 'done' && (byProject ? isTodayProjectGroup(g) : !!g.daySlot),
    // Another part of the day, or another project's group (native-list-move); Earlier, Blocked and the rest keep their rows.
    across: (g: ListGroup) => has('list-move') && g.key !== 'done' && (byProject ? isTodayProjectGroup(g) && canEditTasks(roleOf(g.project ?? null, memberships)) : g.daySlot?.part !== undefined),
    glance: m.tilesShown ? glanceOf(listed, m.allTasks, late, today, now, userId) : null, now,
    formatTime: m.dt.formatTime,
    briefing: withoutLate(briefing ?? null),
    events,
    ...(agenda.toggle !== undefined ? { eventsShown: agenda.toggle } : {}),
    habits: m.todayHabits && habits,
    habitsKept,
    closeDay: reviewsOn,
    select: has('list-select'),
    ...(closed && review ? { closedAt: formatInstant(review.closed_at, 'time') } : {}),
    locked,
  })), [ready, locked, m, lead, events, groups, today, collapsedGroups, byProject, memberships, listed, late, now, briefing, habits, habitsKept, closed, review, reviewsOn, agenda.toggle, deadlineDates, fullTitles, details, swipes, userId])
  const dayOrder = useMemo(() => dayOrderRows(groups).map((r) => r.task), [groups])
  const { toggleCollapsed } = m
  const fold = useCallback((section: string, open: boolean): boolean => {
    const g = groups.find((x) => x.key === section)
    if (!g) return false
    const f = groupFold(g, { view: 'today', collapsedGroups, sectioned: false, onToggleSection: () => {}, toggleCollapsed })
    if (!f.foldable) return false
    f.setOpen(open)
    return true
  }, [groups, collapsedGroups, toggleCollapsed])
  const move = useCallback(async (id: string, section: string, above?: string, below?: string) => {
    if (!has('list-move')) return undefined
    const { dropInDayGroup, dropInProjectGroup } = await import('../../lib/listReorder')
    const drop = { id, section, above, below }
    if (byProject) {
      const roots = groups.filter(isTodayProjectGroup).flatMap((g) => g.rows.filter((r) => r.depth === 0)).map((r) => r.task)
      return dropInProjectGroup({ entity: 'user_prefs', id: USER_PREFS_ID, page: 'today' }, roots, groups, drop)
    }
    return dropInDayGroup({ entity: 'user_prefs', id: USER_PREFS_ID, page: 'today' }, dayOrder, groups, m.dayParts, drop)
  }, [byProject, groups, dayOrder, m.dayParts])
  const step = useCallback(async (id: string, by: -1 | 1) => {
    const { stepInList } = await import('../../lib/listReorder')
    if (!byProject) return stepInList({ kind: 'upcoming', page: 'today', order: dayOrder, siblings: (x) => dayOrderSiblings(groups, x) }, id, by)
    // Grouped by Project: the project groups' top-level rows, as the web Today's own order (useOwnOrder).
    const order = groups.filter(isTodayProjectGroup).flatMap((g) => g.rows.filter((r) => r.depth === 0).map((r) => r.task))
    const siblings = (x: string) => groups.find((g) => isTodayProjectGroup(g) && g.rows.some((r) => r.task.id === x))?.rows.filter((r) => r.depth === 0 && !r.task.completed_at).map((r) => r.task) ?? []
    return stepInList({ kind: 'upcoming', page: 'today', order, siblings }, id, by)
  }, [byProject, dayOrder, groups])
  return { view, dayOrder, tasks: m.allTasks, fold, step, move }
}
