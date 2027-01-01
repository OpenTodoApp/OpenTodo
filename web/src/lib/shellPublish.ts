// What the web app hands a native shell while it runs there (OpenSpec change
// native-shells, design D4 and D6): the next 7 days of reminders for the
// device-scheduled notifications, and the widgets' lists. Both are
// computed from the local store on every change, debounced, and republished empty
// or as counts when the account is locked or the user signs out (the store empties).
// Outside a shell nothing here runs.
import { liveQuery, type Subscription } from 'dexie'
import { badgeMode, onBadgeModeChange, shellBadge } from './appBadge'
import { groupBy } from './collections'
import { calendarTasks } from './calendar'
import { checkableHabits, habitCheckCycle } from './habitCheckCycle'
import { habitsEnabled, isOpenHabit, restingHabitIds } from './habits'
import { addDaysISO, currentDateTime, currentDayStart, localDueOf, logicalToday, onViewerZoneChange, viewedTask, viewerZone } from './dates'
import { reminderBody } from './reminderBody'
import { groupToday, groupUpcoming, todayList, upcomingList, withPicked, withoutArchived } from './dayLists'
import { monthGrid } from './month'
import { db, getMeta, localEpoch, setMeta } from './db'
import { blockedMap } from './dependencies'
import { inboxTasks } from './inbox'
import { defaultListDisplay, listDisplayOf, type ListDisplay } from './listDisplay'
import { deadlineDatesOn } from './deadlineDates'
import { encryptionSnapshot, onEncryptionChange } from './e2ee'
import { publishGeofences } from './geofences'
import { has, shell, shellVisible, type ShellPermission, type ShellReminder, type ShellReminderWithdrawal, type ShellWidgetData, type ShellWidgetDetails } from './shell'
import { publishWidget, scheduleReminders, withdrawReminders } from './shellPublication'
import type { ShellWidgetUpcomingRow } from '../generated/bridge'
import { dayOrder, upcomingDayOrder, type DayOrderInput } from './listGroups'
import { projectedOccurrences, projectionsByDate, type Projection } from './occurrences'
import { planSeries } from './plan'
import { UPCOMING_PROJECTION_DAYS, upcomingProjections } from './projectionSwitches'
import { othersTasksShown, todayEventsShown, upcomingStartsWithToday } from './userPrefs'
import { reminderSoundOn } from './reminderSoundPref'
import { dayPartsOn } from './dayParts'
import { orderRank } from './viewOrder'
import { heldAway, inQuietProject, type ProjectLink } from './reminderWatcher'
import { nextFireAt } from './repeatReminder'
import { syncQuickAddReply } from './shellQuickAdd'
import { currentUserId } from './sharing'
import { compute, sharedIds } from './stats'
import type { StatProject } from './statsCounted'
import { habitDays, habitGoal, habitRowsOf, habitStats, habitStep, type HabitOptions } from './habits'
import type { HabitTally, Label, Membership, Project, Reminder, Task, UserPrefs, View, Workspace } from './types'
import { buildTaskTree, progressMap, withoutKept, withoutWaiting, type Progress } from './subtasks'
import { buildTree, flattenTree } from './tree'
import { pickedForToday } from './todayViewPref'
import { activeViews, compareTasks, isDashboard, neverLate, runView, type ViewContext } from './views'
import { spanClip, spanOf } from './span'
import { blocksCount, urgency } from './urgency'
import { deriveSets } from './taskSnapshot'
import { ALL_WORKSPACES, Partition, readAllHidden, readWorkspaceState, sortWorkspaces, type WorkspaceState } from './workspaces'

/** The device's "notifications through the app" switch (Settings → Notifications in a shell). */
export const META_SHELL_NOTIFICATIONS = 'shell:notifications'
/** Set when the switch was turned off automatically on a refused permission, not by the user, so a later grant can turn it back on (recheckShellNotifications). */
export const META_SHELL_NOTIF_AUTO_OFF = 'shell:notificationsAutoOff'
/** Shared with web push: whether notifications carry task titles. */
const META_INCLUDE = 'push:includeContent'
/** Set once the device was told that exact alarms are refused (shell-reminders-on D3). */
export const META_EXACT_NOTICED = 'shell:exactNoticed'
/** Dispatched on `window` whenever a hand-over from the visible app answers `exact-denied`; app/shellExactNotice.ts says it once per device. */
export const EXACT_ALARMS_EVENT = 'opentodo:exact-alarms'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const WIDGET_MAX = 50
const DEBOUNCE_MS = 500

/**
 * The reminders the shell should schedule: live, not dismissed, firing in the next 7
 * days, on an open task outside any trashed or archived project (OpenSpec `reminders`).
 */
export function shellReminders(reminders: readonly Reminder[], tasks: readonly Task[], now: number, opts: { titles: boolean; encrypted: boolean; away?: string; silent?: boolean; onTime?: boolean }, projects: readonly ProjectLink[] = []): ShellReminder[] {
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const out: ShellReminder[] = []
  for (const stored of reminders) {
    // A repeating task left open reminds again on its next occurrence day (missed-occurrence-reminders),
    // a repeating reminder at its next interval (repeating-reminders).
    const next = stored.fire_at != null && stored.fire_at < now ? nextFireAt(stored, byId.get(stored.task_id), now) : null
    const r = next === null ? stored : { ...stored, fire_at: next }
    if (r.deleted_at || r.fire_at == null || r.fire_at < now || r.fire_at > now + WEEK_MS) continue
    if (r.dismissed_at != null && r.dismissed_at >= r.fire_at) continue
    if (heldAway(opts.away, r.fire_at)) continue
    const task = byId.get(r.task_id)
    if (!task || task.deleted_at || task.completed_at) continue
    if (inQuietProject(task.project_id, projectById)) continue
    const item: ShellReminder = { id: r.id, taskId: r.task_id, fireAt: r.fire_at }
    if (opts.titles && !opts.encrypted) {
      if (task.title) item.title = task.title
      // The body as of the firing day; a habit's tiny version first (push-due-date D4).
      const due = reminderBody(task, r.fire_at)
      if (due) item.due = due
    }
    if (r.urgent === true) item.urgent = true
    // reminder-sound D3: the account's Reminder sound off; an urgent reminder keeps its sound.
    else if (opts.silent) item.silent = true
    // android-reminders-alarm-clock: armed as an alarm clock on a phone that holds back exact alarms (#3661).
    if (opts.onTime && r.urgent !== true) item.onTime = true
    out.push(item)
  }
  return out.sort((a, b) => a.fireAt - b.fireAt)
}

/** iOS keeps this many notifications waiting (`Reminders.maxPending`); the later ones are not on the phone. */
const IOS_PENDING_MAX = 64

/** Through when the phone's own schedule reaches: a week, or up to the first reminder iOS has no room for. */
export function scheduledUntil(list: readonly ShellReminder[], now: number): number {
  const left = list[IOS_PENDING_MAX]
  return left ? left.fireAt - 1 : now + WEEK_MS
}

