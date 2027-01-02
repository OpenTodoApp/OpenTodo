// @vitest-environment happy-dom
// The Android bridge contract (OpenSpec native-shells "The bridge is optional"):
// the exact strings this web app hands the shell, built by the real builders
// (shellReminders, shellWidget, forgetShellData) from fixed rows, with what the
// shell must make of them. Written to mobile/contract/fixtures/,
// where the Kotlin unit tests (BridgeFixtureTest) parse the same files. This test
// fails when the files are out of date; `UPDATE_BRIDGE_FIXTURES=1 npx vitest run
// src/lib/shellBridge.fixture.test.ts` rewrites them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { shellGeofences } from './geofences'
import { ackCaptures, addToPhone, allowUrgentAlarms, announcePainted, appLock, backgroundDone, CLOSE_PHONE_DRAWER_EVENT, forgetShellData, onRootBack, openAlarmSettings, ROOT_BACK_EVENT, ROOT_LEFT_SWIPE_EVENT, setSystemBars, shellHaptic, shellVisible, takeOverPull, readCaptures, type OpenTodoShell, type ShellCapability, type ShellCapture, type ShellGeofencePayload, type ShellHaptic, type ShellPlace } from './shell'
import { fileChunks } from './saveFile'
import { shellUrlAction } from './shellActions'
import { parseAppleRegistration, parseAppleState, parseAppleToken } from './applePush'
import { parsePushState, parsePushSubscription, pushState, pushSubscribe, pushUnsubscribe } from './shellPush'
import { shellCalendar, shellCompleted, shellInbox, shellProjects, shellReminders, shellUpcoming, shellWidget, shellWithdrawals } from './shellPublish'
import { progressMap } from './subtasks'
import { projectedOccurrences } from './occurrences'
import { parseRoute } from '../app/router'
import { shellBadge } from './appBadge'
import { focusPayload } from './focus/shellPublish'
import { FOCUS_DEFAULTS } from './focus/prefs'
import { finish, idleState, pause, resume, start } from './focus/timer'
import { openOrigin } from './originOpen'
import vectors from '../../../internal/origin/testdata/origin_vectors.json'
import appLinkVectors from '../../../internal/origin/testdata/app_links.vectors.json'
import { openAppLink, setAppLinkSchemes, trustScheme } from './appLinks'
import type { Place, Reminder, Section, Task } from './types'
import { SCROLL_TOP_EVENT } from '../ui/scrollTop'
import { publishEncryption } from './e2ee'
import { quickAddNotificationState, setQuickAddNotification } from './shellQuickAdd'
import { CHANNEL, METHODS, validate } from '../generated/bridgeSchema'
import { shellCounts, tabCountsOf } from '../app/tabCounts'
import type { ShellChannelMessage, ShellCounts, ShellFindQuery, ShellListView, ShellQuickAddLine, ShellQuickAddPreview, ShellRoles, ShellTheme, ShellWidgetEvent, ShellWidgetHabit } from '../generated/bridge'
import { CONTRACT_VERSION } from '../generated/bridge'
import { todayView, type TodayInput } from '../app/surfaces/todayView'
import { SECTION_PAGE } from '../app/surfaces/listParts'
import { boardGroups, listView, notNative, type ListInput } from '../app/surfaces/listView'
import { quickAddPreview } from '../app/surfaces/quickAddView'
import { taskSheetView } from '../app/surfaces/taskSheetView'
import { taskPageView } from '../app/surfaces/taskPageView'
import { projectsView } from '../app/surfaces/projectsView'
import { sidebarView, type SidebarInput } from '../app/surfaces/sidebarView'
import { findTasks } from '../app/surfaces/findQuery'
import { searchView } from '../app/surfaces/searchView'
import { buildProjectTree } from './projects'
import type { Label, Project, View } from './types'
import { resolveDateTime } from './dates'
import type { ListGroup, ListRow } from './listGroups'
import css from '../index.css?raw'
import { parseRgba, toHex } from '../ui/tokens/resolve'
import { deriveTheme } from './theme/derive'
import type { ThemeDocument } from './theme/format'
import { modeTokens } from './theme/generate'
import { NATIVE_ROLES, nativeTheme, roleName } from './theme/nativeRoles'

// Vitest runs in web/ (happy-dom's URL cannot resolve file: addresses).
const dir = path.resolve(process.cwd(), '../mobile/contract/fixtures')
const update = process.env.UPDATE_BRIDGE_FIXTURES === '1'

const NOW = Date.UTC(2026, 9, 22, 12, 0)
const HOUR = 60 * 60 * 1000
const TODAY = '2026-10-22'

const task = (id: string, extra: Partial<Task> = {}): Task =>
  ({ id, title: `Task ${id}`, project_id: null, parent_id: null, due: null, priority: 4, labels: [], position: 1, created_at: 0, completed_at: null, deleted_at: null, ...extra }) as unknown as Task
const reminder = (id: string, taskId: string, fireAt: number, extra: Partial<Reminder> = {}): Reminder =>
  ({ id, task_id: taskId, kind: 'absolute', offset_minutes: null, fire_at: fireAt, delivered_at: null, dismissed_at: null, created_at: 0, deleted_at: null, ...extra }) as unknown as Reminder

const tasks = [
  // widget-rows-like-app D1: a passed deadline, two subtasks (one done), a deadline ahead.
  task('call', { title: 'Call the plumber ☎', due: { date: TODAY, time: '09:30' }, priority: 1, deadline: '2026-10-21' }),
  task('late', { title: 'Überweisung «Miete»', due: { date: '2026-10-20' }, priority: 2, project_id: 'home' }),
  task('late-1', { title: 'Find the IBAN', parent_id: 'late', completed_at: NOW - HOUR }),
  task('late-2', { title: 'Sign it', parent_id: 'late' }),
  task('plain', { title: 'Water the plants', due: { date: TODAY } }),
  task('later', { title: 'Not today', due: { date: '2026-10-25' } }),
  task('dentist', { title: 'Book the dentist', due: { date: '2026-10-23', time: '08:15' }, project_id: 'home', deadline: '2026-10-30' }),
  task('done', { title: 'Done', due: { date: TODAY }, completed_at: NOW - HOUR }),
]
// The Inbox widget (inbox-widget D1): two undated tasks without a project, one with a subtask.
const inboxed = [
  task('idea', { title: 'Idee für «Garten»', position: 2, priority: 2 }),
  task('ask', { title: 'Ask Sam about the 🚲', position: 1 }),
  task('step', { title: 'Sketch it', parent_id: 'idea', position: 1 }),
]
const reminders = [
  reminder('r-late', 'plain', NOW + 3 * HOUR),
  reminder('r-soon', 'call', NOW + HOUR),
  reminder('r-done', 'done', NOW + HOUR),
]

// Location reminders (location-reminders D3): a post office, a home linked to a
// saved place whose pin moved, a dismissed one, one on a completed task, one on a
// task without coordinates.
const place = (id: string, lat: number, lon: number): Place =>
  ({ id, name: `Place ${id}`, address: '', geo: { lat, lon }, position: 1, created_at: 0, deleted_at: null }) as unknown as Place
const placeTasks = [
  task('stamps', { title: 'Buy stamps', location: { name: 'Post office', lat: 45.4642, lon: 9.19 } }),
  task('parcel', { title: 'Take the parcel', location: { name: 'Home', lat: 1, lon: 1, place_id: 'home' } }),
  task('gym', { title: 'Book a class', completed_at: NOW - HOUR, location: { name: 'Gym', lat: 45.47, lon: 9.2 } }),
  task('bank', { title: 'Ask about the card', location: { address: 'Via Roma 1' } }),
]
const places = [place('home', 45.4781, 9.2272)]
const locationReminders = [
  reminder('g-arrive', 'stamps', 0, { kind: 'arrive', fire_at: null, radius_m: 150 }),
  reminder('g-leave', 'parcel', 0, { kind: 'leave', fire_at: null, radius_m: 300 }),
  reminder('g-dismissed', 'stamps', 0, { kind: 'leave', fire_at: null, radius_m: 150, dismissed_at: NOW - HOUR }),
  reminder('g-done', 'gym', 0, { kind: 'arrive', fire_at: null, radius_m: 500 }),
  reminder('g-nowhere', 'bank', 0, { kind: 'arrive', fire_at: null, radius_m: 150 }),
]

/** 40 armed regions, 20 in Milan and 20 in Berlin, for the shells' ranking tests. */
function twoCities() {
  const cities = [{ name: 'milan', lat: 45.4642, lon: 9.19 }, { name: 'berlin', lat: 52.52, lon: 13.405 }]
  const ts: Task[] = []
  const rs: Reminder[] = []
  for (const c of cities) {
    for (let i = 0; i < 20; i++) {
      const id = `${c.name}-${String(i).padStart(2, '0')}`
      // Spread over about 2 km, nearest first by index.
      ts.push(task(id, { title: id, location: { lat: c.lat + i * 0.001, lon: c.lon + i * 0.001 } }))
      rs.push(reminder(`r-${id}`, id, 0, { kind: i % 2 ? 'leave' : 'arrive', fire_at: null, radius_m: 150 }))
    }
  }
  const payload = shellGeofences(rs, ts, [], { titles: false, encrypted: false })
  return {
    description: 'Ranking (location-reminders D3): 40 armed regions in two cities. A shell registers the 19 nearest to its position; from either city that is the 19 of that city nearest to it, and it re-ranks after leaving the 1 km region around the position it ranked from.',
    method: 'scheduleGeofences' as const, payload: JSON.stringify(payload), now: NOW,
    expect: cities.map((c) => ({ from: { lat: c.lat, lon: c.lon }, registered: Array.from({ length: 19 }, (_, i) => `r-${c.name}-${String(i).padStart(2, '0')}`) })),
  }
}

function captureGeofencesSignOut(): string {
  let sent = ''
  window.opentodoShell = {
    bridge: 1, platform: 'android', app: '0.21.0', capabilities: ['geofences'],
    scheduleGeofences: (json) => { sent = json; return 'granted' },
  }
  forgetShellData()
  delete window.opentodoShell
  return sent
}

const regionExpect = (p: ShellGeofencePayload) => p.regions.map((r) => ({ id: r.id, taskId: r.taskId, lat: r.lat, lon: r.lon, radius: r.radius, on: r.on, title: r.title ?? null }))

/** What a bridge call hands over, and what the shell must read from it. */
interface Fixture {
  description: string
  /** The bridge method and the exact argument string the web app passes. */
  method: 'scheduleReminders' | 'withdrawReminders' | 'publishWidget' | 'scheduleGeofences' | 'publishFocus'
  payload: string
  now: number
  expect: unknown
}

function captureSignOut(): { reminders: string; widget: string } {
  const calls: { reminders?: string; widget?: string } = {}
  const bridge: OpenTodoShell = {
    bridge: 1, platform: 'android', app: '0.14.0', capabilities: ['reminders', 'widgets', 'biometric'],
    scheduleReminders: (json) => void (calls.reminders = json),
    publishWidget: (json) => void (calls.widget = json),
    biometricForget: () => undefined,
  }
  window.opentodoShell = bridge
  forgetShellData()
  return { reminders: calls.reminders ?? '', widget: calls.widget ?? '' }
}

// Completed on three of the last 7 days (two today), one before the week, one open and one trashed.
const DAY = 24 * HOUR
const doneTasks: Task[] = [
  { id: 'd1', completed_at: NOW - HOUR }, { id: 'd2', completed_at: NOW - 2 * HOUR }, { id: 'd3', completed_at: NOW - 2 * DAY },
  { id: 'd4', completed_at: NOW - 6 * DAY }, { id: 'd5', completed_at: NOW - 9 * DAY }, { id: 'd6', completed_at: null },
  { id: 'd7', completed_at: NOW - HOUR, deleted_at: NOW },
].map((x) => ({ title: x.id, project_id: null, due: null, priority: 4, deleted_at: null, created_at: NOW - 30 * DAY, series_id: null, ...x }) as unknown as Task)

/**
 * focus-live-activity D1, D2: the Focus sessions the web app hands publishFocus,
 * built by the real builder from real timer states, with what the shell must make
 * of them: the clock counts down to `end` or up from `countUpFrom`, is frozen at
 * `frozenMs` while paused, the activity is stale and the session-end notification
 * fires at `notifyAt`, and nothing is shown for none.
 */