/** The most withdrawals handed over at once (the contract's maxItems). */
const WITHDRAW_MAX = 500

/**
 * The reminders whose notifications a completion made out of date (ios-withdraw-reminders
 * D2, D3): each time reminder on a task completed in the last 7 days, or on the series of an
 * occurrence completed then; newest completion first, at most 500. The shell removes a
 * notification only when it fired at or before `before`. A phone that had not synced may show
 * a reminder after its task was completed, so `before` is not the completion alone
 * (android-withdraw-without-push D5): now for a completed task, whose every reminder is over;
 * for a series, up to the firing its reminder stands on now, so the next occurrence's
 * notification stays. A skipped occurrence is no completion.
 */
export function shellWithdrawals(reminders: readonly Reminder[], tasks: readonly Task[], now: number): ShellReminderWithdrawal[] {
  const done = new Map<string, number>()
  for (const task of tasks) {
    const at = task.completed_at
    if (at == null || at < now - WEEK_MS || task.deleted_at || task.skipped) continue
    for (const id of task.series_id ? [task.id, task.series_id] : [task.id]) {
      if ((done.get(id) ?? 0) < at) done.set(id, at)
    }
  }
  if (!done.size) return []
  const over = new Set(tasks.filter((task) => task.completed_at != null).map((task) => task.id))
  const out: { id: string; before: number; at: number }[] = []
  for (const r of reminders) {
    const at = done.get(r.task_id)
    if (at === undefined || r.deleted_at || r.kind === 'arrive' || r.kind === 'leave') continue
    // A minute less: the phone and a push may name the same firing a little differently.
    const before = over.has(r.task_id) ? now : Math.max(at, Math.min(now, (r.fire_at ?? 0) - 60_000))
    out.push({ id: r.id, before, at })
  }
  out.sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return out.slice(0, WITHDRAW_MAX).map(({ id, before }) => ({ id, before }))
}

const NO_PROGRESS: ReadonlyMap<string, Progress> = new Map()

/**
 * A row's details (widget-rows-like-app D1): the deadline as stored and the subtasks done of
 * all (lib/subtasks progressMap, as the app's rows count them), each only when set. The shells
 * write them as the app's row does, so the countdown follows the day without a publication.
 */
function widgetDetails(task: Task, progress: ReadonlyMap<string, Progress>): ShellWidgetDetails {
  const sub = progress.get(task.id)
  return {
    ...(task.deadline ? { deadline: task.deadline } : {}),
    ...(sub && sub.total > 0 ? { subtasks: { done: sub.done, total: sub.total } } : {}),
  }
}

function rowOverdue(task: Task, date: string | undefined, today: string): boolean {
  // A habit's date names an occurrence. A missed day never becomes overdue.
  return !!date && date < today && !neverLate(task)
}

/**
 * The widgets' Today list: titles, times, the project's name and an overdue task's
 * date only while the account is readable on this device, counts otherwise.
 * `actions` tells the shell what it may ask of this web app (android-widget-list D3):
 * `complete`, the widget's completion circle (`/?complete=<id>` in a background run), and
 * `complete-on`, a tick naming its occurrence (`<id>@<due>`, android-upcoming-calendar-widgets
 * D6); `due` is a row's due date, the occurrence the widget names. `progress`: every parent's
 * subtasks, for the rows' details (widget-rows-like-app D1).
 */
export function shellWidget(tasks: readonly Task[], today: string, now: number, locked: boolean, me?: string | null, projects: readonly WidgetProject[] = [], progress: ReadonlyMap<string, Progress> = NO_PROGRESS, picked: readonly Task[] = []): ShellWidgetData {
  // The saved view Today also shows (today-also-shows) leads, as on the page.
  const list = withPicked(todayList(tasks.filter((task) => !task.deleted_at && !task.completed_at), today, me), picked)
  const names = new Map(projects.map((p) => [p.id, p.name]))
  const colours = projectColours(projects)
  const rows = list.slice(0, WIDGET_MAX).map((task) => {
    const due = localDueOf(task.due)
    const overdue = rowOverdue(task, due?.date, today)
    const project = task.project_id ? names.get(task.project_id) : undefined
    const projectColor = project && task.project_id ? colours.get(task.project_id) : undefined
    return {
      id: task.id,
      ...(locked ? {} : { title: task.title }),
      ...(due?.time && !locked ? { time: due.time } : {}),
      ...(overdue && due && !locked ? { date: due.date } : {}),
      ...(due && !locked ? { due: due.date } : {}),
      ...(project && !locked ? { project } : {}),
      ...(projectColor && !locked ? { projectColor } : {}),
      ...(locked ? {} : widgetDetails(task, progress)),
      priority: task.priority,
      overdue,
    }
  })
  return { updatedAt: now, locked, count: list.length, overdue: rows.filter((r) => r.overdue).length, tasks: locked ? [] : rows, actions: ['complete', 'complete-on', 'tomorrow', 'habit-check'], snoozeUntil: true }
}

/** A project as the widgets' rows name it: its name and, when the widget can draw it, its colour (iphone-widgets-glance D1). */
type WidgetProject = Pick<Project, 'id' | 'name'> & { color?: string }

/** The projects' colours as `#RRGGBB`, by id; a project without one the widget can draw is left out. */
function projectColours(projects: readonly WidgetProject[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const p of projects) {
    const colour = widgetColour(p.color)
    if (colour) out.set(p.id, colour)
  }
  return out
}

/**
 * The tasks every widget starts from (android-upcoming-calendar-widgets D2), as the app's
 * own lists: open, not deleted, not kept (keep-open-subtasks D3), outside archived and
 * trashed projects, no graduated habit and no avoidance habit (habit-avoidance: an
 * avoidance habit's due date is its first-day anchor, never a next occurrence to do,
 * so it would otherwise read as overdue in the Today widget). `tasks` must be every
 * stored row (a kept task's ancestors decide).
 */
export function widgetTasks(tasks: readonly Task[], projects: readonly Pick<Project, 'id' | 'archived' | 'deleted_at'>[]): Task[] {
  const trashed = new Set(projects.filter((p) => p.deleted_at).map((p) => p.id))
  const open = withoutKept(tasks).filter((task) => !task.deleted_at && !task.completed_at && task.habit_mode !== 'avoid' && !(task.project_id && trashed.has(task.project_id)))
  return withoutArchived(open, projects)
}

/**
 * calendar-widget-titles D1: the completed tasks the Calendar widget may show, as Month
 * shows them with Show completed on: not deleted, not skipped, outside archived and trashed
 * projects. The widget hides them unless its own Show completed is on.
 */
export function widgetCompleted(tasks: readonly Task[], projects: readonly Pick<Project, 'id' | 'archived' | 'deleted_at'>[]): Task[] {
  const trashed = new Set(projects.filter((p) => p.deleted_at).map((p) => p.id))
  const done = tasks.filter((task) => !task.deleted_at && !!task.completed_at && !(task.skipped ?? false) && !(task.project_id && trashed.has(task.project_id)))
  return withoutArchived(done, projects)
}

/**
 * Upcoming's own options, as the account and this device chose them in the app, for the
 * Upcoming widget (upcoming-widget-options D1, D2). Each absent reads as the app's default.
 */
export interface UpcomingWidgetOptions {
  /** Start with Today (upcoming-start-with-today D1): Today's tasks lead, listed under today. */
  withToday?: boolean
  /** The account lists tasks assigned to others in the personal lists (today_assignees "all"). */
  othersShown?: boolean
  /** Upcoming's Display options order a day from Tomorrow on, Today's its Today tasks (builtin-view-options D4). */
  display?: ListDisplay
  todayDisplay?: ListDisplay
  /** The day order Today and Upcoming share (day-manual-order D1), as orderRank reads user_prefs today_manual_order. */
  manualOrder?: ReadonlyMap<string, number>
  /** The account's day parts (day-parts D3): a day's Due date and Manual orders go by part. */
  dayParts?: boolean
  /** Waiting on another task (task-dependencies D7): last among Today's tasks, as the app's Blocked group. */
  blocked?: { has(id: string): boolean }
  /** Show repeating occurrences (series-occurrences D4): the projected dates of the days after today, read-only. */
  projections?: readonly Projection[]
}

/**
 * The Upcoming widget's rows (android-upcoming-calendar-widgets D1, upcoming-widget-options):
 * the app's Upcoming by day, each row with the day it is listed under, as its own options lay it
 * out: Start with Today leads with Today's tasks under today (Earlier first, Blocked last), each day
 * in the order its Display options choose, tasks assigned to others while the account lists them,
 * and with Show repeating occurrences each day's projected dates after its tasks, marked
 * `projected` and outside `count`. At most 50 rows. Titles, times and projects only while
 * readable; locked, the count alone. `progress` as shellWidget's.
 */
export function shellUpcoming(tasks: readonly Task[], today: string, locked: boolean, me?: string | null, projects: readonly WidgetProject[] = [], progress: ReadonlyMap<string, Progress> = NO_PROGRESS, opts: UpcomingWidgetOptions = {}): NonNullable<ShellWidgetData['upcoming']> {
  const viewer = opts.othersShown ? null : me
  const open = tasks.filter((task) => !task.deleted_at && !task.completed_at)
  const days = groupUpcoming(upcomingList(open, today, viewer), today)
  const ctx = { projects: projects as Project[], dayParts: !!opts.dayParts }
  const ahead = upcomingDayOrder(ctx, opts.display, opts.manualOrder)
  const listed = days.flatMap((d) => (ahead ? [...d.tasks].sort(ahead) : d.tasks).map((task) => ({ task, date: d.date })))
  const lead = opts.withToday ? todayLead(todayList(open, today, viewer), today, ctx, opts).map((task) => ({ task, date: today })) : []
  const all = [...lead, ...listed]
  if (locked) return { count: all.length, tasks: [] }
  const names = new Map(projects.map((p) => [p.id, p.name]))
  const colours = projectColours(projects)
  const rows: ShellWidgetUpcomingRow[] = all.map(({ task, date }) => {
    const due = localDueOf(task.due)
    const project = task.project_id ? names.get(task.project_id) : undefined
    const projectColor = project && task.project_id ? colours.get(task.project_id) : undefined
    return {
      id: task.id,
      title: task.title,
      date,
      // A time belongs to the day it is due on (a span is listed under its first day).
      ...(due?.time && due.date === date ? { time: due.time } : {}),
      ...(due ? { due: due.date } : {}),
      ...(project ? { project } : {}),
      ...(projectColor ? { projectColor } : {}),
      ...widgetDetails(task, progress),
      priority: task.priority,
    }
  })
  return { count: all.length, tasks: withProjections(rows, opts.projections ?? [], names).slice(0, WIDGET_MAX) }
}

/**
 * Upcoming's Today tasks (upcoming-start-with-today D2) in the order of Today's groups there:
 * Earlier, the day (by part while day parts are on), This Evening, then Blocked, each in Today's
 * chosen order; Earlier and Blocked keep Today's default under Manual order (day-manual-order D1).
 */
function todayLead(list: readonly Task[], today: string, ctx: DayOrderInput, opts: UpcomingWidgetOptions): Task[] {
  const d = opts.todayDisplay
  const order = dayOrder(ctx, d, opts.manualOrder ?? new Map())
  const outer = d?.sortBy === 'position' ? dayOrder(ctx, undefined) : order
  const sort = (xs: Task[], by: typeof order) => (by ? [...xs].sort(by) : xs)
  const g = groupToday(list, today, opts.blocked, !!opts.dayParts)
  return [...sort(g.overdue, outer), ...sort(g.day, order), ...sort(g.morning, order), ...sort(g.afternoon, order), ...sort(g.evening, order), ...sort(g.blocked, outer)]
}

/**
 * Each day's projected dates after its tasks, a day with projections only in its place by date
 * (series-occurrences D4). A projected row names the series' task and its own date as `due`, so a
 * shell that does not know `projected` and ticks it completes nothing (applyWidgetComplete).
 */
function withProjections(rows: ShellWidgetUpcomingRow[], projections: readonly Projection[], names: ReadonlyMap<string, string>): ShellWidgetUpcomingRow[] {
  if (!projections.length) return rows
  const byDate = projectionsByDate(projections)
  const out: ShellWidgetUpcomingRow[] = []
  const flush = (date: string) => {
    for (const pr of byDate.get(date) ?? []) {
      const project = pr.project_id ? names.get(pr.project_id) : undefined
      out.push({ id: pr.seriesId, title: pr.title, date: pr.date, ...(pr.time ? { time: pr.time } : {}), due: pr.date, ...(project ? { project } : {}), priority: pr.priority, projected: true })
    }
    byDate.delete(date)
  }
  for (let i = 0; i < rows.length; i++) {
    const date = rows[i].date
    // Projection-only days before this one, then this day's rows, then its projections.
    for (const d of [...byDate.keys()].sort()) if (d < date) flush(d)
    out.push(rows[i])
    if (rows[i + 1]?.date !== date) flush(date)
  }
  for (const d of [...byDate.keys()].sort()) flush(d)
  return out
}

/**
 * The Inbox widget's rows (inbox-widget D1): the app's Inbox (open tasks without a project
 * or a schedule, and no placed parent), in the order its Display options choose, each subtask
 * after its parent, at most 50, of the current workspace only, as the app's Inbox (workspaces).
 * `tasks` are the widget's tasks (widgetTasks), `all` every stored row (a subtask's parents
 * decide). With `opts.workspaces` and every project row, the tasks the app holds for the
 * current workspace (taskSnapshot deriveSets: visible, not kept, this workspace) pick the
 * list and are what the urgency order scores: `opts.scoreOf` makes the scorer from them
 * (inboxUrgency), and each top-level task is scored once. Without it that order reads as due
 * date. Titles and details (`opts.progress`, as shellWidget's) only while readable; locked, the count alone.
 */