function focusFixtures(): Record<string, Fixture> {
  const pomodoro = { ...FOCUS_DEFAULTS, mode: 'pomodoro' as const }
  const flow = { ...FOCUS_DEFAULTS, mode: 'flowtime' as const }
  const t0 = NOW - 10 * 60_000
  const running = focusPayload(start(idleState('call', 'pomodoro', t0, { cycle: 2, lengthMinutes: 25 }), t0, pomodoro), pomodoro, 'Call the plumber ☎')
  const paused = focusPayload(pause(start(idleState('call', 'pomodoro', t0), t0, pomodoro), NOW), pomodoro)
  const flowPaused = pause(start(idleState('plain', 'flowtime', t0 - 20 * 60_000), t0 - 20 * 60_000, flow), t0 - 15 * 60_000)
  const flowtime = focusPayload(resume(flowPaused, t0), flow, 'Water the plants')
  const breakState = focusPayload(finish(start(idleState('call', 'pomodoro', t0 - 25 * 60_000), t0 - 25 * 60_000, pomodoro), { ...pomodoro, autoStartBreaks: true }), pomodoro)
  const show = (p: typeof running) => ({
    state: p.state, title: p.title ?? null, phase: p.phase ?? null, breakKind: p.breakKind ?? null, cycle: p.cycle ?? null, cycleLength: p.cycleLength ?? null,
    countsDown: p.state === 'running' && p.plannedEndAt != null,
    end: p.state === 'running' ? (p.plannedEndAt ?? null) : null,
    countUpFrom: p.state === 'running' && p.plannedEndAt == null && p.runningSince != null ? p.runningSince - (p.elapsedMs ?? 0) : null,
    frozenMs: p.state === 'paused' ? (p.plannedMs != null ? p.plannedMs - (p.elapsedMs ?? 0) : (p.elapsedMs ?? 0)) : null,
    notifyAt: p.state === 'running' ? (p.plannedEndAt ?? null) : null,
  })
  const f = (description: string, p: typeof running): Fixture => ({ description, method: 'publishFocus', payload: JSON.stringify(p), now: NOW, expect: show(p) })
  return {
    'focus-running.json': f('A Pomodoro work session, second of four, started ten minutes ago, titles allowed: "Call the plumber ☎", "Work · 2 of 4", a clock counting down to end; stale and the "Session done" notification at notifyAt.', running),
    'focus-paused.json': f('The same session paused now (no title: the titles option is off or the account is encrypted, so the shell reads "Focus session"): "Paused", the time left frozen, no notification.', paused),
    'focus-flowtime.json': f('Flowtime, paused once for five minutes and running again: a clock counting up from countUpFrom (the time worked before the stretch is included), no planned end, no notification.', flowtime),
    'focus-break.json': f('A short break started on its own after a work session: "Short break", counting down; the "Break over" notification at notifyAt.', breakState),
    'focus-none.json': f('Nothing runs (sign-out, lock of an encrypted account, nothing stored, or the session left): the shell ends the activity or the notification, cancels the alarm and forgets the stored state.', focusPayload(null, pomodoro)),
  }
}

function fixtures(): Record<string, Fixture> {
  const titled = shellReminders(reminders, tasks, NOW, { titles: true, encrypted: false })
  const untitled = shellReminders(reminders, tasks, NOW, { titles: true, encrypted: true })
  // ios-urgent-alarms D3: the soon reminder urgent, the later one not.
  const urgent = shellReminders(reminders.map((r) => (r.id === 'r-soon' ? { ...r, urgent: true } : r)), tasks, NOW, { titles: true, encrypted: false })
  const projects = [{ id: 'home', name: 'Zuhause' }]
  // The Project widget (android-project-widget D1): the sidebar's projects as the store holds them.
  const projectRows = [{ id: 'home', name: 'Zuhause', parent_id: null, position: 1, archived: false, deleted_at: null }, { id: 'empty', name: 'Garten «neu»', parent_id: null, position: 2, archived: false, deleted_at: null }]
  // As publishToday hands them over: Today, Upcoming, the calendar's days (android-upcoming-calendar-widgets D1) and the Inbox (inbox-widget D1).
  const all = [...tasks, ...inboxed]
  // The rows' details (widget-rows-like-app D1): each parent's subtasks over every stored row.
  const progress = progressMap(all)
  const widget = { ...shellWidget(all, TODAY, NOW, false, null, projects, progress), today: TODAY, dayStart: 240, upcoming: shellUpcoming(all, TODAY, false, null, projects, progress), calendar: shellCalendar(all, [], TODAY, false, 1, true), inbox: shellInbox(all, all, false, { progress }), projects: shellProjects(all, projectRows, false, progress) }
  const locked = { ...shellWidget(all, TODAY, NOW, true, null, projects, progress), today: TODAY, dayStart: 240, upcoming: shellUpcoming(all, TODAY, true, null, projects, progress), calendar: shellCalendar(all, [], TODAY, true, 1, true), inbox: shellInbox(all, all, true, { progress }), projects: shellProjects(all, projectRows, true, progress) }
  // A row's details as the shells read them: null when not published (widget-rows-like-app D1).
  const details = (t: { deadline?: string; subtasks?: { done: number; total: number } }) => ({ deadline: t.deadline ?? null, subtasks: t.subtasks ?? null })
  const inboxExpect = (i: typeof widget.inbox) => ({ count: i.count, rows: i.tasks.map((t) => ({ id: t.id, title: t.title ?? null, priority: t.priority, ...details(t) })), more: Math.max(0, i.count - i.tasks.length) })
  const upcomingExpect = (u: typeof widget.upcoming) => ({ count: u.count, rows: u.tasks.map((t) => ({ id: t.id, title: t.title ?? null, date: t.date, time: t.time ?? null, due: t.due ?? null, project: t.project ?? null, priority: t.priority, ...details(t), projected: t.projected ?? false })), more: Math.max(0, u.count - u.tasks.filter((t) => !t.projected).length) })
  const projectsExpect = (ps: typeof widget.projects) => ps.map((p) => ({ id: p.id, name: p.name ?? null, count: p.count, rows: p.tasks.map((t) => ({ id: t.id, title: t.title ?? null, time: t.time ?? null, due: t.due ?? null, priority: t.priority, ...details(t) })), more: Math.max(0, p.count - p.tasks.length) }))
  const calendarExpect = (c: typeof widget.calendar) => ({ weekStart: c.weekStart, dayView: c.dayView, days: c.days ?? {} })
  const widgetExpect = { updatedAt: NOW, locked: false, count: widget.count, overdue: widget.overdue, canComplete: true, canCompleteOn: true, canTomorrow: true, today: TODAY, dayStart: 240, rows: widget.tasks.map((t) => ({ id: t.id, title: t.title ?? null, time: t.time ?? null, date: t.date ?? null, due: t.due ?? null, project: t.project ?? null, priority: t.priority, overdue: t.overdue, ...details(t) })), more: Math.max(0, widget.count - widget.tasks.length), deadlineDates: false, upcoming: upcomingExpect(widget.upcoming), calendar: calendarExpect(widget.calendar), inbox: inboxExpect(widget.inbox), projects: projectsExpect(widget.projects) }
  const datesWidget = { ...widget, deadlineDates: true as const }
  // Today's events (iphone-widget-events D1): as shellEvents writes them.
  const eventsWidget = { ...widget, events: [
    { title: 'Standup', start: '09:00', end: '09:15', color: '#3B82F6' },
    { title: 'Zahnarzt «Kontrolle»', start: '10:00', end: '11:00', color: '#EC4899' },
    { title: 'Late call', start: '23:00', end: '23:59' },
  ] satisfies ShellWidgetEvent[] }
  // The Habits widget (iphone-habits-widget D1): as shellHabits writes it on Thursday 22 October, the week from Monday.
  const habitsWidget = { ...widget, habits: {
    kept: 1, due: 3, weekStart: '2026-10-19',
    rows: [
      { id: 'stretch', title: 'Stretching', color: '#F97316', today: 'done', week: ['done', 'done', 'rest', 'done', 'none', 'none', 'none'] },
      { id: 'read', title: 'Lesen «20 Seiten»', color: '#8B5CF6', today: 'open', week: ['done', 'none', 'done', 'open', 'none', 'none', 'none'] },
      { id: 'water', title: 'Water', color: '#3B82F6', today: 'partial', amount: 5, goal: 8, step: 1, week: ['done', 'done', 'partial', 'partial', 'none', 'none', 'none'] },
    ] satisfies ShellWidgetHabit[],
  } }
  // Upcoming's own options (upcoming-widget-options): Start with Today, and Show repeating occurrences with a series every 2 days.
  const series = task('water', { title: 'Gießen 🌱', due: { date: '2026-10-23' }, recurrence: 'every 2 days', project_id: 'home' } as Partial<Task>)
  const projections = projectedOccurrences([series], [series], TODAY, '2026-10-23', '2026-10-27')
  const optionsWidget = { ...widget, upcoming: shellUpcoming([...all, series], TODAY, false, null, projects, progress, { withToday: true, projections }) }
  const completedWidget = { ...widget, completed: shellCompleted(doneTasks, [], [], null, TODAY, false) }
  const completedLocked = { ...locked, completed: shellCompleted(doneTasks, [], [], null, TODAY, true) }
  // The app icon badge (ios-app-icon-badge D1, D2): the counts of the next 7 days, and when the shell reads which.
  // `at`: the moments a shell reads the badge (UTC, day start 04:00) and the number it sets; null leaves it as it is.
  const badgeWidget = { ...widget, badge: shellBadge(all, TODAY, null, 'today') }
  const badgeOff = { ...widget, badge: shellBadge(all, TODAY, null, 'off') }
  const badgeAt = (counts: Record<string, number>, off: boolean) => [
    { now: NOW, count: off ? 0 : counts[TODAY] },
    // Before the day start, still the app's today.
    { now: Date.UTC(2026, 9, 23, 3, 0), count: off ? 0 : counts[TODAY] },
    { now: Date.UTC(2026, 9, 23, 5, 0), count: off ? 0 : counts['2026-10-23'] },
    // Past the 7 days published: no count for the day, so the badge is left alone.
    { now: Date.UTC(2026, 10, 5, 12, 0), count: off ? 0 : null },
  ]
  // ios-withdraw-reminders D2: a completed task, and an occurrence of a series completed three hours ago.
  const withdrawals = shellWithdrawals([
    ...reminders,
    reminder('r-water', 'water', NOW - 2 * HOUR),
    reminder('r-water-early', 'water', NOW + 20 * HOUR),
  ], [...tasks, series, task('water-1', { series_id: 'water', completed_at: NOW - 3 * HOUR } as Partial<Task>)], NOW)
  const shown = (id: string, at: number, removed: boolean) => ({ identifier: `opentodo.reminder.${id}`, at, removed })
  const signOut = captureSignOut()
  const signedOutWidget = { ...JSON.parse(signOut.widget), updatedAt: NOW }
  const geo = shellGeofences(locationReminders, placeTasks, places, { titles: true, encrypted: false })
  const geoEncrypted = shellGeofences(locationReminders, placeTasks, places, { titles: true, encrypted: true })
  const geoAsk = { ...shellGeofences([], placeTasks, places, { titles: false, encrypted: false }), ask: true as const }
  return {
    'geofences.json': {
      description: 'Location reminders (location-reminders D3): every armed one, sorted by id, titles on and the account readable. A linked place uses its current pin; dismissed ones, ones on completed tasks and ones without coordinates are left out. The shell registers at most 19 by distance and answers granted, foreground-only, denied or unavailable.',
      method: 'scheduleGeofences', payload: JSON.stringify(geo), now: NOW, expect: { ask: false, regions: regionExpect(geo) },
    },
    'geofences-encrypted.json': {
      description: 'An end-to-end encrypted account (unlocked): coordinates but no titles reach the shell.',
      method: 'scheduleGeofences', payload: JSON.stringify(geoEncrypted), now: NOW, expect: { ask: false, regions: regionExpect(geoEncrypted) },
    },
    'geofences-ask.json': {
      description: 'Turning on "Location reminders on this phone" with nothing armed yet: ask is set, so a shell with a screen asks for fine then background location even though there are no regions.',
      method: 'scheduleGeofences', payload: JSON.stringify(geoAsk), now: NOW, expect: { ask: true, regions: [] },
    },
    'geofences-signed-out.json': {
      description: 'Sign-out (and lock of an encrypted account, and the switch turned off): every region is removed.',
      method: 'scheduleGeofences', payload: captureGeofencesSignOut(), now: NOW, expect: { ask: false, regions: [] },
    },
    'geofences-two-cities.json': twoCities(),
    'widget-completed.json': {
      description: 'The Completed widget (completed-widget D1): today\'s completions and the last 7 days, oldest first, counted as Statistics counts them. The shell draws a bar per day, scaled to the highest day.',
      method: 'publishWidget', payload: JSON.stringify(completedWidget), now: NOW,
      expect: { updatedAt: NOW, locked: false, today: completedWidget.completed.today, days: completedWidget.completed.days },
    },
    'widget-completed-locked.json': {
      description: 'A locked encrypted account: today\'s count only, no days, so the shell shows the number without bars.',
      method: 'publishWidget', payload: JSON.stringify(completedLocked), now: NOW,
      expect: { updatedAt: NOW, locked: true, today: completedLocked.completed.today, days: [] },
    },
    'reminders.json': {
      description: 'The next reminders with titles and due texts (titles on, account readable), earliest first. The due text is the notification body, written as of the day the reminder fires (push-due-date D4).',
      method: 'scheduleReminders', payload: JSON.stringify(titled), now: NOW,
      expect: titled.map((r) => ({ id: r.id, taskId: r.taskId, fireAt: r.fireAt, title: r.title ?? null, due: r.due ?? null })),
    },
    'reminders-encrypted.json': {
      description: 'An end-to-end encrypted account: no titles and no due texts reach the shell.',
      method: 'scheduleReminders', payload: JSON.stringify(untitled), now: NOW,
      expect: untitled.map((r) => ({ id: r.id, taskId: r.taskId, fireAt: r.fireAt, title: null, due: null })),
    },
    'reminders-urgent.json': {
      description: 'An urgent reminder (ios-urgent-alarms D3) carries urgent: true, the others no urgent at all. The iPhone and Android apps ring an urgent one as an alarm where they can (android-urgent-alarms D3); every other shell schedules it as an ordinary reminder.',
      method: 'scheduleReminders', payload: JSON.stringify(urgent), now: NOW,
      expect: urgent.map((r) => ({ id: r.id, taskId: r.taskId, fireAt: r.fireAt, title: r.title ?? null, due: r.due ?? null, urgent: r.urgent === true })),
    },
    'reminders-withdraw.json': {
      description: 'Withdrawals (ios-withdraw-reminders): the reminders of tasks completed in the last 7 days, newest completion first; for an occurrence of a repeating task, its series\' reminders. `before` is now for a completed task, so a reminder that fired after the completion on a phone that had not synced goes too, and up to the firing the reminder stands on for a series. A shell removes a delivered reminder notification of a listed reminder only when it showed at or before `before`: delivered lists what a phone shows and whether it goes. The next occurrence\'s notification stays.',
      method: 'withdrawReminders', payload: JSON.stringify(withdrawals), now: NOW,
      expect: { delivered: [shown('r-done', NOW - 2 * HOUR, true), shown('r-done', NOW - 60_000, true), shown('r-water-early', NOW - 4 * HOUR, true), shown('r-water', NOW - 2 * HOUR, false), shown('r-soon', NOW - 60_000, false), shown('test', NOW - 2 * HOUR, false)] },
    },
    'reminders-signed-out.json': {
      description: 'Sign-out: the schedule is emptied.',
      method: 'scheduleReminders', payload: signOut.reminders, now: NOW, expect: [],
    },
    'widget.json': {
      description: "The widgets' lists: Today overdue first, titles, times, the project's name and an overdue task's date while readable, and the completion circle (actions: complete, android-widget-list D3); Upcoming by day, each row with the day it is listed under; the calendar's open tasks per day, the first day of the week and whether a day opens Day (android-upcoming-calendar-widgets D1); the Inbox in its order, each subtask after its parent, with title and priority (inbox-widget D1); the sidebar's projects in its order, each with its name, count and tasks in the project's order with their due date and time (android-project-widget D1). Each row's details, as the app's row: the deadline as stored and the subtasks done of all, when set (widget-rows-like-app D1); deadlineDates absent, so the shells write a deadline as the countdown.",
      method: 'publishWidget', payload: JSON.stringify(widget), now: NOW,
      expect: widgetExpect,
    },
    'widget-habits.json': {
      description: "The Habits widget (iphone-habits-widget D1): today's habits in the Habits screen's order with today's state, an amount habit's amount of its goal and the step a tap adds, and the seven days of this week from weekStart; kept of due counts today's due habits. A tap opens /?complete=<id>, which checks the habit in (one step of an amount). No streak and no failure colour: a missed day is none.",
      method: 'publishWidget', payload: JSON.stringify(habitsWidget), now: NOW,
      expect: { kept: 1, due: 3, weekStart: '2026-10-19', rows: habitsWidget.habits.rows.map((h) => ({ id: h.id, title: h.title, color: h.color ?? null, today: h.today, amount: h.amount ?? null, goal: h.goal ?? null, week: h.week ?? [] })) },
    },
    'widget-events.json': {
      description: "Today's timed events for the day widget (iphone-widget-events D1), while Today shows calendar events: each event's title, its start and end on today as wall times (one running past midnight ends at 23:59) and its calendar's colour, by start. The shell places them among the timed tasks; they have no circle and open Day.",
      method: 'publishWidget', payload: JSON.stringify(eventsWidget), now: NOW,
      expect: eventsWidget.events.map((e) => ({ title: e.title, start: e.start, end: e.end, color: e.color ?? null })),
    },
    'widget-upcoming-options.json': {
      description: "Upcoming as the person set it up in the app (upcoming-widget-options): Start with Today, so Today's tasks lead under today (Earlier first) and are counted; Show repeating occurrences, so each day's projected dates of a repeating task follow its tasks, marked projected, outside the count and drawn without a completion circle (a tap opens the series' task). A projection's due is its own date, so a shell that ignores projected and ticks it completes nothing.",
      method: 'publishWidget', payload: JSON.stringify(optionsWidget), now: NOW,
      expect: { ...widgetExpect, upcoming: upcomingExpect(optionsWidget.upcoming) },
    },
    'widget-deadline-dates.json': {
      description: 'The account shows deadlines as dates (deadline-dates D1): the same lists with deadlineDates true, so the shells write a row\'s deadline as its date in the countdown\'s place, and still say the countdown in its accessible name (widget-rows-like-app D2).',
      method: 'publishWidget', payload: JSON.stringify(datesWidget), now: NOW,
      expect: { ...widgetExpect, deadlineDates: true },
    },
    'widget-locked.json': {
      description: 'A locked encrypted account: counts only, no rows, so no completion circle; Upcoming, the Inbox and each project their counts only (no project names), the calendar no days.',
      method: 'publishWidget', payload: JSON.stringify(locked), now: NOW,
      expect: { updatedAt: NOW, locked: true, count: locked.count, overdue: locked.overdue, canComplete: false, canCompleteOn: false, canTomorrow: false, today: TODAY, dayStart: 240, rows: [], more: locked.count, deadlineDates: false, upcoming: upcomingExpect(locked.upcoming), calendar: calendarExpect(locked.calendar), inbox: inboxExpect(locked.inbox), projects: projectsExpect(locked.projects) },
    },
    'widget-badge.json': {
      description: 'The app icon badge (ios-app-icon-badge), sent only to a shell that lists badge (the iPhone app; the Android app does not, and ignores it): the Today count of each of the next 7 days for this device\'s Count setting, numbers and dates only, also while locked. The shell sets the icon to the count of the app\'s logical today (dayStart included) on every publication, when the app becomes active and after notifications are allowed; a day with no count leaves the badge as it is.',
      method: 'publishWidget', payload: JSON.stringify(badgeWidget), now: NOW,
      expect: { counts: badgeWidget.badge.counts, at: badgeAt(badgeWidget.badge.counts, false) },
    },
    'widget-badge-off.json': {
      description: 'Count set to Off, or signed out: no counts, so the shell clears the badge whatever the day.',
      method: 'publishWidget', payload: JSON.stringify(badgeOff), now: NOW,
      expect: { counts: {}, at: badgeAt({}, true) },
    },
    'widget-signed-out.json': {
      description: 'Sign-out: an empty, locked widget.',
      method: 'publishWidget', payload: JSON.stringify(signedOutWidget), now: NOW,
      expect: { updatedAt: NOW, locked: true, count: 0, overdue: 0, canComplete: false, canCompleteOn: false, canTomorrow: false, today: null, dayStart: null, rows: [], more: 0, deadlineDates: false },
    },
  }
}