export function shellInbox(tasks: readonly Task[], all: readonly Task[], locked: boolean, opts: {
  display?: Pick<ListDisplay, 'sortBy' | 'sortDir'>
  scoreOf?: (pool: readonly Task[]) => (task: Task) => number | null
  workspaces?: WorkspaceState
  projects?: readonly Project[]
  progress?: ReadonlyMap<string, Progress>
} = {}): NonNullable<ShellWidgetData['inbox']> {
  const { display = defaultListDisplay('inbox'), scoreOf, workspaces } = opts
  const pool = workspaces ? deriveSets(byIdOrder(all), opts.projects ?? [], workspaces).here : all
  const here = workspaces && new Set(pool.map((task) => task.id))
  const roots = buildTaskTree(inboxTasks(here ? tasks.filter((task) => here.has(task.id)) : tasks, all)).roots
  // Order by Position, ascending, is the tree's own order (listGroups displayOrder).
  let order: ((a: Task, b: Task) => number) | null = null
  if (!(display.sortBy === 'position' && display.sortDir === 'asc')) {
    let score: ((task: Task) => number | null) | undefined
    if (display.sortBy === 'urgency' && scoreOf) {
      // Once per task, not per comparison (app/useUrgency urgencyOf caches the same way).
      const of = scoreOf(pool)
      const scores = new Map(roots.map((n) => [n.id, of(n.item)]))
      score = (task) => scores.get(task.id) ?? null
    }
    order = compareTasks(display.sortBy, display.sortDir, score ? { projects: [], score } : undefined)
  }
  const sorted = order ? [...roots].sort((a, b) => order(a.item, b.item)) : roots
  const list = flattenTree(sorted).map((n) => n.item)
  if (locked) return { count: list.length, tasks: [] }
  return { count: list.length, tasks: list.slice(0, WIDGET_MAX).map((task) => ({ id: task.id, title: task.title, ...widgetDetails(task, opts.progress ?? NO_PROGRESS), priority: task.priority })) }
}

/** The Project widget's projects and rows per project (android-project-widget D1). */
const PROJECT_MAX = 50
const PROJECT_ROWS = 20
const WORKSPACE_MAX = 50
const LABEL_MAX = 200
const HABIT_MAX = 50

/**
 * The Project widget's projects (android-project-widget D1): the ones the sidebar shows (neither
 * archived nor trashed), of every workspace, in its order, at most 50; each with its count of
 * open tasks and its first 20, in the order the project's Display options choose (`displays`, by
 * project id; Position by default, the task tree's own order; GitHub issue #3230), each subtask
 * after its parent. `tasks` are the widget's tasks (widgetTasks). Names and rows only while
 * readable; locked, the counts alone. Quick add presets use the workspace ID when readable.
 */
export function shellProjects(tasks: readonly Task[], projects: readonly (Pick<Project, 'id' | 'name' | 'parent_id' | 'position' | 'archived' | 'deleted_at'> & { workspace_id?: string | null })[], locked: boolean, progress: ReadonlyMap<string, Progress> = NO_PROGRESS, displays: ReadonlyMap<string, Pick<ListDisplay, 'sortBy' | 'sortDir'>> = new Map(), workspaces?: WorkspaceState, today?: string): NonNullable<ShellWidgetData['projects']> {
  const shown = flattenTree(buildTree(projects.filter((p) => !p.archived && !p.deleted_at)).roots).slice(0, PROJECT_MAX).map((n) => n.item)
  const partition = !locked && workspaces && workspaces.list.length > 0 ? new Partition(workspaces.defaultId, workspaces.list.map((w) => w.id), projects) : null
  const byProject = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!task.project_id) continue
    const list = byProject.get(task.project_id)
    if (list) list.push(task)
    else byProject.set(task.project_id, [task])
  }
  return shown.map((p) => {
    const roots = buildTaskTree(byProject.get(p.id) ?? []).roots
    const display = displays.get(p.id)
    // Position, ascending, is the tree's own order (listGroups displayOrder); Urgency has no scorer here and reads as due date.
    const order = display && !(display.sortBy === 'position' && display.sortDir === 'asc') ? compareTasks(display.sortBy, display.sortDir) : null
    const list = flattenTree(order ? [...roots].sort((a, b) => order(a.item, b.item)) : roots).map((n) => n.item)
    if (locked) return { id: p.id, count: list.length, tasks: [] }
    const workspaceId = partition ? partition.project(p.id) : undefined
    return {
      id: p.id,
      name: p.name,
      ...(workspaceId ? { workspaceId } : {}),
      count: list.length,
      tasks: list.slice(0, PROJECT_ROWS).map((task) => {
        const due = localDueOf(task.due)
        return {
          id: task.id,
          title: task.title,
          ...(due ? { due: due.date } : {}),
          ...(today ? { overdue: rowOverdue(task, due?.date, today) } : {}),
          ...(due?.time ? { time: due.time } : {}),
          ...widgetDetails(task, progress),
          priority: task.priority,
        }
      }),
    }
  })
}

/**
 * The saved list views the Project widget may show instead of a project (widget-saved-view,
 * GitHub issue #3272): in the sidebar's order, each view's open tasks in its own order and
 * grouping, flattened, with the same rows as a project. Locked: id and count only.
 */
export function shellViews(tasks: readonly Task[], views: readonly View[], ctx: Pick<ViewContext, 'today' | 'labels' | 'projects' | 'me' | 'workspaces' | 'workspaceOf'>, locked: boolean, progress: ReadonlyMap<string, Progress> = NO_PROGRESS, markOverdue = false): NonNullable<ShellWidgetData['views']> {
  const out: NonNullable<ShellWidgetData['views']> = []
  const projectName = new Map(ctx.projects.filter((p) => !p.deleted_at).map((p) => [p.id, p.name]))
  for (const view of activeViews([...views])) {
    if (isDashboard(view)) continue
    const r = runView(view, { ...ctx, tasks, me: ctx.me ?? null })
    if (!r.ok) continue
    const list = r.groups.flatMap((g) => g.tasks).filter((task) => !task.completed_at)
    if (locked) out.push({ id: view.id, count: list.length, tasks: [] })
    else {
      out.push({
        id: view.id, name: view.name, count: list.length,
        tasks: list.slice(0, PROJECT_ROWS).map((task) => {
          const due = localDueOf(task.due)
          // A view mixes projects, so each row names its own (widget-view-project, #3586).
          const project = task.project_id ? projectName.get(task.project_id) : undefined
          return {
            id: task.id,
            title: task.title,
            ...(project ? { project } : {}),
            ...(due ? { due: due.date } : {}),
            ...(markOverdue ? { overdue: rowOverdue(task, due?.date, ctx.today) } : {}),
            ...(due?.time ? { time: due.time } : {}),
            ...widgetDetails(task, progress),
            priority: task.priority,
          }
        }),
      })
    }
    if (out.length === PROJECT_MAX) break
  }
  return out
}

/**
 * The account's workspaces for Quick add presets (android-quick-add-presets D1): sorted
 * as the workspace switcher lists them (default first, then by name), at most 50.
 * Locked: ids only, no names.
 */