/** Addresses the shell opens the app at, and what the web app reads from them. */
function actions() {
  return {
    description: 'Notification buttons and the quick-add widget: the address the shell opens, and the action the web app reads.',
    // A time reminder's buttons in the shell's order (reminder-done-action): Done, Snooze 10 min, Dismiss.
    reminderActions: [
      { id: 'abc', action: 'done' }, { id: 'abc', action: 'snooze' }, { id: 'abc', action: 'dismiss' }, { id: 'r 1/ü', action: 'snooze' },
      // #2183: the firing the notification showed, so a repeated Done does not complete a later occurrence.
      { id: 'r-at', action: 'done', at: 1800000000000 },
    ].map(({ id, action, at }: { id: string; action: string; at?: number }) => {
      const path = `/?reminder=${encodeURIComponent(id).replace(/%20/g, '+')}&action=${action}${at ? `&at=${at}` : ''}`
      return { id, action, ...(at ? { at } : {}), path }
    }),
    taskPaths: ['t1', 't/1'].map((taskId) => ({ taskId, path: `/?task=${encodeURIComponent(taskId)}` })),
    // location-reminders D2: a crossing's notification offers Done (complete the task) and Dismiss.
    locationActions: [
      { id: 'g-arrive', action: 'done' }, { id: 'g-arrive', action: 'dismiss' }, { id: 'r 1/ü', action: 'done' },
    ].map(({ id, action }) => ({ id, action, path: `/?reminder=${encodeURIComponent(id).replace(/%20/g, '+')}&action=${action}` })),
    quickAdd: { path: '/?add=' },
    // android-widget-list D2: the Today widget's completion circle, opened in a background run only.
    // One run carries every queued tick.
    // android-upcoming-calendar-widgets D6: a tick naming its occurrence, `<id>@<due>`, beside plain ids.
    completePaths: [['t1'], ['t/1 ü'], ['a', 'b'], ['a@2026-10-23', 'b']].map((taskIds) => ({ taskIds, path: `/?${taskIds.map((id) => `complete=${encodeURIComponent(id).replace(/%20/g, '+')}`).join('&')}` })),
    // android-upcoming-calendar-widgets D4: a calendar day and the month's name open Day and Month,
    // or Upcoming while the current workspace has Calendar off (dayView false).
    calendarPaths: [
      { date: '2026-10-18', dayView: true, path: '/day/2026-10-18', route: { view: 'day', date: '2026-10-18' } },
      { date: '2026-10-18', dayView: false, path: '/upcoming', route: { view: 'upcoming' } },
      { month: '2026-11', dayView: true, path: '/month/2026-11-01', route: { view: 'month', date: '2026-11-01' } },
      { month: '2026-11', dayView: false, path: '/upcoming', route: { view: 'upcoming' } },
    ],
    // focus-live-activity D4: a tap on the activity or notification opens focusOpen; Pause and Resume open these.
    focusOpen: { path: '/focus' },
    focusActions: (['pause', 'resume'] as const).map((action) => ({ action, path: `/focus?action=${action}` })),
  }
}

/**
 * The Obsidian note links of obsidian-origin: the exact string the web app hands
 * `openExternal` for a note origin, and the shapes of the shared origin vectors
 * the shells must accept or refuse (internal/origin/testdata/origin_vectors.json).
 */
function externalLinks() {
  const handed: string[] = []
  window.opentodoShell = {
    bridge: 1, platform: 'android', app: '0.20.0', capabilities: ['links', 'obsidian-links'],
    openExternal: (url) => void handed.push(url),
  }
  openOrigin({ kind: 'obsidian', id: 'Daily/2026-10-29.md', url: 'obsidian://open?vault=Notes&file=Daily%2F2026-10-29' })
  delete window.opentodoShell
  const cases = (vectors as unknown as { obsidian: { origin: { url?: string }; link: boolean | null }[] }).obsidian
  const urls = (want: boolean) => [...new Set(cases.filter((c) => c.link === want && c.origin.url).map((c) => c.origin.url as string))]
  return {
    description: 'Obsidian note links (obsidian-origin): what the web app hands openExternal for a note origin, and the links the shell must hand to the system (accepted) or refuse (refused) when it lists obsidian-links. Other schemes keep the http(s), mailto and tel rule.',
    handed,
    accepted: urls(true),
    refused: [...urls(false), 'javascript:alert(1)', 'file:///etc/passwd', 'obsidian://open?vault=Notes&file=a&vault=Other'],
  }
}

/**
 * app-links D6: what the web app hands openAppLink (the link and the viewer's list
 * as JSON), captured from the real call, and the shared vectors the shells run
 * (internal/origin/testdata/app_links.vectors.json).
 */
function appLinks() {
  const handed: { url: string; schemes: string }[] = []
  window.opentodoShell = {
    bridge: 1, platform: 'android', app: '0.20.0', capabilities: ['links', 'app-links'],
    openAppLink: (url, schemes) => void handed.push({ url, schemes }),
  }
  setAppLinkSchemes(['zotero', 'obsidian:open'])
  trustScheme('zotero')
  openAppLink('zotero://select/items/ABC')
  setAppLinkSchemes([])
  localStorage.clear()
  delete window.opentodoShell
  return {
    description: 'Links to other apps (app-links): what the web app hands openAppLink, and the shared vectors. The shell hands a link to the system only when its scheme is on the passed list (allows) and not denied (links).',
    handed,
    vectors: appLinkVectors,
  }
}

/**
 * theme-engine D8: the strings setSystemBars hands a shell that lists system-bars,
 * captured from the real call, with what the shell must read (the colour, and
 * whether its icons are light), and payloads it must ignore.
 */
function systemBars() {
  const handed: { payload: string; color: string; lightIcons: boolean }[] = []
  window.opentodoShell = {
    bridge: 1, platform: 'android', app: '0.20.0', capabilities: ['system-bars'],
    setSystemBars: (json) => { const p = JSON.parse(json) as { color: string; dark: boolean }; handed.push({ payload: json, color: p.color, lightIcons: p.dark }) },
  }
  // The emerald accent bar, the dark canvas, a pale light theme and a pale accent.
  for (const c of ['#047857', '#0d0e10', '#fdf6e3', '#88c0d0']) setSystemBars(c)
  delete window.opentodoShell
  return {
    description: 'System bars (theme-engine D8, native-shells "System bars follow the app\'s theme"): what setSystemBars hands a shell that lists system-bars, with the colour and icon appearance the shell must apply (dark: true means light icons), and payloads the shell must ignore, keeping its bars and logging nothing of them.',
    method: 'setSystemBars',
    handed,
    refused: ['{"color":"red","dark":true}', '{"color":"#2e3440"}', '{"dark":true}', '{"color":"#2E3440","dark":true}', '{"color":"#2e344","dark":false}', '{"color":"#2e3440","dark":"yes"}', '{"color":"url(x)","dark":true}', 'null', '[]', 'not json'],
  }
}

/**
 * shell-repairs D2: the calls of `saveFile` for one small file in two chunks (the
 * real chunker with a small chunk size), with the file the shell must assemble and
 * what it answers. A shell saves under the name's last path segment.
 */