export function shellWorkspaces(workspaces: readonly Workspace[], locked: boolean): NonNullable<ShellWidgetData['workspaces']> {
  return sortWorkspaces(workspaces).slice(0, WORKSPACE_MAX).map((w) => (
    locked ? { id: w.id } : { id: w.id, name: w.name, ...(w.default ? { default: true } : {}) }
  ))
}

/**
 * Live labels across workspaces for Quick add presets (android-quick-add-presets D1):
 * sorted by name, at most 200. Locked: ids only, no names.
 */
export function shellLabels(labels: readonly Label[], locked: boolean, workspaces?: WorkspaceState): NonNullable<ShellWidgetData['labels']> {
  const partition = !locked && workspaces && workspaces.list.length > 0 ? new Partition(workspaces.defaultId, workspaces.list.map((w) => w.id)) : null
  return labels
    .filter((l) => !l.deleted_at)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .slice(0, LABEL_MAX)
    .map((l) => {
      if (locked) return { id: l.id }
      const workspaceId = partition ? partition.own(l.workspace_id) : undefined
      return { id: l.id, name: l.name, ...(workspaceId ? { workspaceId } : {}) }
    })
}

/**
 * Active, ungraduated habits for the Habit widget (android-habit-widget D1):
 * each habit's current check state, current streak, target/amount progress and
 * 28-day history (oldest first), at most 50. Locked: id, checked and streak only.
 */
export function shellHabitHistory(allTasks: readonly Task[], tallies: readonly HabitTally[], today: string, locked: boolean, weekStart = 1): NonNullable<ShellWidgetData['habitHistory']> {
  const active = checkableHabits(allTasks)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .slice(0, HABIT_MAX)
  if (!active.length) return []
  const rowsOf = habitRowsOf(allTasks)
  const opts: HabitOptions = { tallies, weekStart }
  const from = addDaysISO(today, -27)
  return active.map((habit) => {
    const rows = rowsOf(habit)
    const stats = habitStats(habit, rows, today, opts)
    const days = habitDays(habit, rows, from, today, today, opts)
    const todayCell = days.at(-1)
    const cycle = habitCheckCycle(habit, rows, today, weekStart, stats)
    const checked = !!cycle.checkedOn || todayCell?.state === 'done' || todayCell?.state === 'tiny'
    const streak = stats?.current ?? 0
    if (locked) return { id: habit.id, checked, streak }
    const goal = habitGoal(habit)
    const state: 'kept' | 'due' | 'later' = checked ? 'kept' : (!habit.due || habit.due.date <= today || goal > 0 ? 'due' : 'later')
    return {
      id: habit.id,
      title: habit.title,
      ...cycle,
      checked,
      state,
      streak,
      ...(stats?.best ? { best: stats.best } : {}),
      ...(goal > 0 ? {
        amount: stats?.amount ?? 0,
        goal,
        step: habitStep(habit),
        nextAmount: (stats?.amount ?? 0) + habitStep(habit),
        ...(habit.habit_unit ? { unit: habit.habit_unit.slice(0, 40) } : {}),
      } : {}),
      ...(stats?.target && stats.period ? { target: stats.target, period: stats.period, kept: stats.kept } : {}),
      ...(habit.habit_color ? { color: habit.habit_color.slice(0, 40) } : {}),
      days: days.map((d) => ({ day: d.date, state: d.state === 'slipped' ? 'blank' : d.state })),
    }
  })
}

/** The rows sorted by id, as the store returns them (deriveSets looks parents up by id); a copy only when they are not. */
function byIdOrder(rows: readonly Task[]): readonly Task[] {
  for (let i = 1; i < rows.length; i++) if (rows[i - 1].id > rows[i].id) return [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return rows
}

/**
 * The urgency order's score for the Inbox widget (urgency-sort D2, as app/useUrgency's
 * urgencyOf) over `pool`, the tasks the app holds for the current workspace: due, deadline,
 * priority, blocking, age and deferral. A running timer's bonus is left out: the publisher
 * does not follow time entries. `blockedMap`, not the app's shared liveBlocked memory.
 */
export function inboxUrgency(pool: readonly Task[], today: string, zone: string, dayStart: number): (task: Task) => number | null {
  const blocks = blocksCount(pool)
  const blocked = blockedMap(pool)
  return (task) => urgency(task, { today, zone, dayStart, blocks: blocks.get(task.id) ?? 0, blocked: blocked.has(task.id), timer: false })?.score ?? null
}

/** The months the Calendar widget can show: this one and the next five (android-upcoming-calendar-widgets D4). */
const CALENDAR_MONTHS = 6

/** The first day of the month `months` after the month of `iso`. */
function monthStart(iso: string, months: number): string {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + months, 1))
  return d.toISOString().slice(0, 10)
}

/**
 * The Calendar widget's days (android-upcoming-calendar-widgets D1): per date of the
 * widget's six grids (the first week of this month's grid to the last of the fifth
 * month's after it), the open tasks Month draws on it by their due as viewed here, a span
 * on each of its days. A repeating task marks its next date only, not the projected
 * occurrences Month adds. Days without tasks are left out. Locked: no days, only how to
 * draw and open them.
 */
export function shellCalendar(tasks: readonly Task[], projects: readonly Pick<Project, 'id' | 'archived'>[], today: string, locked: boolean, weekStart: number, dayView: boolean, completed: readonly Task[] = []): NonNullable<ShellWidgetData['calendar']> {
  if (locked) return { weekStart, dayView }
  const from = monthGrid(monthStart(today, 0), weekStart)[0][0]
  const to = monthGrid(monthStart(today, CALENDAR_MONTHS - 1), weekStart)[5][6]
  const counts = new Map<string, number>()
  const add = (date: string) => { if (date >= from && date <= to) counts.set(date, (counts.get(date) ?? 0) + 1) }
  for (const task of calendarTasks(tasks, projects, from, to)) {
    const span = spanOf(task)
    const clip = span && spanClip(span, from, to)
    if (clip) for (let d = clip.first; d <= clip.last; d = addDaysISO(d, 1)) add(d)
    else { const due = viewedTask(task).due; if (due) add(due.date) }
  }
  const days: Record<string, number> = {}
  for (const date of [...counts.keys()].sort()) days[date] = counts.get(date)!
  return { weekStart, dayView, days, ...calendarTitles(tasks, projects, completed, today, weekStart) }
}

/** The days the Calendar widget shows titles for: this month's grid and next month's (calendar-widget-titles D2). */
const TITLE_MONTHS = 2
/** Titles per day: what a cell of the smallest widget shows, with "+N" for the rest. */
const TITLES_PER_DAY = 3