function saveFileCalls() {
  const body = 'OpenTodo recovery key\n\nälpha-brävo-chärlie\n'
  const bytes = new TextEncoder().encode(body)
  const calls = fileChunks(bytes, 'f-1', 'opentodo-recovery-key.txt', 'text/plain', 24).map((c) => JSON.stringify(c))
  return {
    description: 'Saving a file made in the page (shell-repairs D2): each entry of calls is one saveFile argument, in order. The shell appends the decoded chunks of one id to a file, answers "more" until the chunk with last, then opens the save dialog with the name and type and answers saved, cancelled or failed. A new id discards an unfinished file; a malformed call answers failed.',
    method: 'saveFile' as const,
    calls,
    expect: { name: 'opentodo-recovery-key.txt', type: 'text/plain', bytes: btoa(String.fromCharCode(...bytes)), answers: [...calls.slice(1).map(() => 'more'), 'saved'] },
    refused: ['not json', '{}', '{"id":"","name":"a","type":"","data":"","last":true}', '{"id":"x","name":"a","type":"","data":"***","last":true}', '{"id":"x","name":"a","type":"","data":"","last":"yes"}'],
  }
}

/** shell-repairs D5, haptic-kinds D1: the kinds `haptic` is called with, captured from the real call, and one a shell plays as `tick`. */
function haptics() {
  const kinds: string[] = []
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.5.0', capabilities: ['haptics'], haptic: (kind) => void kinds.push(kind) }
  for (const k of ['tick', 'success', 'warning', 'error', 'selection'] satisfies ShellHaptic[]) shellHaptic(k)
  delete window.opentodoShell
  return {
    description: 'Haptic feedback (shell-repairs D5, haptic-kinds D1): the kinds the web app hands haptic. A shell plays its own feedback for each and plays tick for a kind it does not know, without an error.',
    method: 'haptic' as const,
    kinds,
    unknown: 'thud',
  }
}

/**
 * shell-reminders-on D2 to D4: which capabilities only the visible app lists, which
 * only a background run lists, and the methods that came with them. The lists are
 * Android's; the iOS app lists a subset of visibleOnly. The web app reads "the shell
 * has a screen" from `links`, so no background run may list anything of visibleOnly.
 */
function capabilities() {
  const visibleOnly = ['share', 'links', 'obsidian-links', 'app-links', 'system-bars', 'microphone', 'files', 'haptics', 'completion-sound', 'alarm-settings', 'urgent-alarms', 'first-paint', 'focus', 'quick-add-notification', 'surfaces', 'frame', 'root-back', 'battery-settings', 'add-tile']
  const backgroundOnly = ['background']
  const both = ['reminders', 'widgets', 'workspace-lists', 'push']
  const called: string[] = []
  const bridge = (caps: string[]): OpenTodoShell => ({ bridge: 1, platform: 'android', app: '1.6.0', capabilities: caps, openAlarmSettings: () => void called.push('openAlarmSettings'), allowUrgentAlarms: () => void called.push('allowUrgentAlarms'), backgroundDone: () => void called.push('backgroundDone') })
  // Each method is called only where its capability is listed.
  window.opentodoShell = bridge([...both, ...visibleOnly])
  const visible = { shellVisible: shellVisible(), openAlarmSettings: openAlarmSettings(), allowUrgentAlarms: allowUrgentAlarms(), backgroundDone: backgroundDone() }
  window.opentodoShell = bridge([...both, ...backgroundOnly])
  const background = { shellVisible: shellVisible(), openAlarmSettings: openAlarmSettings(), allowUrgentAlarms: allowUrgentAlarms(), backgroundDone: backgroundDone() }
  delete window.opentodoShell
  return {
    description: 'Capabilities by kind of run (shell-reminders-on): visibleOnly is listed only by the app a person sees (biometric, app-lock, add-widget and geofences depend on the device and the store build and are not listed here), backgroundOnly only by a background run, both by either. methods names the capability each new method needs; expect is what the web app does in each run.',
    visibleOnly, backgroundOnly, both,
    methods: { openAlarmSettings: 'alarm-settings', allowUrgentAlarms: 'urgent-alarms', backgroundDone: 'background', playCompletionSound: 'completion-sound', painted: 'first-paint', openBatterySettings: 'battery-settings' },
    expect: { visible, background, called },
  }
}

/** pull-to-sync D4: the call that tells a shell with its own pull to refresh that the page handles the pull, captured from the real call. */
function pull() {
  const calls: unknown[][] = []
  window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.6.0', capabilities: ['pull-refresh'], pullHandled: (...args: unknown[]) => void calls.push(args) }
  takeOverPull()
  // A shell that does not list the capability is never called.
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.6.0', capabilities: ['haptics'], pullHandled: (...args: unknown[]) => void calls.push(args) }
  takeOverPull()
  delete window.opentodoShell
  return {
    description: 'Pull to sync (pull-to-sync D4): a shell with its own pull to refresh lists the capability. The web app calls the method once per page load, without arguments, when it handles the pull itself; the shell then turns its own off until another page loads. A shell without a pull to refresh lists nothing and is not called.',
    capability: 'pull-refresh' as const,
    method: 'pullHandled' as const,
    calls,
  }
}

/** shell-reveal-on-paint D1: the call that tells a shell hiding its web view that the page has drawn, captured from the real call. */
function painted() {
  const calls: unknown[][] = []
  // A shell that does not list the capability is never called.
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.6.0', capabilities: ['haptics'], painted: (...args: unknown[]) => void calls.push(args) }
  announcePainted()
  window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.6.0', capabilities: ['first-paint'], painted: (...args: unknown[]) => void calls.push(args) }
  announcePainted()
  // Once per page load.
  announcePainted()
  delete window.opentodoShell
  return {
    description: 'First paint (shell-reveal-on-paint D1): a shell that keeps its web view hidden over its launch screen lists the capability. The web app calls the method once per page load, without arguments, after its first frame with its own content is drawn; the shell then shows the web view without waiting for the page to finish loading. A shell without it lists nothing and is not called.',
    capability: 'first-paint' as const,
    method: 'painted' as const,
    calls,
  }
}

/**
 * shell-push D5: the subscription a shell with `push` hands over, its errors and
 * its states. The keys are those of push-message.json (written by the server's own
 * encryption, internal/push/fixture_test.go), so the subscription here is the one
 * that message was encrypted for.
 */
function pushBridge() {
  const message = JSON.parse(readFileSync(path.join(dir, 'push-message.json'), 'utf8')) as { receiver: { p256dh: string; auth: string } }
  const subscription = { endpoint: 'https://ntfy.example/upAbC123', p256dh: message.receiver.p256dh, auth: message.receiver.auth }
  return {
    description: 'Reminders by push (shell-push D5): a shell that lists push answers pushSubscribe(vapidKey) with the JSON text of subscription or of {"error": one of errors}, and pushState() with the JSON text of one of states; pushUnsubscribe() takes nothing and answers nothing. The keys are the receiver\'s of push-message.json; the private key never crosses the bridge.',
    capability: 'push' as const,
    methods: ['pushSubscribe', 'pushState', 'pushUnsubscribe'],
    subscription,
    errors: ['no-distributor', 'cancelled', 'failed', 'action-required', 'network'],
    states: [{ available: false, registered: false }, { available: true, registered: false }, { available: true, registered: true, ...subscription }],
  }
}

/** ios-push-relay D9: the answers of the iPhone's push methods, read by the web app and the iOS tests. */
function applePushBridge() {
  const token = { token: '0a1b2c3d'.repeat(8), environment: 'production' }
  return {
    description: 'Reminders on time through the push relay (ios-push-relay D9): a shell that lists apple-push answers applePushRegister() (the visible app only) with the JSON text of registration or of {"error": one of errors}, applePushRenew() with the JSON text of renewal, which never carries the due token, or of an error, and applePushState() with the JSON text of one of states; applePushForget() takes nothing and answers nothing.',
    capability: 'apple-push' as const,
    methods: ['applePushRegister', 'applePushRenew', 'applePushState', 'applePushForget'],
    registration: { ...token, dueToken: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8' },
    renewal: token,
    errors: ['denied', 'unavailable', 'failed'],
    states: [
      { available: false, authorized: false, registered: false, tokenChanged: false },
      { available: true, authorized: true, registered: true, tokenChanged: false },
      { available: true, authorized: true, registered: true, tokenChanged: true },
    ],
  }
}

const text = (v: unknown) => JSON.stringify(v, null, 2) + '\n'

/**
 * android-quick-add-notification D2 to D4: the requests the web app hands over, captured
 * from the real calls (Settings, an encrypted account, sign-out), the answers it reads, and
 * the address of a reply, which the background run reads back as `add`.
 */
function quickAdd() {
  const calls: string[] = []
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.8.0', capabilities: ['quick-add-notification'], quickAddNotification: (json: string) => { calls.push(json); return 'on' } }
  void quickAddNotificationState()
  void setQuickAddNotification(true)
  void setQuickAddNotification(false)
  publishEncryption({ enabled: true })
  void setQuickAddNotification(true)
  publishEncryption({ enabled: false })
  forgetShellData()
  const ids = ['3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b', '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', 'c0ffee00-1234-4abc-8def-0123456789ab', '7e57ab1e-0000-4000-8000-000000000000']
  const replies = ['Call the plumber tomorrow 9am #Home', '  Buy milk  ', 'Überweisung «Miete» ☎ 50% & more?', '   '].map((raw, i) => {
    const t = raw.trim()
    return { text: raw, id: ids[i], path: t ? `/?${new URLSearchParams({ add: t, id: ids[i] })}` : null, open: t ? `/?${new URLSearchParams({ add: t })}` : null }
  })
  // What a background run hands back with backgroundDone once it saved the first two replies.
  const done: (string | undefined)[] = []
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.8.0', capabilities: ['background'], backgroundDone: (json?: string) => void done.push(json) }
  backgroundDone({ added: ids.slice(0, 2) })
  backgroundDone({ added: [] })
  // A run whose notification action was not stored (#2183).
  backgroundDone({ added: [], failed: true })
  delete window.opentodoShell
  return {
    description: 'The quick-add notification (android-quick-add-notification): a shell that lists the capability takes quickAddNotification(json) with one of calls (on absent: only read the state and take reply) and answers one of answers; a reply\'s text and a new id become path (text trimmed, at most 500 characters; none when empty), which the web app reads back as add and id in a background run and saves once as the task with that id. The run hands the saved ids to backgroundDone as one of done (absent: nothing saved); a reply not among them is offered again at open, which the visible app only prefills. failed is true when the run\'s notification action was not stored (it failed or did not finish), and the shell runs that action again.',
    capability: 'quick-add-notification' satisfies ShellCapability,
    method: 'quickAddNotification' as const,
    calls: calls.map((json) => ({ json, ...(JSON.parse(json) as object) })),
    answers: ['on', 'off', 'denied'],
    replies,
    done: done.map((json) => { const r = json ? (JSON.parse(json) as { added: string[]; failed?: boolean }) : null; return { json: json ?? null, added: r?.added ?? [], failed: r?.failed ?? false } }),
  }
}

/** fastest-capture D3: the places the web app asks for, captured from the real calls, and the answers it reads. */
async function addToPhoneCalls() {
  const calls: string[] = []
  const shellOf = (capabilities: string[], answer: string): OpenTodoShell => ({ bridge: 1, platform: 'android', app: '1.34.0', capabilities, addToPhone: (place: string) => { calls.push(place); return answer } })
  window.opentodoShell = shellOf(['add-tile', 'add-widget'], 'added')
  const added = [await addToPhone('tile'), await addToPhone('widget')]
  window.opentodoShell = shellOf([], 'added')
  // A shell that does not list the capability is never called.
  const unlisted = await addToPhone('tile')
  delete window.opentodoShell
  if (!added.every(Boolean) || unlisted) throw new Error('addToPhone reads "added" only from a shell that lists the place')
  return {
    description: 'Add to the phone (fastest-capture D3): the visible Android app lists add-tile from Android 13 and add-widget where the launcher can ask. The web app calls the method with one of calls when the person presses Add; the shell asks the system and answers one of answers. An unknown place is answered not-added.',
    capabilities: { tile: 'add-tile', widget: 'add-widget' } satisfies Record<ShellPlace, ShellCapability>,
    method: 'addToPhone' as const,
    calls,
    answers: ['added', 'not-added'],
  }
}

/** status-bar-scroll-top D2: the capability, the event the page listens for and the script the iOS shell runs. */
function scrollTop() {
  return {
    description: 'A tap on the status bar (status-bar-scroll-top): a shell that lists the capability runs the script, and the page scrolls its frontmost scroller to the top.',
    capability: 'scroll-top' satisfies ShellCapability,
    event: SCROLL_TOP_EVENT,
    script: `window.dispatchEvent(new CustomEvent('${SCROLL_TOP_EVENT}'))`,
  }
}

/**
 * android-back-opens-sidebar: the script the Android shell runs on Back at its first screen and
 * what it answers, run here against the real listener: "true" when the page took Back (the shell
 * stays), "false" when it declined or nothing listens (an older page, a shell without the
 * capability): the shell then leaves as before, also when no answer comes within waitMs.
 */
function rootBack() {
  const script = `!window.dispatchEvent(new CustomEvent('${ROOT_BACK_EVENT}', { cancelable: true }))`
  const leavingScript = `!window.dispatchEvent(new CustomEvent('${ROOT_BACK_EVENT}', { cancelable: true, detail: { leaving: true } }))`
  const leftSwipeScript = `!window.dispatchEvent(new CustomEvent('${ROOT_LEFT_SWIPE_EVENT}', { cancelable: true }))`
  const closeDrawerScript = `!window.dispatchEvent(new CustomEvent('${CLOSE_PHONE_DRAWER_EVENT}', { cancelable: true }))`
  const run = (source = script) => String((0, eval)(source) as boolean)
  const answer = (caps: ShellCapability[], take: boolean, source = script) => {
    window.opentodoShell = { bridge: 1, platform: 'android', app: '1.9.0', capabilities: caps }
    const stop = onRootBack((leftSwipe) => take && leftSwipe === (source === leftSwipeScript), () => take && source === closeDrawerScript, () => {})
    try { return run(source) } finally { stop(); delete window.opentodoShell }
  }
  return {
    description: 'Back on the first screen (android-back-opens-sidebar): a shell that lists the capability runs the script instead of leaving at once. The answer is the string evaluateJavascript returns: handled means the page took Back (it opened the drawer) and the app stays; anything else (declined, nothing listening, no answer within waitMs) means the app goes to the background as before.',
    capability: 'root-back' satisfies ShellCapability,
    event: ROOT_BACK_EVENT,
    leftSwipeEvent: ROOT_LEFT_SWIPE_EVENT,
    leftSwipeScript,
    closeDrawerEvent: CLOSE_PHONE_DRAWER_EVENT,
    closeDrawerScript,
    script,
    leavingScript,
    waitMs: 500,
    answers: { handled: answer(['root-back'], true), declined: answer(['root-back'], false), withoutCapability: answer([], true), nothingListens: run() },
    leftSwipeAnswers: { handled: answer(['root-back'], true, leftSwipeScript), declined: answer(['root-back'], false, leftSwipeScript), withoutCapability: answer([], true, leftSwipeScript), nothingListens: run(leftSwipeScript) },
    leavingAnswers: { handled: answer(['root-back'], true, leavingScript), nothingListens: run(leavingScript) },
    closeDrawerAnswers: { handled: answer(['root-back'], true, closeDrawerScript), declined: answer(['root-back'], false, closeDrawerScript), withoutCapability: answer([], true, closeDrawerScript), nothingListens: run(closeDrawerScript) },
  }
}

/**
 * bridge-contract D8: the `counts` view from the real builder over the fixture's tasks, at noon
 * local time: signed in with titles, signed in to an encrypted account (no titles), locked, and
 * an account with no tasks. `expect` is what a shell shows.
 */
function countsFixtures(): Record<string, unknown> {
  const now = new Date(2026, 9, 22, 12, 0)
  const live = [...tasks, ...inboxed, task('mum', { title: 'Call Mum 📞', due: { date: TODAY, time: '17:45' } }), task('gone', { title: 'Before noon', due: { date: TODAY, time: '11:00' } })]
  const view = (description: string, c: ShellCounts) => ({
    description: `The counts view (bridge-contract D8): ${description}`,
    view: 'counts',
    data: JSON.stringify(c),
    expect: { inbox: c.inbox, today: c.today, locked: c.locked, encrypted: c.encrypted ?? false, tabs: c.tabs ?? null, next: c.nextTimedToday ? { id: c.nextTimedToday.id, time: c.nextTimedToday.time, title: c.nextTimedToday.title ?? null } : null },
  })
  return {
    'counts-signed-in.json': view('the Inbox and Today counted as the tab bar counts them, the first timed task still ahead today with its title, and the order of the tab bar.', shellCounts(tabCountsOf(live, TODAY, 'me', false), live, TODAY, now, { locked: false, titles: true, tabs: ['today', 'upcoming', 'inbox'] })),
    'counts-encrypted.json': view('an encrypted account: the same counts, the next task without its title.', shellCounts(tabCountsOf(live, TODAY, 'me', false), live, TODAY, now, { locked: false, titles: false, encrypted: true })),
    'counts-locked.json': view('a locked account: nothing counted, no next task.', shellCounts(tabCountsOf(live, TODAY, 'me', false), live, TODAY, now, { locked: true, titles: true, encrypted: true })),
    'counts-empty.json': view('no tasks: zero, no next task; the shell shows no badge.', shellCounts(tabCountsOf([], TODAY, 'me', false), [], TODAY, now, { locked: false, titles: true })),
  }
}

/**
 * native-today-android D1: the `today` view from the real builder (todayView) over groups as
 * the list model hands them: a seeded day (Earlier, Today, the glance, the briefing, Close the
 * day), an empty day, a locked account and an Earlier of 250 tasks sent a page at a time.
 * `expect` is what the native Today draws.
 */
function todayFixtures(): Record<string, unknown> {
  const row = (t: Task, extra: Partial<ListRow> = {}): ListRow => ({ task: t, depth: 0, parent: null, hasChildren: false, collapsed: false, breadcrumb: null, ...extra })
  const projectMap = new Map([['home', { id: 'home', name: 'Zuhause', color: 'blue' }]]) as unknown as TodayInput['projectMap']
  const progress = progressMap([...tasks, ...inboxed])
  const base = (groups: ListGroup[], extra: Partial<TodayInput> = {}): TodayInput => ({
    title: 'Today', subtitle: 'Thursday 22 October', groups, today: TODAY, projectMap, labelMap: new Map(), progress,
    collapsedGroups: new Set(), reorderable: (g) => g.key !== 'earlier' && g.key !== 'done', glance: { done: 1, total: 3, next: null, late: 0, open: 2 },
    formatTime: (hhmm) => hhmm, briefing: null, habits: false, locked: false, ...extra,
  })
  const byId = (id: string) => tasks.find((t) => t.id === id)!
  const earlier: ListGroup = { key: 'earlier', heading: 'Earlier', rows: [row(byId('late'), { hasChildren: true })] }
  const day: ListGroup = { key: 'today', heading: null, rows: [row(byId('call')), row(byId('plain'))], daySlot: {} }
  const many: ListGroup = { key: 'earlier', heading: 'Earlier', count: 250, rows: Array.from({ length: 250 }, (_, i) => row(task(`old-${i}`, { title: `Old ${i + 1}`, due: { date: '2026-10-01' } }))) }
  const view = (description: string, v: ShellListView) => ({
    description: `The today view (native-today-android D1): ${description}`,
    view: 'today',
    data: JSON.stringify(v),
    expect: {
      locked: v.locked, empty: v.empty?.title ?? null, tiles: v.tiles.map((t) => t.kind), cards: v.cards.map((c) => c.kind),
      sections: v.sections.map((s) => ({ id: s.id, title: s.title ?? null, count: s.count ?? null, rows: s.rows.length, more: s.more ?? 0, folded: s.folded ?? false, reorderable: s.reorderable })),
    },
  })
  return {
    'today-seeded.json': view('a late task with subtasks, a timed task with a passed deadline and a plain one; Up next, Done today and Late, the briefing and Close the day.', todayView(base([earlier, day], {
      glance: { done: 1, total: 3, next: byId('call'), late: 1, open: 3 },
      briefing: { mode: 'today', facts: [], open: 3, planned: 0 },
    }))),
    'today-empty.json': view('nothing due: the empty line, Close the day alone.', todayView(base([{ key: 'today', heading: null, rows: [] }], { glance: { done: 0, total: 0, next: null, late: 0, open: 0 } }))),
    'today-locked.json': view('a locked account: the title alone, nothing listed.', todayView(base([earlier, day], { locked: true }))),
    'today-paged.json': view(`an Earlier of 250 tasks: the first ${SECTION_PAGE} sent, the rest counted in more.`, todayView(base([many], { glance: { done: 0, total: 0, next: null, late: 250, open: 0 } }))),
  }
}

/**
 * native-lists-android D1, D2: the `list` view from the real builder (listView) over groups as
 * the list model hands them: Upcoming with its week and a day's events, a project with its
 * colour, a folded section, its completed tasks and its note, and a board (not native).
 * `expect` is what the native list draws.
 */
function listFixtures(): Record<string, unknown> {
  const row = (t: Task): ListRow => ({ task: t, depth: 0, parent: null, hasChildren: false, collapsed: false, breadcrumb: null })
  const projectMap = new Map([['home', { id: 'home', name: 'Zuhause', color: 'blue' }]]) as unknown as ListInput['projectMap']
  const progress = progressMap([...tasks, ...inboxed])
  const base = (list: ListInput['list'], route: string, title: string, groups: ListGroup[], extra: Partial<ListInput> = {}): ListInput => ({
    list, route, title, groups, today: TODAY, projectMap, labelMap: new Map(), progress, reorderable: () => false, earlierActions: false,
    fold: { view: list, collapsedGroups: new Set(), sectioned: list === 'project' }, locked: false, ...extra,
  })
  const byId = (id: string) => tasks.find((t) => t.id === id)!
  const view = (description: string, v: ShellListView) => ({
    description: `The list view (native-lists-android D1): ${description}`,
    view: 'list',
    data: JSON.stringify(v),
    expect: {
      native: v.native ?? true, ...(v.board ? { board: true } : {}), hue: v.hue ?? null, strip: (v.strip ?? []).map((d) => ({ id: d.id, count: d.count })), cards: v.cards.map((c) => c.kind),
      sections: v.sections.map((s) => ({ id: s.id, title: s.title ?? null, rows: s.rows.length, folded: s.folded ?? false, events: s.events?.length ?? 0, add: s.add ?? null })),
      // native-lists-polish: the header's button, the project's dot, the menu and the rows' folds.
      primary: v.primary?.label ?? null, mark: v.mark ?? null, menu: v.menu.map((a) => a.id),
      folds: v.sections.flatMap((s) => s.rows.filter((r) => r.fold).map((r) => ({ id: r.id, open: r.fold!.open }))),
      // native-row-details: the Detailed rows, their notes and how many facts they show.
      detailed: v.sections.flatMap((s) => s.rows.filter((r) => r.detailed).map((r) => ({ id: r.id, notes: r.notes ?? null, facts: r.facts.length }))),
      // full-task-titles: the rows whose title takes as many lines as it needs.
      ...(v.sections.some((s) => s.rows.some((r) => r.fullTitle)) ? { fullTitle: v.sections.flatMap((s) => s.rows.filter((r) => r.fullTitle).map((r) => r.id)) } : {}),
    },
  })
  const section = (id: string, name: string) => ({ id, name, project_id: 'home' }) as unknown as NonNullable<ListGroup['section']>
  return {
    'list-upcoming.json': view('Upcoming: tomorrow with two tasks and an event, the third day with one; the week counts them.', listView(base('upcoming', '/upcoming', 'Upcoming', [
      { key: '2026-10-23', heading: 'Tomorrow', rows: [row(byId('call')), row(byId('plain'))] },
      { key: '2026-10-25', heading: 'Sunday 25 October', rows: [row(byId('late'))] },
    ], { eventsFor: (key) => (key === '2026-10-23' ? [{ title: 'Dentist', when: '09:00–10:00' }] : undefined) }))),
    'list-project.json': view('a project: its colour and dot, a plain group with a parent and its subtask, a folded section, both taking an add, its completed tasks folded, its note, and its layouts in the menu.', listView(base('project', '/project/home', 'Zuhause', [
      { key: 'section:', heading: 'No section', section: null, rows: [{ ...row(byId('call')), hasChildren: true }, { ...row(byId('late')), depth: 1, parent: 'call' }] },
      { key: 'section:s-later', heading: 'Later', section: section('s-later', 'Later'), sectionCollapsed: true, rows: [row(byId('plain'))] },
    ], {
      color: 'blue', mark: 'blue', subtitle: '50% done', folds: true, sectionAdd: true, displayOptions: true, layouts: true,
      completed: { tasks: [task('was', { title: 'Paid the rent', completed_at: 1 })], open: false }, note: { title: 'Moving checklist', route: '/project/home' },
    }))),
    // project-notes-native D1: the project's notes as end cards after its tasks, and Show all.
    'list-project-notes.json': view('a project with its notes after its tasks: two notes and Show all, opening each note and Notes on the project.', listView(base('project', '/project/home', 'Zuhause', [
      { key: 'section:', heading: 'No section', section: null, rows: [row(byId('plain'))] },
    ], {
      color: 'blue', mark: 'blue', layouts: true,
      notes: { rows: [{ title: 'Questions for the movers', summary: 'Note · 2 h ago', route: '/notes/n-movers' }, { title: 'Paint ideas', summary: 'Note · 12 Dec', route: '/notes/n-paint' }], all: { title: 'Show all (7)', route: '/notes?project=home' } },
    }))),
    'list-inbox.json': view('the Inbox with a task and a folded parent: Process in the header.', listView(base('inbox', '/inbox', 'Inbox', [
      { key: 'all', heading: null, rows: [{ ...row(byId('plain')), hasChildren: true, collapsed: true }] },
    ], { folds: true, displayOptions: true, primary: { label: 'Process', icon: 'inbox', route: '/triage' } }))),
    // native-row-details: a shell that lists `row-details`, the Inbox in Detailed: the notes' start under the title, every fact.
    'list-detailed.json': view('the Inbox in Detailed rows with Show full task titles on: a task with notes, a start, an estimate, its energy, an assignee and an origin; a plain one.', listView(base('inbox', '/inbox', 'Inbox', [
      { key: 'all', heading: null, rows: [row(task('report', {
        title: 'Write the quarterly report', due: { date: TODAY }, deadline: '2026-10-30', start: '2026-10-20', estimate_minutes: 90, energy: 'deep', assignee_id: 'u1',
        origin: { kind: 'email', title: 'Q4 numbers' }, description: '## Outline\n- numbers from **finance**\n- notes from the offsite in Lisbon',
      } as Partial<Task>)), row(byId('plain'))] },
    ], { fullTitles: true, details: { layout: 'detailed', assignee: (t) => (t.assignee_id === 'u1' ? 'You' : null) }, dateTime: { order: 'DM', hour12: false, weekStart: 1 } as unknown as ListInput['dateTime'] }))),
    'list-board.json': view('a project shown as a board: the title alone, not native; the page shows.', notNative('Zuhause')),
    // native-board D1: a board in a shell that draws one, its columns as the sections, List among the layouts.
    'list-board-native.json': view('a project shown as a board, for a shell that draws one: its columns as the sections, each taking an add.', listView(base('project', '/project/home', 'Zuhause', boardGroups([
      { key: '', section: null, cards: [byId('call'), byId('late')] },
      { key: 's-doing', section: section('s-doing', 'Doing') as Section, cards: [byId('plain')] },
      { key: 's-done', section: section('s-done', 'Done') as Section, cards: [] },
    ]), { color: 'blue', mark: 'blue', sectionAdd: true, layouts: true, addSection: 'home', board: true }))),
  }
}

/**
 * The `sidebar` view (native-tablet-android D2) from the real builder: the seeded account's places,
 * favourites, a project tree with a sub-project, labels and a filter, and the same account locked.
 * The tablet's native sidebar (SidebarSurface, TabletShots) draws these.
 */
function sidebarFixtures(): Record<string, unknown> {
  const project = (id: string, name: string, color: string, parent: string | null = null, position = 0): Project =>
    ({ id, name, color, position, archived: false, parent_id: parent, created_at: 1, deleted_at: null }) as Project
  const projects = [project('home', 'Zuhause', 'blue', null, 0), project('garden', 'Garden', 'green', 'home', 0), project('work', 'Work', 'orange', null, 1), project('trip', 'Lisbon trip', 'violet', null, 2)]
  const input = (locked: boolean, sync?: SidebarInput['sync']): SidebarInput => ({
    primary: [
      { id: 'inbox', route: { view: 'inbox' }, label: 'Inbox', icon: 'inbox', count: 3 },
      { id: 'today', route: { view: 'today' }, label: 'Today', icon: 'calendar-check', count: 2 },
      { id: 'upcoming', route: { view: 'upcoming' }, label: 'Upcoming', icon: 'calendar-days' },
    ],
    more: [{ id: 'completed', route: { view: 'completed' }, label: 'Completed', icon: 'circle-check-big' }],
    favourites: [{ kind: 'project', id: 'work', item: projects[2] }],
    tree: buildProjectTree(projects),
    collapsed: new Set(),
    projectCounts: new Map([['home', 3], ['garden', 1], ['work', 4], ['trip', 6]]),
    labels: [{ id: 'l1', name: 'errand', color: 'green' } as Label, { id: 'l2', name: 'waiting', color: 'amber' } as Label],
    labelCounts: new Map([['l1', 2]]),
    views: [{ id: 'v1', name: 'Quick wins' } as View],
    viewCounts: new Map([['v1', { ok: true, count: 5 }]]),
    open: { more: false, projects: true, labels: true, filters: true },
    route: '/today',
    locked,
    sync,
  })
  const view = (description: string, locked: boolean, sync?: SidebarInput['sync']) => {
    const v = sidebarView(input(locked, sync))
    return {
      description: `The sidebar view (native-tablet-android D2): ${description}`,
      view: 'sidebar',
      data: JSON.stringify(v),
      expect: { destinations: v.destinations.map((d) => d.title), groups: v.groups.map((g) => ({ id: g.id, entries: g.entries.length, folded: g.folded ?? false })), selected: v.selected ?? null, locked: v.locked ?? false, status: v.status ?? null },
    }
  }
  return {
    'sidebar-seeded.json': view('the places with their counts, More folded, a favourite, a project with a sub-project, labels and a filter; Today selected.', false),
    'sidebar-locked.json': view('a locked encrypted account: the places and their counts only.', true),
    'sidebar-offline.json': view('the seeded places while the device is offline with changes waiting: the sync line (native-sidebar-sync).', false,
      { severity: 'warning', text: 'Offline · 2 pending', name: 'Offline · 2 pending. Last synced 09:41' }),
  }
}

/**
 * The `find` query (app-intents-engine D1) from the real function: Siri's "Find tasks" and the
 * task entities read these. Two tasks found by their words, and a locked account.
 */
function findFixtures(): Record<string, unknown> {
  const project = (id: string, name: string): Project =>
    ({ id, name, color: 'blue', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null }) as Project
  const task = (id: string, title: string, project_id: string | null, date?: string): Task =>
    ({ id, title, project_id, parent_id: null, due: date ? { date } : null, labels: [], completed_at: null, deleted_at: null }) as unknown as Task
  const tasks = [task('t-plumber', 'Call the plumber', 'home', '2026-12-16'), task('t-anna', 'Call Anna', 'work', '2026-12-15'), task('t-milk', 'Buy milk', null)]
  const projects = [project('home', 'Zuhause'), project('work', 'Work')]
  const entry = (description: string, query: ShellFindQuery, locked: boolean) => ({
    description: `The find query (app-intents-engine D1): ${description}`,
    view: 'find',
    args: JSON.stringify(query),
    data: JSON.stringify(findTasks(query, tasks, projects, locked)),
  })
  return {
    'find-found.json': entry('the open tasks whose title holds "call", by due day.', { text: 'call' }, false),
    'find-locked.json': entry('a locked encrypted account: nothing read.', { text: 'call' }, true),
  }
}

/** The `search` view (native-search D1): two tasks as native rows (an open one first), a project, and a locked account. */
function searchFixtures(): Record<string, unknown> {
  const home = { id: 'home', name: 'Home renovation', color: 'blue', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null } as unknown as Project
  const labels = [{ id: 'l-quick', name: 'quick', color: 'green', position: 0, created_at: 1, deleted_at: null }] as unknown as Label[]
  const tasks = [
    { id: 't-quotes', title: 'Get three quotes for the kitchen', project_id: 'home', parent_id: null, priority: 2, due: { date: TODAY }, labels: [], completed_at: null, deleted_at: null },
    { id: 't-old', title: 'Quotes from last year', project_id: null, parent_id: null, priority: 4, due: null, labels: [], completed_at: 1, deleted_at: null },
  ] as unknown as Task[]
  const input = { today: TODAY, projectMap: new Map([[home.id, home]]), labelMap: new Map(labels.map((l) => [l.id, l])), progress: new Map() }
  const entry = (description: string, text: string, locked: boolean) => ({
    description: `The search view (native-search D1): ${description}`,
    view: 'search',
    args: JSON.stringify({ text }),
    data: JSON.stringify(searchView(text, tasks, [home], labels, input, locked)),
  })
  return {
    'search.json': entry('"quot" finds an open task in Home renovation, then a done one.', 'quot', false),
    'search-places.json': entry('"ho" finds the project Home renovation.', 'ho', false),
    'search-locked.json': entry('a locked encrypted account: nothing read.', 'quot', true),
  }
}

/** The `task-sheet` view (native-task-sheet D1): one task's quick sheet, editable and read-only. */
function taskSheetFixtures(): Record<string, unknown> {
  const home = { id: 'home', name: 'Home', color: 'blue', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null } as unknown as Project
  const dateTime = resolveDateTime({ date_format: 'iso', time_format: '24h', week_start: 'mon' })
  const one = { id: 't-dentist', title: 'Call the dentist', project_id: 'home', parent_id: null, priority: 2, due: { date: '2026-10-23' }, labels: [], completed_at: null, deleted_at: null } as unknown as Task
  const entry = (description: string, readOnly: boolean, dayPicker = false) => ({
    description: `The task-sheet view (native-task-sheet D1): ${description}`,
    view: 'task-sheet',
    args: JSON.stringify({ id: one.id }),
    data: JSON.stringify(taskSheetView(one, { today: TODAY, dateTime, project: home, readOnly, dayPicker })),
  })
  return {
    'task-sheet.json': entry('a task due tomorrow in Home with priority 2: Tomorrow and P2 selected, Choose… and Move to project as web sheets.', false),
    'task-sheet-read-only.json': entry('the same task in a project shared read-only: values, no picks, no actions.', true),
    'task-sheet-day-picker.json': entry('the same task for a shell that lists day-picker (native-day-picker D1): Choose… as a month calendar from Monday, its day marked, More options for the web date sheet.', false, true),
  }
}

/** The `task-page` view (native-task-page D1): the native task page, editable and read-only. */
function taskPageFixtures(): Record<string, unknown> {
  const home = { id: 'home', name: 'Home', color: 'blue', position: 0, archived: false, parent_id: null, created_at: 1, deleted_at: null } as unknown as Project
  const dateTime = resolveDateTime({ date_format: 'iso', time_format: '24h', week_start: 'mon' })
  const one = { id: 't-quotes', title: 'Get three quotes', description: 'Ask Marco **first**.', project_id: 'home', parent_id: null, priority: 2, due: { date: '2026-10-23' }, labels: ['l-calls'], completed_at: null, deleted_at: null } as unknown as Task
  const labels = [{ id: 'l-calls', name: 'calls', color: '#16a34a' }] as unknown as Label[]
  const sub = (id: string, title: string, done: boolean) => ({ id, title, parent_id: one.id, priority: 4, completed_at: done ? 1 : null, deleted_at: null }) as unknown as Task
  const subtasks = [sub('s-call', 'Call the first', true), sub('s-compare', 'Compare prices', false)]
  const entry = (description: string, readOnly: boolean) => ({
    description: `The task-page view (native-task-page D1): ${description}`,
    view: 'task-page',
    args: JSON.stringify({ id: one.id }),
    data: JSON.stringify(taskPageView(one, { today: TODAY, dateTime, project: home, readOnly, labels, subtasks, reminders: 1, comments: 2, attachments: 0 })),
  })
  return {
    'task-page.json': entry('a task due tomorrow in Home, priority 2, a label, notes in plain Markdown, one reminder, two subtasks (one done) and two comments.', false),
    'task-page-read-only.json': entry('the same task in a project shared read-only: values, no picks, no circles, only More.', true),
  }
}

/** The Projects tab as a native list (native-projects D1): cards, places, New project and the menu. */
function projectsFixtures(): Record<string, unknown> {
  const project = (id: string, name: string, extra: Partial<Project> = {}) => ({ id, name, color: '#2563eb', parent_id: null, position: 1, archived: false, deleted_at: null, ...extra }) as unknown as Project
  const projects = [project('home', 'Zuhause'), project('kitchen', 'Küche', { parent_id: 'home' }), project('shop', 'Groceries', { position: 2, color: null } as unknown as Partial<Project>)]
  const rows = [task('quotes', { title: 'Get three quotes', project_id: 'kitchen', due: { date: TODAY } }), task('paint', { title: 'Paint', project_id: 'home' })]
  const summaries = new Map([['home', { open: 7, done: 2 }], ['shop', { open: 5, done: 0, area: true }]])
  const v = projectsView({ projects, tasks: rows, summaries, favourite: (id) => id === 'home', places: [{ id: 'notes', label: 'Notes', icon: 'notebook-pen', route: { view: 'notes' } }] })
  return {
    'list-projects.json': {
      description: 'The list view on /projects (native-projects D1): two top-level projects as cards (one pinned, with its progress and next task; one an area with its open count), Notes as a place, New project and the header menu. No sections.',
      view: 'list',
      data: JSON.stringify(v),
      expect: { projects: (v.projects ?? []).map((c) => ({ id: c.id, name: c.name, count: c.count ?? null, next: c.next ?? null, favourite: c.favourite ?? false, route: c.route, menu: c.menu.map((m) => m.project.action) })), places: (v.places ?? []).map((p) => p.route), create: v.create?.label ?? null, menu: (v.projectMenu ?? []).map((m) => m.project.action) },
    },
  }
}

/** The `quick-add` view (native-quick-add D1): a line's preview as the native sheet draws it. */
function quickAddFixtures(): Record<string, unknown> {
  const projects = [{ id: 'home', name: 'Home', color: '#2563eb' }, { id: 'work', name: 'Work' }]
  const labels = [{ id: 'l1', name: 'errand', color: '#16a34a' }]
  const dateTime = resolveDateTime({ date_format: 'iso', time_format: '24h', week_start: 'mon' })
  const context = (languages: string[]) => ({ today: TODAY, now: '08:00', languages, projects, weekStart: 1 })
  const preview = (description: string, line: ShellQuickAddLine, languages: string[] | null) => {
    const v: ShellQuickAddPreview = quickAddPreview({ line, context: languages ? context(languages) : null, projects, labels, today: TODAY, dateTime, locked: false, reminder: true })
    return {
      description: `The quick-add view (native-quick-add D1): ${description}`,
      view: 'quick-add',
      line: JSON.stringify(line),
      data: JSON.stringify(v),
      expect: { parsing: v.parsing, chips: v.chips.map((c) => ({ kind: c.kind, text: c.text })), spans: v.spans.length, dates: v.dates.map((d) => d.id), tools: v.tools.map((t) => ({ id: t.id, options: t.options.length })) },
    }
  }
  const line = (text: string, extra: Partial<ShellQuickAddLine> = {}): ShellQuickAddLine => ({ text, caret: text.length, route: '/', ...extra })
  return {
    'quick-add-en.json': preview('an English line with a date, a time, a priority and a project.', line('Call Sam tomorrow 9 p1 #Home'), ['en']),
    'quick-add-de.json': preview('a German line with a date and a label.', line('Zahnarzt anrufen morgen @errand'), ['de']),
    'quick-add-plain.json': preview('a line with a title alone: the dashed dates offered.', line('Water the plants'), ['en']),
    'quick-add-dismissed.json': preview('the date chip of a line dismissed: its words stay in the title.', line('Read Friday notes', { dismissed: [{ start: 5, end: 11 }] }), ['en']),
    'quick-add-off.json': preview('parsing off on this device: no tint, no chips.', line('Call Sam tomorrow'), null),
  }
}

/**
 * bridge-contract D4 to D7: messages of the version 2 channel, each way, that a shell and the
 * web app must read (`messages`, with what each carries), and messages each side drops or
 * answers `invalid` (`refused`, with why). Strings, as they cross the bridge.
 */
function channelFixtures(): Record<string, unknown> {
  const one = [task('a', { due: { date: TODAY, time: '18:00' } })]
  const counts = shellCounts(tabCountsOf(one, TODAY, 'me', false), one, TODAY, new Date(2026, 9, 22, 12, 0), { locked: false, titles: false })
  const m = (from: 'shell' | 'page', message: ShellChannelMessage, carries: string) => ({ from, message: JSON.stringify(message), carries })
  return {
    'channel-messages.json': {
      description: 'Version 2 channel messages (bridge-contract D4 to D7). from says who sends it; the receiver validates the envelope, then reads args or data with the definition CHANNEL names for name. Fields a side does not know are ignored; an error code it does not know reads as absent, and the request still failed.',
      version: CONTRACT_VERSION,
      messages: [
        m('shell', { v: 2, id: 'q-1', kind: 'query', name: 'counts' }, 'a one-off read of counts'),
        m('page', { v: 2, id: 'q-1', kind: 'answer', data: counts as unknown as Record<string, unknown> }, 'the answer to q-1: ShellCounts'),
        m('shell', { v: 2, id: 's-1', kind: 'subscribe', name: 'counts' }, 'a subscription: an answer, then pushes with the same id'),
        m('page', { v: 2, id: 's-1', kind: 'answer', seq: 0, data: counts as unknown as Record<string, unknown> }, 'the first value of s-1, seq 0'),
        m('page', { v: 2, id: 's-1', kind: 'push', name: 'counts', seq: 1, data: { ...counts, today: 2 } as unknown as Record<string, unknown> }, 'a later value of s-1; seq grows by one per push'),
        // tab-bar-places D6: the person's places, for a shell of contract version 3 or later.
        m('page', { v: 2, id: 's-1', kind: 'push', name: 'counts', seq: 2, data: { ...counts, bar: [{ id: 'inbox', icon: 'inbox', name: 'Inbox' }, { id: 'today', icon: 'today', name: 'Today' }, { id: 'calendar', icon: 'calendar', name: 'Calendar' }, { id: 'view:v1', icon: 'view', name: 'Next few days' }] } as unknown as Record<string, unknown> }, 'the person chose the bar: four places, each with its id, icon and name'),
        m('shell', { v: 2, id: 's-1', kind: 'unsubscribe' }, 'the end of s-1: no more pushes'),
        m('shell', { v: 2, id: 'q-2', kind: 'query', name: 'agenda' }, 'a view this web app does not know'),
        m('page', { v: 2, id: 'q-2', kind: 'answer', error: { code: 'invalid', message: 'unknown view agenda' } }, 'the answer to q-2: failed, invalid'),
        m('page', { v: 2, id: 'q-3', kind: 'answer', error: { code: 'teapot' as 'invalid' } }, 'a failure with a code this shell does not know: failed, no code'),
        m('page', { v: 2, id: 'e-1', kind: 'event', name: 'ready' }, 'the ready event: no data'),
        m('page', { v: 2, id: 'e-2', kind: 'event', name: 'navigated', data: { route: '/today', title: 'Today', canGoBack: false } }, 'the navigated event: ShellNavigated'),
        m('page', { v: 2, id: 'e-3', kind: 'event', name: 'locked', data: { future: true } }, 'the locked event with a field this shell does not know: read as locked'),
        m('shell', { v: 2, id: 'e-4', kind: 'event', name: 'hidden' }, 'the hidden event from the shell'),
        // native-chrome-android: the frame's messages.
        m('shell', { v: 2, id: 'e-5', kind: 'event', name: 'frame', data: { setting: true, hosted: true, insetBottom: 64 } }, 'the frame event: ShellFrame, Native screens on and drawing the chrome'),
        m('page', { v: 2, id: 'e-6', kind: 'event', name: 'navigated', data: { route: '/task/a', title: 'Call Mum', canGoBack: true, depth: 2, step: 'push', painted: false } }, 'a pushed page, before it is painted: the frame starts its push'),
        m('page', { v: 2, id: 'e-7', kind: 'event', name: 'navigated', data: { route: '/task/a', title: 'Call Mum', canGoBack: true, depth: 2, step: 'push', painted: true } }, 'the same page painted: the frame lets the snapshot go'),
        m('page', { v: 2, id: 'e-8', kind: 'event', name: 'chrome', data: { shown: true, minimised: true, add: false } }, 'the chrome event: ShellChrome, the bar minimised by scrolling, no add button on this page'),
        m('page', { v: 2, id: 'e-9', kind: 'event', name: 'frame-setting', data: { on: false } }, 'the frame-setting event: ShellFrameSetting, turned off in Settings'),
        m('shell', { v: 2, id: 'i-1', kind: 'intent', name: 'tab', args: { tab: 'inbox', hold: true } }, 'the tab intent: ShellTabPress, a hold on Inbox'),
        m('shell', { v: 2, id: 'i-2', kind: 'intent', name: 'navigate', args: { route: '/upcoming' } }, 'the navigate intent: ShellNavigate'),
        m('shell', { v: 2, id: 'i-3', kind: 'intent', name: 'back' }, 'the back intent: no args'),
        m('shell', { v: 2, id: 'i-4', kind: 'intent', name: 'open-drawer' }, 'the open-drawer intent'),
        m('shell', { v: 2, id: 'i-5', kind: 'intent', name: 'open-quick-add' }, 'the open-quick-add intent'),
        m('shell', { v: 2, id: 'i-6', kind: 'intent', name: 'item', args: { id: 'view:v1' } }, 'the item intent: ShellBarPress, a tap on a place of counts.bar'),
        m('page', { v: 2, id: 'i-1', kind: 'answer', data: { status: 'applied' } }, 'the answer to i-1: ShellIntentResult'),
      ],
    },
    'channel-refused.json': {
      description: 'Messages that do not follow the envelope (bridge-contract D4): the receiver acts on none of them. A request among them with a readable id is answered with error invalid; anything else is dropped and counted.',
      refused: [
        { message: 'not json', why: 'not JSON' },
        { message: '[]', why: 'not an object' },
        { message: JSON.stringify({ v: 1, id: 'x', kind: 'query', name: 'counts' }), why: 'v is not 2' },
        { message: JSON.stringify({ v: 2, kind: 'query', name: 'counts' }), why: 'no id' },
        { message: JSON.stringify({ v: 2, id: '', kind: 'query', name: 'counts' }), why: 'an empty id' },
        { message: JSON.stringify({ v: 2, id: 'x'.repeat(101), kind: 'query', name: 'counts' }), why: 'an id over 100 characters' },
        { message: JSON.stringify({ v: 2, id: 'x', kind: 'shout', name: 'counts' }), why: 'an unknown kind' },
        { message: JSON.stringify({ v: 2, id: 'x', kind: 'push', name: 'counts', data: [1] }), why: 'data is not an object' },
        { message: JSON.stringify({ v: 2, id: 'x', kind: 'push', name: 'counts', seq: 1.5, data: {} }), why: 'seq is not an integer' },
      ],
    },
  }
}

/**
 * native-kit D2: the `theme` event for OpenTodo's own themes (the stylesheet's roles, which the
 * shells' generated table also holds), Solarized on both sides (a palette whose colours the
 * derivation adapted to pass their contrast pairs), and a user's theme with its own shape and
 * type on the dark side, forced dark, in compact rows, at the Largest text size. `expect` names a few roles a shell checks.
 */
function themeFixtures(): Record<string, unknown> {
  const byte = (x: number) => Math.round(x * 255).toString(16).padStart(2, '0')
  const stylesheet = (kind: 'light' | 'dark'): ShellRoles => {
    const tokens = modeTokens(css, kind)
    return Object.fromEntries(NATIVE_ROLES.map((n) => {
      const c = parseRgba(tokens[n], (k) => tokens[k])
      return [roleName(n), toHex(c) + (c.a < 1 ? byte(c.a) : '')]
    }))
  }
  const doc = (id: string) => JSON.parse(readFileSync(path.join(__dirname, `theme/builtin/${id}.json`), 'utf8')) as ThemeDocument
  const applied = (d: ThemeDocument) => ({ ...deriveTheme(d), hash: 'fixture' })
  const user: ThemeDocument = { opentodoTheme: 1, id: 'night-study', name: 'Night study', author: '', licence: '', kind: 'dark',
    seeds: { canvas: '#14161c', surface: '#1b1e26', text: '#e6e1d6', accent: '#d9a441' }, shape: { radius: { card: 4 } }, type: { family: 'serif', list: 15 }, titleWeight: 600 }
  const pick = (r: ShellRoles) => ({ canvas: r.canvas, surface: r.surface, textStrong: r.textStrong, accent: r.accent, onAccent: r.onAccent, p1: r.p1 })
  const event = (description: string, t: ShellTheme) => ({
    description: `The theme event (native-kit D2): ${description}`,
    event: 'theme',
    data: JSON.stringify(t),
    expect: { side: t.side ?? null, density: t.density, typeface: t.typeface, listSize: t.listSize ?? null, titleWeight: t.titleWeight ?? null, textScale: t.textScale ?? null, radius: t.radius, roles: Object.keys(t.light).length, light: pick(t.light), dark: pick(t.dark) },
  })
  return {
    'theme-default.json': event("OpenTodo Light and Dark, emerald, comfortable rows, the system's side: the roles equal the shells' generated FallbackRoles.",
      nativeTheme({ themes: {}, mode: 'system', density: 'comfortable', shown: 'light', probe: stylesheet })),
    'theme-palette.json': event('Solarized Light and Dark, with the colours the derivation adapted to pass their pairs.',
      nativeTheme({ themes: { light: applied(doc('solarized-light')), dark: applied(doc('solarized-dark')) }, mode: 'system', density: 'comfortable', shown: 'dark', probe: stylesheet })),
    'theme-user.json': event("a user's dark theme with its own radius, a serif face, 15 px lists and bolder titles, forced dark in compact rows, on a device whose text size is Largest; the light side is OpenTodo's.",
      nativeTheme({ themes: { dark: applied(user) }, mode: 'dark', density: 'compact', shown: 'dark', probe: stylesheet, textScale: 1.5 })),
  }
}

/**
 * android-app-lock D1: the arguments appLock is called with, from the real calls (none reads the
 * state, `on` asks first and turns it on, `off` turns it off), and the answers the web app reads.
 */
async function appLockCalls() {
  const calls: unknown[][] = []
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.21.0', capabilities: ['app-lock'], appLock: (...args: unknown[]) => { calls.push(args); return 'on' } }
  await appLock()
  await appLock('on')
  await appLock('off')
  // A shell that does not list it is never called.
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.21.0', capabilities: [], appLock: (...args: unknown[]) => { calls.push(args); return 'on' } }
  const unlisted = await appLock('on')
  delete window.opentodoShell
  return {
    description: 'The app lock (android-app-lock): a shell that lists the capability takes appLock with one of calls (no argument: only read the state; on: ask for a fingerprint or the screen lock, then turn it on; off: turn it off) and answers one of answers, the state after the call. A shell without a screen lock does not list it.',
    capability: 'app-lock' satisfies ShellCapability,
    method: 'appLock',
    calls,
    answers: ['on', 'off'],
    unlisted,
  }
}

/**
 * apple-shortcuts D1, D3: the queue a shell answers readCaptures with, the ids the web app hands
 * back once they are tasks, and sign-out, which forgets the rest.
 */
async function captureQueue() {
  const queue: ShellCapture[] = [
    { id: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b', text: 'Remind me to call the dentist Friday at 10', createdAt: NOW - 3 * HOUR, source: 'siri' },
    { id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', text: 'Überweisung «Miete» ☎ 50% & more?', createdAt: NOW - 2 * HOUR, source: 'shortcut' },
    { id: 'c0ffee00-1234-4abc-8def-0123456789ab', text: 'Buy milk', createdAt: NOW - HOUR, source: 'siri' },
  ]
  const acks: string[] = []
  let forgotten = 0
  window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.27.0', capabilities: ['capture'], readCaptures: () => JSON.stringify(queue), ackCaptures: (json: string) => void acks.push(json), forgetCaptures: () => void forgotten++ }
  const read = await readCaptures()
  ackCaptures(read.slice(0, 2).map((c) => c.id))
  forgetShellData()
  delete window.opentodoShell
  return {
    description: 'Lines added with Siri or a Shortcut (apple-shortcuts): a shell that lists the capability answers readCaptures with queue, every line that waits, oldest first, at most limits.entries of at most limits.text characters. The web app makes each a task with the same id and hands the ids to ackCaptures as ack; the shell then keeps left. forgetCaptures, at sign-out, empties the queue. An id the shell does not know changes nothing.',
    capability: 'capture' satisfies ShellCapability,
    method: 'readCaptures',
    limits: { entries: 50, text: 500 },
    queue: JSON.stringify(read),
    ack: acks[0],
    left: read.slice(2).map((c) => c.id),
    forgotten,
  }
}

afterEach(() => {
  delete window.opentodoShell
})

describe('Android bridge fixtures', () => {
  it('are current (mobile/contract/fixtures)', async () => {
    // A date drops its year only within the current year, and the quick-add chip names tomorrow only on the day
    // before: the clock stays on one day of the fixtures' year that is not NOW's, whatever today is.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 15, 12, 0) })
    try {
    const want: Record<string, string> = { 'app-lock.json': text(await appLockCalls()), 'actions.json': text(actions()), 'external-links.json': text(externalLinks()), 'app-links.json': text(appLinks()), 'system-bars.json': text(systemBars()), 'save-file.json': text(saveFileCalls()), 'haptics.json': text(haptics()), 'capabilities.json': text(capabilities()), 'pull.json': text(pull()), 'painted.json': text(painted()), 'push-bridge.json': text(pushBridge()), 'apple-push-bridge.json': text(applePushBridge()), 'scroll-top.json': text(scrollTop()), 'root-back.json': text(rootBack()), 'quick-add-notification.json': text(quickAdd()), 'capture-queue.json': text(await captureQueue()), 'add-to-phone.json': text(await addToPhoneCalls()) }
    for (const [name, f] of Object.entries({ ...fixtures(), ...focusFixtures(), ...countsFixtures(), ...todayFixtures(), ...listFixtures(), ...quickAddFixtures(), ...taskSheetFixtures(), ...taskPageFixtures(), ...projectsFixtures(), ...sidebarFixtures(), ...findFixtures(), ...searchFixtures(), ...channelFixtures(), ...themeFixtures() })) want[name] = text(f)
    if (update) {
      mkdirSync(dir, { recursive: true })
      for (const [name, body] of Object.entries(want)) writeFileSync(path.join(dir, name), body)
    }
    for (const [name, body] of Object.entries(want)) {
      const file = path.join(dir, name)
      expect(existsSync(file) ? readFileSync(file, 'utf8') : '(missing)', `${name} is out of date: UPDATE_BRIDGE_FIXTURES=1 npx vitest run src/lib/shellBridge.fixture.test.ts`).toBe(body)
    }
    } finally {
      vi.useRealTimers()
    }
  })

  it('follow the bridge contract (mobile/contract/schema)', async () => {
    const json = (s: string) => JSON.parse(s) as unknown
    const captures = await captureQueue()
    expect(validate('ShellCaptures', json(captures.queue))).toBeNull()
    expect(validate('ShellCaptureIds', json(captures.ack))).toBeNull()
    expect(captures.forgotten).toBe(1)
    for (const [name, f] of Object.entries({ ...fixtures(), ...focusFixtures() }) as [string, { method?: string; payload?: string }][]) {
      const def = f.method && METHODS[f.method]
      if (def && f.payload !== undefined) expect(validate(def, json(f.payload)), name).toBeNull()
    }
    for (const h of systemBars().handed) expect(validate('ShellSystemBars', json(h.payload))).toBeNull()
    for (const r of systemBars().refused) expect(validate('ShellSystemBars', r === 'not json' ? r : json(r)), r).not.toBeNull()
    for (const c of saveFileCalls().calls) expect(validate('ShellFileChunk', json(c))).toBeNull()
    for (const r of saveFileCalls().refused) expect(validate('ShellFileChunk', r === 'not json' ? r : json(r)), r).not.toBeNull()
    for (const c of quickAdd().calls) expect(validate('ShellQuickAddRequest', json(c.json))).toBeNull()
    for (const k of haptics().kinds) expect(validate('ShellHaptic', k)).toBeNull()
    const push = pushBridge()
    expect(validate('ShellPushSubscription', push.subscription)).toBeNull()
    for (const e of push.errors) expect(validate('ShellPushError', e)).toBeNull()
    for (const st of push.states) expect(validate('ShellPushState', st)).toBeNull()
    const apple = applePushBridge()
    expect(validate('ShellApplePushRegistration', apple.registration)).toBeNull()
    expect(validate('ShellApplePushToken', apple.renewal)).toBeNull()
    expect(validate('ShellApplePushToken', apple.registration), 'a renewal never carries the due token').not.toBeNull()
    for (const e of apple.errors) expect(validate('ShellApplePushError', e)).toBeNull()
    for (const st of apple.states) expect(validate('ShellApplePushState', st)).toBeNull()
    expect(validate('ShellCapability', apple.capability)).toBeNull()
    const caps = capabilities()
    for (const c of [...caps.visibleOnly, ...caps.backgroundOnly, ...caps.both]) expect(validate('ShellCapability', c), c).toBeNull()
    expect(validate('ShellHaptic', haptics().unknown)).not.toBeNull()
  })

  it('theme events follow the contract (mobile/contract/schema/theme.json)', () => {
    for (const [name, f] of Object.entries(themeFixtures()) as [string, { data: string }][]) {
      const t = JSON.parse(f.data) as ShellTheme
      expect(validate('ShellTheme', t), name).toBeNull()
      expect(Object.keys(t.light), name).toEqual(NATIVE_ROLES.map(roleName))
      expect(Object.keys(t.dark), name).toEqual(NATIVE_ROLES.map(roleName))
    }
  })

  it('channel messages and views follow the contract (mobile/contract/schema/channel.json)', () => {
    for (const [name, f] of Object.entries(countsFixtures()) as [string, { data: string }][]) expect(validate('ShellCounts', JSON.parse(f.data)), name).toBeNull()
    for (const [name, f] of Object.entries({ ...todayFixtures(), ...listFixtures() }) as [string, { data: string }][]) expect(validate('ShellListView', JSON.parse(f.data)), name).toBeNull()
    for (const [name, f] of Object.entries(sidebarFixtures()) as [string, { data: string }][]) expect(validate('ShellSidebarView', JSON.parse(f.data)), name).toBeNull()
    for (const [name, f] of Object.entries(findFixtures()) as [string, { data: string; args: string }][]) {
      expect(validate('ShellFound', JSON.parse(f.data)), name).toBeNull()
      expect(validate('ShellFindQuery', JSON.parse(f.args)), name).toBeNull()
    }
    for (const [name, f] of Object.entries(searchFixtures()) as [string, { data: string; args: string }][]) {
      expect(validate('ShellSearchResults', JSON.parse(f.data)), name).toBeNull()
      expect(validate('ShellSearchQuery', JSON.parse(f.args)), name).toBeNull()
    }
    for (const [name, f] of Object.entries(quickAddFixtures()) as [string, { data: string; line: string }][]) {
      expect(validate('ShellQuickAddPreview', JSON.parse(f.data)), name).toBeNull()
      expect(validate('ShellQuickAddLine', JSON.parse(f.line)), name).toBeNull()
    }
    for (const [name, f] of Object.entries(taskSheetFixtures()) as [string, { data: string; args: string }][]) {
      expect(validate('ShellTaskSheet', JSON.parse(f.data)), name).toBeNull()
      expect(validate('ShellTaskRef', JSON.parse(f.args)), name).toBeNull()
    }
    for (const [name, f] of Object.entries(taskPageFixtures()) as [string, { data: string; args: string }][]) {
      expect(validate('ShellTaskPage', JSON.parse(f.data)), name).toBeNull()
      expect(validate('ShellTaskRef', JSON.parse(f.args)), name).toBeNull()
    }
    for (const [name, f] of Object.entries(projectsFixtures()) as [string, { data: string }][]) expect(validate('ShellListView', JSON.parse(f.data)), name).toBeNull()
    const ch = channelFixtures()
    const known = (code: unknown) => validate('ShellChannelErrorCode', code) === null
    for (const { message } of (ch['channel-messages.json'] as { messages: { message: string }[] }).messages) {
      const msg = JSON.parse(message) as ShellChannelMessage
      // An unknown error code is the one tolerated difference: it reads as absent.
      const strict = msg.error && !known(msg.error.code) ? { ...msg, error: { ...msg.error, code: undefined } } : msg
      expect(validate('ShellChannelMessage', JSON.parse(JSON.stringify(strict))), message).toBeNull()
      const entry = msg.name ? (msg.kind === 'event' ? CHANNEL.events : CHANNEL.views)[msg.name] : undefined
      if (entry?.data && msg.data && !('future' in msg.data)) expect(validate(entry.data, msg.data), message).toBeNull()
      const intent = msg.kind === 'intent' ? CHANNEL.intents[msg.name!] : undefined
      if (msg.kind === 'intent') expect(intent, message).toBeDefined()
      if (intent?.args) expect(validate(intent.args, msg.args), message).toBeNull()
    }
    for (const { message, why } of (ch['channel-refused.json'] as { refused: { message: string; why: string }[] }).refused) {
      let v: unknown
      try { v = JSON.parse(message) } catch { continue }
      expect(validate('ShellChannelMessage', v), why).not.toBeNull()
    }
  })

  it('the web app reads every quick-add reply address back as add', () => {
    for (const r of quickAdd().replies) {
      if (r.path) expect(shellUrlAction(r.path.slice(1))).toEqual({ kind: 'add', text: r.text.trim(), id: r.id })
      if (r.open) expect(shellUrlAction(r.open.slice(1))).toEqual({ kind: 'add', text: r.text.trim() })
    }
  })

  it('the web app reads every push answer of the fixture, and calls the methods only with the capability', async () => {
    const f = pushBridge()
    expect(parsePushSubscription(JSON.stringify(f.subscription))).toEqual(f.subscription)
    for (const error of f.errors) expect(parsePushSubscription(JSON.stringify({ error }))).toEqual({ error })
    for (const state of f.states) expect(parsePushState(JSON.stringify(state))).toEqual(state)
    // Malformed answers: no subscription, and a state that changes nothing.
    for (const bad of ['not json', 'null', '[]', '{}', '{"error":"other"}', JSON.stringify({ ...f.subscription, endpoint: 'http://ntfy.example/x' }), JSON.stringify({ ...f.subscription, auth: '' })]) expect(parsePushSubscription(bad)).toEqual({ error: 'failed' })
    for (const bad of ['not json', '{}', '{"available":true}', '{"available":true,"registered":true}', '{"available":"yes","registered":false}']) expect(parsePushState(bad)).toBeNull()
    const called: string[] = []
    const bridge = (capabilities: string[]): OpenTodoShell => ({
      bridge: 1, platform: 'android', app: '1.7.0', capabilities,
      pushSubscribe: (key) => { called.push(`pushSubscribe:${key}`); return JSON.stringify(f.subscription) },
      pushState: async () => { called.push('pushState'); return JSON.stringify(f.states[2]) },
      pushUnsubscribe: () => void called.push('pushUnsubscribe'),
    })
    window.opentodoShell = bridge(['reminders'])
    expect(await pushSubscribe('key')).toEqual({ error: 'failed' })
    expect(await pushState()).toBeNull()
    expect(pushUnsubscribe()).toBe(false)
    expect(called).toEqual([])
    window.opentodoShell = bridge([f.capability])
    expect(await pushSubscribe('key')).toEqual(f.subscription)
    expect(await pushState()).toEqual(f.states[2])
    expect(pushUnsubscribe()).toBe(true)
    expect(called).toEqual(['pushSubscribe:key', 'pushState', 'pushUnsubscribe'])
  })

  it('the web app reads every answer of the iPhone\'s push methods, and a malformed one changes nothing', () => {
    const f = applePushBridge()
    expect(parseAppleRegistration(JSON.stringify(f.registration))).toEqual(f.registration)
    expect(parseAppleToken(JSON.stringify(f.renewal))).toEqual(f.renewal)
    for (const error of f.errors) expect(parseAppleRegistration(JSON.stringify({ error }))).toEqual({ error })
    for (const state of f.states) expect(parseAppleState(JSON.stringify(state))).toEqual(state)
    for (const bad of ['not json', 'null', '{}', JSON.stringify(f.renewal), JSON.stringify({ ...f.registration, environment: 'beta' })]) expect(parseAppleRegistration(bad)).toEqual({ error: 'failed' })
    for (const bad of ['not json', '{}', '{"available":true}']) expect(parseAppleState(bad)).toBeNull()
  })

  it('every address the shell opens is read back by the web app', () => {
    const a = actions()
    for (const r of [...a.reminderActions, ...a.locationActions]) expect(shellUrlAction(new URL(r.path, 'https://x').search)).toEqual({ kind: 'reminder', id: r.id, action: r.action, ...('at' in r ? { at: r.at } : {}) })
    expect(shellUrlAction(new URL(a.quickAdd.path, 'https://x').search)).toEqual({ kind: 'add', text: '' })
    for (const c of a.completePaths) {
      const on = Object.fromEntries(c.taskIds.filter((t) => t.includes('@')).map((t) => t.split('@')))
      const ids = c.taskIds.map((t) => t.split('@')[0])
      expect(shellUrlAction(new URL(c.path, 'https://x').search)).toEqual(Object.keys(on).length ? { kind: 'complete', ids, on } : { kind: 'complete', ids })
    }
    for (const c of a.calendarPaths) expect(parseRoute(c.path)).toEqual(c.route)
    for (const f of a.focusActions) { const u = new URL(f.path, 'https://x'); expect(shellUrlAction(u.search, u.pathname)).toEqual({ kind: 'focus', action: f.action }) }
  })
})