/** A project's colour as `#RRGGBB`, or undefined for none or one the widget cannot draw. */
function widgetColour(color: string | undefined): string | undefined {
  if (!color) return undefined
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toUpperCase()
  if (/^#[0-9a-f]{3}$/i.test(color)) return ('#' + [...color.slice(1)].map((c) => c + c).join('')).toUpperCase()
  return undefined
}

/**
 * calendar-widget-titles D1: per date of this month's and next month's grids, the first
 * open tasks on it (timed ones first by time, then by priority, then by title), then the
 * day's completed ones, at most three in all; and per date up to today, how many completed
 * tasks Month shows there with Show completed on. A span lists its task on each of its days.
 */
function calendarTitles(open: readonly Task[], projects: readonly Pick<Project, 'id' | 'archived'>[], completed: readonly Task[], today: string, weekStart: number): Pick<NonNullable<ShellWidgetData['calendar']>, 'items' | 'done'> {
  const from = monthGrid(monthStart(today, 0), weekStart)[0][0]
  const to = monthGrid(monthStart(today, TITLE_MONTHS - 1), weekStart)[5][6]
  const colours = new Map((projects as readonly Pick<Project, 'id' | 'archived' | 'color'>[]).map((p) => [p.id, widgetColour(p.color)]))
  const byDay = (list: readonly Task[], last: string) => {
    const map = new Map<string, Task[]>()
    for (const task of list) {
      const span = spanOf(task)
      const clip = span && spanClip(span, from, last)
      const put = (date: string) => { if (date >= from && date <= last) map.set(date, [...(map.get(date) ?? []), task]) }
      if (clip) for (let d = clip.first; d <= clip.last; d = addDaysISO(d, 1)) put(d)
      else { const due = viewedTask(task).due; if (due) put(due.date) }
    }
    return map
  }
  const order = (a: Task, b: Task) => {
    const ta = viewedTask(a).due?.time, tb = viewedTask(b).due?.time
    if (ta && tb && ta !== tb) return ta < tb ? -1 : 1
    if (!!ta !== !!tb) return ta ? -1 : 1
    if (a.priority !== b.priority) return (a.priority || 9) - (b.priority || 9)
    return a.title.localeCompare(b.title)
  }
  const item = (task: Task, done: boolean) => {
    const color = task.project_id ? colours.get(task.project_id) : undefined
    return { id: task.id, title: task.title.slice(0, 200), ...(color ? { color } : {}), ...(done ? { done: true as const } : {}) }
  }
  const openDays = byDay(calendarTasks(open, projects, from, to), to)
  const doneDays = byDay(calendarTasks(completed, projects, from, today < to ? today : to, true), today < to ? today : to)
  const items: NonNullable<NonNullable<ShellWidgetData['calendar']>['items']> = {}
  const done: Record<string, number> = {}
  for (const date of [...new Set([...openDays.keys(), ...doneDays.keys()])].sort()) {
    const o = [...(openDays.get(date) ?? [])].sort(order).slice(0, TITLES_PER_DAY).map((t) => item(t, false))
    const d = [...(doneDays.get(date) ?? [])].sort(order)
    if (d.length) done[date] = d.length
    const row = [...o, ...d.slice(0, TITLES_PER_DAY - o.length).map((t) => item(t, true))]
    if (row.length) items[date] = row
  }
  return { items, done }
}

/**
 * The Completed widget's numbers (completed-widget D1): today's completions and, while
 * the account is readable, the last 7 days', from the Statistics count itself, so the
 * widget and the Stats screen never disagree. Locked: today's count only (D1).
 */
export function shellCompleted(tasks: readonly Task[], projects: readonly StatProject[], memberships: readonly Pick<Membership, 'projectId'>[], me: string | null, today: string, locked: boolean): NonNullable<ShellWidgetData['completed']> {
  const stats = compute({ tasks, projects, shared: sharedIds(memberships), me, today }, { start: addDaysISO(today, -6), end: today })
  const days = stats.perDay.map((d) => ({ day: d.date, done: d.count }))
  return locked ? { today: days[days.length - 1].done } : { today: days[days.length - 1].done, days }
}

/**
 * Whether the shell's notifications carry task titles on this device. On until the
 * user turns it off (shell-reminders-on D1); a browser's web push reads the same key
 * with its own default of off (lib/push.ts).
 */
export async function shellTitlesEnabled(): Promise<boolean> {
  return getMeta<boolean>(META_INCLUDE, true)
}

const META_ON_TIME = 'shellOnTime'

/** Whether this Android device arms every reminder as an alarm clock (android-reminders-alarm-clock); off by default. */
export async function shellOnTimeEnabled(): Promise<boolean> {
  return getMeta<boolean>(META_ON_TIME, false)
}

/** Sets Ring on time on this device and hands the schedule over again. */
export async function setShellOnTime(on: boolean): Promise<void> {
  await setMeta(META_ON_TIME, on)
  await publishReminders()
}

/** Sets whether notifications carry task titles; the publisher re-sends the schedule. */
export async function setShellTitles(on: boolean): Promise<void> {
  await setMeta(META_INCLUDE, on)
  // A push subscription carries the option too (shell-push D6).
  if (has('push')) void import('./shellPush').then((m) => m.syncShellPush()).catch(() => undefined)
  if (has('apple-push')) void import('./applePush').then((m) => m.syncApplePush()).catch(() => undefined)
}

/** Whether the device's notifications go through the shell: on until the user turns it off (shell-reminders-on D1). */
export async function shellNotificationsEnabled(): Promise<boolean> {
  return getMeta<boolean>(META_SHELL_NOTIFICATIONS, true)
}

/** True the first time this device asks: the exact-alarm notice is said once (shell-reminders-on D3). */
export async function takeExactNotice(): Promise<boolean> {
  if (await getMeta<boolean>(META_EXACT_NOTICED, false)) return false
  await setMeta(META_EXACT_NOTICED, true)
  return true
}

/** Turns the device's notifications off because the permission was refused, not by the user; a later grant turns them back on (recheckShellNotifications). */
async function autoOffShellNotifications(): Promise<void> {
  await setMeta(META_SHELL_NOTIFICATIONS, false)
  await setMeta(META_SHELL_NOTIF_AUTO_OFF, true)
}

/** Turns the shell's notifications on or off; returns the permission the shell reports (null without a shell). */
export async function setShellNotifications(on: boolean): Promise<ShellPermission | null> {
  if (!has('reminders')) return null
  await setMeta(META_SHELL_NOTIFICATIONS, on)
  // The user is choosing: clear the automatic-off mark so this stands until they change it.
  await setMeta(META_SHELL_NOTIF_AUTO_OFF, false)
  if (!on) {
    // Push delivery goes with the device's notifications (shell-push D6).
    if (has('push')) await import('./shellPush').then((m) => m.disableShellPush()).catch(() => undefined)
    if (has('apple-push')) await import('./applePush').then((m) => m.disableApplePush()).catch(() => undefined)
    await scheduleReminders([])
    return 'granted'
  }
  const permission = await publishReminders()
  if (permission === 'denied') await autoOffShellNotifications()
  return permission
}

/**
 * On resume: if the switch was turned off automatically on a refused permission (not by
 * the user) and the permission has since been granted in the system settings, turn it
 * back on. The shell reports the current permission on every schedule, so re-publishing
 * with the switch on settles it — a grant keeps it on and clears the mark, a refusal
 * turns it off again and keeps the mark for next time. Without this, reminders stay
 * in-app forever after the user allows notifications in the system settings.
 */
export async function recheckShellNotifications(): Promise<void> {
  if (!has('reminders')) return
  if (!(await getMeta<boolean>(META_SHELL_NOTIF_AUTO_OFF, false))) return
  await setMeta(META_SHELL_NOTIFICATIONS, true)
  const permission = await publishReminders()
  if (permission === 'denied') await autoOffShellNotifications()
  else if (permission != null) await setMeta(META_SHELL_NOTIF_AUTO_OFF, false)
}

/**
 * Computes and hands over the schedule now; empty when off, locked or signed out.
 * What the shell answers counts only when a person could have been asked
 * (shell-reminders-on D2): the visible app, handed at least one reminder. Then a
 * refusal turns the setting off, and refused exact alarms are announced.
 */
export async function publishReminders(now = Date.now()): Promise<ShellPermission | null> {
  const enc = encryptionSnapshot()
  const on = await shellNotificationsEnabled()
  if (!on || (enc.enabled && !enc.unlocked)) {
    if (has('apple-push')) void import('./applePush').then((m) => m.syncApplePush()).catch(() => undefined)
    return scheduleReminders([])
  }
  // Read before the rows: what syncs in between counts as not yet on the phone (ios-push-relay D8).
  const cursor = await getMeta<number>('cursor', 0)
  const [reminders, tasks, projects, titles, prefs] = await Promise.all([db.reminders.toArray(), db.tasks.toArray(), db.projects.toArray(), shellTitlesEnabled(), db.userPrefs.get('me')])
  // A kept subtask, or one under a task in the Trash, fires no reminder (keep-open-subtasks D3, subtask-reminders-follow-parent D5).
  const onTime = shell()?.platform === 'android' && await shellOnTimeEnabled()
  const list = shellReminders(reminders, withoutWaiting(tasks), now, { titles, encrypted: enc.enabled, away: prefs?.away, silent: !reminderSoundOn(prefs), onTime }, projects)
  const permission = await scheduleReminders(list)
  if (has('apple-push') && permission !== 'denied') void import('./applePush').then((m) => m.syncApplePush({ cursor, until: scheduledUntil(list, now) })).catch(() => undefined)
  // ios-withdraw-reminders D4: with every hand-over, so a completion synced in either run closes its notifications.
  if (has('withdraw-reminders')) withdrawReminders(shellWithdrawals(reminders, tasks, now))
  if (!list.length || !shellVisible()) return permission
  if (permission === 'denied') await autoOffShellNotifications()
  else if (permission === 'exact-denied' && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EXACT_ALARMS_EVENT))
  return permission
}

/**
 * Upcoming's options for its widget (upcoming-widget-options D1, D2): the account's Start with
 * Today, tasks of others, Display options, day order and day parts, and this device's Show
 * repeating occurrences, whose projections come from every stored row as the app's do.
 */
function upcomingOptions(tasks: readonly Task[], open: readonly Task[], projects: readonly Project[], prefs: UserPrefs | undefined, today: string): UpcomingWidgetOptions {
  const projections = upcomingProjections.get()
    ? projectedOccurrences(planSeries(open, projects), tasks, today, addDaysISO(today, 1), addDaysISO(today, UPCOMING_PROJECTION_DAYS), viewerZone())
    : []
  return {
    withToday: upcomingStartsWithToday(prefs),
    othersShown: othersTasksShown(prefs),
    display: listDisplayOf('upcoming', prefs),
    todayDisplay: listDisplayOf('today', prefs),
    manualOrder: orderRank(prefs?.today_manual_order),
    dayParts: dayPartsOn(prefs),
    blocked: blockedMap(tasks),
    projections,
  }
}

/** Computes and hands over the widgets' lists now: Today, Upcoming, the calendar's days, the completions and the Inbox. */
export async function publishToday(now = Date.now()): Promise<void> {
  const account = db
  const epoch = localEpoch()
  const [tasks, memberships, me, projects, workspaces, prefs, projectPrefs, views, labels, tallies, events, subs] = await Promise.all([db.tasks.toArray(), db.memberships.toArray(), currentUserId(), db.projects.toArray(), readWorkspaceState(), db.userPrefs.get('me'), db.prefs.toArray(), db.views.toArray(), db.labels.toArray(), db.habitTallies.toArray(), db.calendarEvents.toArray(), db.calendarSubscriptions.toArray()])
  // The account can sign out or lock while the widget data is being read.
  if (account !== db || epoch !== localEpoch()) return
  const enc = encryptionSnapshot()
  const today = logicalToday(undefined, now)
  const locked = enc.enabled && !enc.unlocked
  const open = widgetTasks(tasks, projects)
  const weekStart = currentDateTime().weekStart
  // A target habit whose week or month is met rests until the next one, as on Today (habit-rest-everywhere D3).
  const android = shell()?.platform === 'android'
  const habitsOn = habitsEnabled(prefs, tasks.some(isOpenHabit))
  const eventsOn = !locked && todayEventsShown(prefs)
  // The Habits and day widgets' extras load only when they have something to publish (first-load budget).
  const [habitsMod, eventsMod, hiddenEvents] = await Promise.all([
    habitsOn && !android ? import('./shellHabits') : null,
    eventsOn ? import('./shellEvents') : null,
    eventsOn ? import('./hiddenEvents').then((m) => m.readHidden()) : null,
  ])
  const current = encryptionSnapshot()
  if (account !== db || epoch !== localEpoch() || locked !== (current.enabled && !current.unlocked)) return
  const resting = habitsOn ? restingHabitIds(tasks, today, { weekStart }) : new Set<string>()
  const due = resting.size ? open.filter((task) => !resting.has(task.id)) : open
  // A tap on a calendar day opens Day only where the current workspace has Calendar on (workspace-feature-switches).
  const dayView = workspaces.list.find((w) => w.id === workspaces.current)?.features?.calendar !== false
  const inboxDisplay = listDisplayOf('inbox', prefs)
  // The rows' subtask counts, over every stored row as the app's lists count them (widget-rows-like-app D1).
  const progress = progressMap(tasks)
  const liveLabels = labels.filter((l) => !l.deleted_at)
  const liveProjects = projects.filter((p) => !p.deleted_at)
  // Ownership may come from a project or a parent outside the set the widget displays.
  const partition = new Partition(workspaces.defaultId, workspaces.list.map(w => w.id), projects, tasks)
  const workspaceOf = (task: Task) => partition.taskRow(task)
  const context = { today, labels: liveLabels, projects: liveProjects, me, workspaces: workspaces.list, workspaceOf }
  const picked = pickedForToday(prefs, views, { ...context, tasks: due })
  const inbox = { display: inboxDisplay, projects, progress, scoreOf: (pool: readonly Task[]) => inboxUrgency(pool, today, viewerZone(), currentDayStart()) }
  const workspaceLists = () => {
    // Split before limiting. A busy Home must not push Work out of its own widget.
    const hidden = new Set(readAllHidden(prefs))
    const split = (rows: readonly Task[]) => groupBy(rows, workspaceOf)
    const openBy = split(open), allBy = split(tasks), dueBy = split(due), pickedBy = split(picked)
    return workspaces.list.slice(0, PROJECT_MAX).map(w => {
      const day = shellWidget(dueBy.get(w.id) ?? [], today, now, false, me, projects, progress, pickedBy.get(w.id))
      const mail = shellInbox(openBy.get(w.id) ?? [], allBy.get(w.id) ?? [], false, inbox)
      return {
        id: w.id, name: w.name, ...(hidden.has(w.id) ? { hidden: true as const } : {}),
        today: { count: day.count, tasks: day.tasks.slice(0, PROJECT_ROWS).map(({ date: _date, ...row }) => row) },
        inbox: { count: mail.count, tasks: mail.tasks.slice(0, PROJECT_ROWS) },
      }
    })
  }
  const scopedLists = has('workspace-lists')
  publishWidget({
    ...shellWidget(due, today, now, locked, me, projects, progress, picked),
    ...(!locked && scopedLists && workspaces.list.length ? { workspaceLists: workspaceLists() } : {}),
    // The logical day (Settings → Date and time, a day that starts after midnight), so the widgets' "today" is the app's.
    today,
    dayStart: currentDayStart(),
    completed: shellCompleted(tasks, projects, memberships, me, today, locked),
    upcoming: shellUpcoming(due, today, locked, me, projects, progress, upcomingOptions(tasks, due, projects, prefs, today)),
    calendar: shellCalendar(open, projects, today, locked, weekStart, dayView, widgetCompleted(tasks, projects)),
    // The current workspace's Inbox (workspaces: the Inbox is per workspace), in its own order
    // (Display options, user_prefs inbox_sort_by and inbox_sort_dir).
    inbox: shellInbox(open, tasks, locked, { ...inbox, workspaces }),
    // The Project widget's projects (android-project-widget D1), of every workspace.
    // Each in its project's own order (Display options, project_prefs sort_by and sort_dir).
    projects: shellProjects(open, projects, locked, progress, new Map(projectPrefs.map((row) => [row.id, listDisplayOf('project', row)])), workspaces, scopedLists ? today : undefined),
    // Saved views the Project widget may show instead (widget-saved-view).
    views: shellViews(open, views, context, locked, progress, scopedLists),
    // Quick add presets (android-quick-add-presets D1): workspaces and labels across workspaces.
    workspaces: shellWorkspaces(workspaces.list, locked),
    labels: shellLabels(labels, locked, workspaces),
    // The Habit widget's active habits and 28-day history (android-habit-widget D1).
    ...(android ? { habitHistory: shellHabitHistory(tasks, tallies, today, locked, weekStart) } : {}),
    // The icon badge (ios-app-icon-badge D1): the installed web app's count, from the same tasks
    // (the current workspace's visible open tasks), only to a shell that sets it.
    ...(has('badge') ? { badge: shellBadge(deriveSets(byIdOrder(tasks), projects, workspaces).here.filter((task) => !task.completed_at), today, me, badgeMode()) } : {}),
    // Deadlines as dates (deadline-dates D1): the shells write a row's deadline as the app's rows do. A
    // locked account publishes no rows, so not this either.
    ...(!locked && deadlineDatesOn(prefs) ? { deadlineDates: true as const } : {}),
    // Today's timed events for the day widget (iphone-widget-events D1), while Today shows them.
    ...(eventsMod && hiddenEvents ? { events: eventsMod.shellEvents(events, subs, prefs, workspaces.all ? ALL_WORKSPACES : workspaces.current, hiddenEvents, today, viewerZone()) } : {}),
    // The Habits widget (iphone-habits-widget D1), while Habits is on.
    ...(habitsMod ? { habits: habitsMod.shellHabits(tasks, projects, today, locked, prefs?.habits_manual_order, { tallies: tallies.filter((x) => !x.deleted_at), weekStart }) } : {}),
  })
}

let started = false

/** Starts the publishers when the page runs in a shell with `reminders`, `widgets`, `geofences` or `focus`; a no-op otherwise. */
export function startShellPublishers(): () => void {
  if (started || !shell() || (!has('reminders') && !has('widgets') && !has('geofences') && !has('focus'))) return () => {}
  started = true
  // The Focus session (focus-live-activity D1), from its own chunk.
  let stopFocus: (() => void) | null = null
  let stopped = false
  if (has('focus')) void import('./focus/shellPublish').then((m) => { if (!stopped) stopFocus = m.startFocusPublisher() }).catch(() => undefined)
  let timer: ReturnType<typeof setTimeout> | null = null
  const run = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      if (has('reminders')) void publishReminders().catch(() => undefined)
      if (has('widgets')) void publishToday().catch(() => undefined)
      // Location reminders (location-reminders D3): the armed regions, on every change and on the tick.
      if (has('geofences')) void publishGeofences().catch(() => undefined)
      // The quick-add notification's inline field follows encryption (android-quick-add-notification D3).
      syncQuickAddReply()
    }, DEBOUNCE_MS)
  }
  // Any change to tasks, reminders, projects (trashed or archived), places (a linked place's pin), the meta table (the switches, the titles option, the current workspace), the preferences (an away period, the first day of the week) or the workspaces (their Calendar switch).
  const sub: Subscription = liveQuery(() => Promise.all([db.tasks.count(), db.reminders.toArray(), db.tasks.toArray(), db.projects.toArray(), db.places.toArray(), db.meta.toArray(), db.userPrefs.get('me'), db.workspaces.toArray(), db.views.toArray(), db.labels.toArray(), db.habitTallies.toArray(), db.calendarEvents.toArray(), db.calendarSubscriptions.toArray()])).subscribe({ next: run, error: () => undefined })
  const offEnc = onEncryptionChange(run)
  // A new time zone changes the times written in the notifications and the widgets (reminders-follow-zone).
  const offZone = onViewerZoneChange(run)
  // The icon badge's Count is kept in this device's storage, which liveQuery does not see.
  const offBadge = has('badge') ? onBadgeModeChange(run) : () => {}
  // Upcoming's Show repeating occurrences is kept in this device's storage too (upcoming-widget-options D2).
  const offProjections = has('widgets') ? upcomingProjections.subscribe(run) : () => {}
  // The day rolls over at the logical day start even when nothing changes.
  const tick = setInterval(run, 15 * 60 * 1000)
  // On resume (the app shown again): a notification permission granted in the system
  // settings turns the device's notifications back on (shell-reminders recovery).
  const onVisible = () => { if (document.visibilityState === 'visible') void recheckShellNotifications().catch(() => undefined) }
  const canVisible = typeof document !== 'undefined' && has('reminders')
  if (canVisible) document.addEventListener('visibilitychange', onVisible)
  return () => { stopped = true; stopFocus?.(); sub.unsubscribe(); offEnc(); offZone(); offBadge(); offProjections(); clearInterval(tick); if (canVisible) document.removeEventListener('visibilitychange', onVisible); if (timer) clearTimeout(timer); started = false }
}

