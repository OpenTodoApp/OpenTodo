// A deliberately tiny history-based router: the app has a handful of views and
// every extra kilobyte matters on a low-end phone.
import { useMemo, useSyncExternalStore } from 'react'
import { readCalendarMode } from '../lib/calendarMode'
import { readString } from '../lib/deviceStorage'
import { resettable } from '../lib/moduleState'
import { displayTargetPath, parseDisplayOptions, parseDisplayTarget, serializeDisplayOptions, type DisplayOptions, type DisplayTarget } from './display/displayOptions'
import { afterOverlayPops } from '../ui'
import type { DashboardPeriod } from '../lib/stats'

/** The periods `/stats?period=` accepts: lib/stats.ts PERIOD_KINDS, kept here so the router does not load Statistics (router.test.ts pins them equal). */
export const STATS_PERIODS: readonly DashboardPeriod[] = ['today', 'this-week', 'this-month', 'this-quarter', 'this-year', 'last-week']

export type Route =
  | { view: 'inbox' }
  | { view: 'today' }
  | { view: 'upcoming' }
  | { view: 'someday' }
  // Anytime (fewer-destinations D1): `first` lists each project's next action, the list once called Next, at /anytime/first;
  // left out, the choice last made on this device.
  | { view: 'anytime'; first?: boolean }
  | { view: 'day'; date?: string }
  | { view: 'week'; date?: string }
  | { view: 'month'; date?: string }
  // The Calendar's Quarter mode (quarter-view-and-plan-spans): the calendar quarter of `date`, this quarter when absent.
  | { view: 'quarter'; date?: string }
  // The Calendar's Plan mode (planner-view D1): the span starts on `date`, today when absent.
  | { view: 'plan'; date?: string }
  | { view: 'completed' }
  | { view: 'assigned' }
  | { view: 'project'; id: string }
  | { view: 'task'; id: string; asTask?: boolean }
  | { view: 'label'; id: string }
  | { view: 'labels' }
  // Saved locations (task-locations, the `place` entity): /locations, and /location/<id> lists the open tasks linked to one.
  | { view: 'places' }
  | { view: 'place'; id: string }
  // Nearby (nearby-tasks): /nearby, the open tasks around this device.
  | { view: 'nearby' }
  // Routines (routines-editor; automation-rules before): /routines, /routines/runs
  // the Runs tab; the editor page (routines-editor-page D1) at /routines/new
  // (/routines#new before) and /routines/<id>, ?run=<run> one run on it; /rules is
  // the old address. The starters (routines-starters D5): /routines/starters and
  // /routines/starters/<slug>.
  | { view: 'rules'; create?: boolean; tab?: 'runs'; id?: string; run?: string; starters?: boolean; starter?: string; describe?: boolean
    /** The routines of one project (routines-shared D12): the list filtered, or a new routine of it. */
    project?: string }
  // All projects (sidebar-favourites D6): /projects, and /projects#archived with the archived projects open.
  | { view: 'projects'; archived?: boolean }
  | { view: 'filter'; q?: string }
  | { view: 'views' }
  | { view: 'view'; id: string }
  // A settings section, or one of its sub-pages at /settings/<section>/<page> (settings-subpages).
  | { view: 'settings'; section?: SettingsSectionId; page?: string; anchor?: string }
  // The theme editor (theme-editor D3): /settings/appearance/themes/<id>, a Settings sub-page.
  | { view: 'theme-editor'; id: string }
  | { view: 'import' }
  | { view: 'invite'; token: string }
  | { view: 'project-invite'; token: string }
  // A workspace invite link (workspaces): /invite/w/<token>.
  | { view: 'workspace-invite'; token: string }
  | { view: 'reset'; token: string }
  // The link that confirms a new sign-in email (settings-refresh D10).
  | { view: 'confirm-email'; token: string }
  | { view: 'triage' }
  | { view: 'forgot' }
  | { view: 'verify'; token: string }
  | { view: 'public'; token: string }
  | { view: 'share' }
  | { view: 'trash' }
  | { view: 'feed' }
  // A workspace's activity (workspace-activity): /workspaces/<id>/activity.
  | { view: 'workspace-activity'; id: string }
  | { view: 'ask' }
  | { view: 'help'; page?: string; q?: string }
  // A chrome-free display of one view (display-mode): /display[/today|/upcoming|/project/<id>|/view/<id>]?<options>.
  | { view: 'display'; target: DisplayTarget; options: DisplayOptions }
  // Weekly review and Statistics (stats-and-review).
  | { view: 'review'; step?: string }
  /** `period`: Statistics opened on a period by address, not remembered (statistics-time-entries D7). */
  | { view: 'stats'; period?: DashboardPeriod }
  // Habits (habits-home D9): the habits screen, while Habits is on.
  | { view: 'habits'; id?: string; partner?: string }
  // Goals (OpenSpec change goals): the goals screen and per-goal page, while Goals is on.
  | { view: 'goals'; id?: string }
  // People (OpenSpec change people): everybody, or one person's page.
  | { view: 'people'; id?: string }
  // Waiting (method-views): a built-in view, listed on the Views page (fewer-destinations D2).
  | { view: 'waiting' }
  // Focus (focus-mode D7): one task and a timer; /focus takes the first task of today's focus.
  | { view: 'focus'; id?: string }
  // Notes (notes-overview D7): every note, /notes/<id> one standalone note; `create` (/notes?new=1) starts a new note.
  // `graph` (notes-graph-page D1): the Graph mode, ?view=graph; left out, the mode last shown on this device.
  // `stream` (notes-stream D1): the Stream mode, ?view=stream. `list` (notes-sheets D1): the List, ?view=list; /notes alone is the Sheets.
  // `resurface` (notes-resurface D4): /notes/resurface, a few older notes one at a time.
  | { view: 'notes'; id?: string; create?: boolean; graph?: boolean; stream?: boolean; list?: boolean; day?: string; resurface?: boolean; journal?: boolean }

/**
 * Whether a view offers quick add, which decides the floating add button on a
 * phone. Screens with nothing to add a task to (Settings and its sub-pages, the
 * theme editor, Import, Help, the feeds, statistics, sign-in links) leave the
 * button out: there it would only cover the ends of rows and form fields. Every
 * view is listed, so a new one has to decide. The rituals that keep nothing else
 * on screen, Focus and Close the day, leave it out too (no-layout-jump), and so
 * does every screen whose own action ends the page: see `offersQuickAdd`.
 */
export const VIEW_QUICK_ADD: Readonly<Record<Route['view'], boolean>> = {
  inbox: true, today: true, upcoming: true, someday: true, anytime: true,
  day: true, week: true, month: true, quarter: true, plan: true,
  completed: true, assigned: true, project: true, task: true, label: true, labels: true,
  places: true, place: true, nearby: false, projects: true, filter: true, views: true, view: true,
  triage: false, review: true, waiting: true, focus: false, notes: true,
  rules: false, settings: false, 'theme-editor': false, import: false, help: false,
  invite: false, 'project-invite': false, 'workspace-invite': false, reset: false,
  'confirm-email': false, forgot: false, verify: false, public: false, share: false,
  trash: false, feed: false, 'workspace-activity': false, ask: false, display: false, stats: false, habits: false, goals: false, people: false,
}

/**
 * Whether the route's screen offers quick add (VIEW_QUICK_ADD). One rule for the
 * screens that end in their own action (phone-fab-clearance): no add button, since
 * it would stand on that action. Those are the guided reviews, the weekly review's
 * steps and Close the day, with Back and Next under the step; the Monthly look is a
 * list with its action in the header and keeps the button.
 */
export function offersQuickAdd(r: Route): boolean {
  if (r.view === 'review') return r.step === 'monthly'
  // Resurface ends in its own three choices (notes-resurface D4).
  if (r.view === 'notes') return !r.id && !r.day && !r.resurface && !r.journal
  // On the Habits list the button starts a habit (phone-steady-places D1); a habit's page has none.
  if (r.view === 'habits') return !r.id && !r.partner
  // On All people it adds a person (people D6), on a person's page something with them (person-page D2).
  if (r.view === 'people') return true
  return VIEW_QUICK_ADD[r.view]
}

/** Settings sections, each at /settings/<id> (settings-navigation), in list order (workspaces added Workspaces, settings-features-section Features; settings-regroup made Language and region a page of Account and set About apart). */
export const SETTINGS_SECTION_IDS = [
  'account', 'appearance',
  'today', 'general', 'notifications', 'capture', 'features',
  'workspaces', 'ai', 'integrations', 'data',
  'people', 'server',
  'about',
] as const

/** From here the section list is the left column and a section is open beside it (settings-navigation "Settings overview"). */
export const SETTINGS_TWO_COLUMN_QUERY = '(min-width: 64rem)'

export type SettingsSectionId = (typeof SETTINGS_SECTION_IDS)[number]

/**
 * Section ids of earlier layouts, opened as the section or sub-page that now
 * holds their content, at the anchor of that content (settings-navigation "Legacy
 * settings addresses"). The address is replaced in place.
 */
export const LEGACY_SETTINGS_IDS: Readonly<Record<string, { section: SettingsSectionId; page?: string; anchor?: string }>> = {
  security: { section: 'account', page: 'security' },
  encryption: { section: 'account', page: 'security', anchor: 'encryption' },
  activity: { section: 'account', page: 'security', anchor: 'sessions' },
  preferences: { section: 'general' },
  projects: { section: 'data', anchor: 'projects' },
  admin: { section: 'people' },
  access: { section: 'people', page: 'access-policies' },
  backups: { section: 'server', page: 'backups' },
  // settings-regroup D1: Language and region is a page of Account.
  language: { section: 'account', page: 'language' },
}

/**
 * Sub-pages folded into one another (settings-calm D2): the old `<section>/<page>` address
 * opens the page that now holds its cards, and the address is replaced in place.
 */
export const LEGACY_SUBPAGES: Readonly<Record<string, string>> = {
  'appearance/sidebar': 'appearance/layout',
  'appearance/task-details': 'appearance/layout',
  'language/date-time': 'account/language',
  'language/calendar': 'account/language',
  // settings-regroup D1: the features' own settings moved from General to Features.
  'general/focus': 'features/focus',
  'general/notes': 'features/notes',
  'general/maps': 'features/maps',
  // settings-see-and-try: the start view, briefing, day parts and Today limit are the Today page.
  'general/start': 'today/day',
  'general/priorities': 'general/tasks#priorities-heading',
  'general/keyboard': 'general/tasks#keyboard-heading',
  'integrations/caldav': 'integrations/calendars',
  'integrations/calendar-feeds': 'integrations/calendars',
  'integrations/calendar-sync': 'integrations/calendars',
  'server/maps': 'server/defaults',
  'server/task-lists': 'server/defaults',
  'account/activity': 'account/security',
  'account/encryption': 'account/security',
  'integrations/assistant': 'ai/assistant',
  // ai-settings-clarity D2: four AI pages; tokens back under Integrations, this device's rows on the Assistant page.
  'integrations/mcp': 'ai/apps',
  'ai/mcp': 'ai/apps',
  'ai/device': 'ai/assistant#assistant-device',
  'ai/tokens': 'integrations/tokens',
}

function isSettingsSection(s: string | undefined): s is SettingsSectionId {
  return (SETTINGS_SECTION_IDS as readonly string[]).includes(s ?? '')
}

export function parseRoute(pathname: string): Route {
  const [address, hash = ''] = pathname.split('#')
  const [path, query = ''] = address.split('?')
  const parts = path.split('/').filter(Boolean)
  switch (parts[0]) {
    case undefined:
    case 'inbox':
      return { view: 'inbox' }
    case 'today':
      return { view: 'today' }
    case 'upcoming':
      return { view: 'upcoming' }
    case 'someday':
      return { view: 'someday' }
    case 'anytime':
      return parts[1] === 'first' ? { view: 'anytime', first: true } : { view: 'anytime' }
    // The list once called Next (fewer-destinations D1): Anytime with First task per project.
    case 'next':
      return { view: 'anytime', first: true }
    // The Loop home's addresses (fewer-destinations D4) and the Daily check's (D5) open Today.
    case 'loop':
      return { view: 'today' }
    case 'completed':
      return { view: 'completed' }
    case 'assigned':
      return { view: 'assigned' }
    case 'day':
    case 'week':
    case 'month':
    case 'quarter':
    case 'plan':
      // An optional anchor date; anything that is not YYYY-MM-DD means "today".
      return parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) ? { view: parts[0], date: parts[1] } : { view: parts[0] }
    // The Calendar's Year range is gone (fewer-destinations D6): its address opens Month on the same day.
    case 'year':
      return parts[1] && /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) ? { view: 'month', date: parts[1] } : { view: 'month' }
    case 'calendar':
      // One Calendar destination (ux-overhaul): Day, Week, Month, Quarter or Plan as last used on this device.
      return { view: readCalendarMode() }
    case 'settings':
      // /settings/import is the import screen; an unknown section shows the overview.
      if (parts[1] === 'import') return { view: 'import' }
      if (parts[1] && parts[1] in LEGACY_SETTINGS_IDS) { const l = LEGACY_SETTINGS_IDS[parts[1]]; return { view: 'settings', section: l.section, ...(l.page ? { page: l.page } : {}), ...(l.anchor ? { anchor: l.anchor } : {}) } }
      // A sub-page id is checked against the section table by the Settings screen (settings-subpages).
      // General → Features became its own section (settings-features-section D4).
      if (parts[1] === 'general' && parts[2] === 'features') return { view: 'settings', section: 'features', page: 'all' }
      if (parts[1] && parts[2] && `${parts[1]}/${parts[2]}` in LEGACY_SUBPAGES) {
        const [target, anchor] = LEGACY_SUBPAGES[`${parts[1]}/${parts[2]}`].split('#')
        const [s, p] = target.split('/')
        return { view: 'settings', section: s as SettingsSectionId, page: p, ...(anchor ? { anchor } : {}) }
      }
      if (!isSettingsSection(parts[1])) return { view: 'settings' }
      if (parts[1] === 'appearance' && parts[2] === 'themes' && parts[3] && /^[a-z0-9-]{1,64}$/.test(parts[3])) return { view: 'theme-editor', id: parts[3] }
      return parts[2] && /^[a-z][a-z-]*$/.test(parts[2]) ? { view: 'settings', section: parts[1], page: parts[2] } : { view: 'settings', section: parts[1] }
    case 'labels':
      return { view: 'labels' }
    case 'locations':
      return { view: 'places' }
    case 'nearby':
      return { view: 'nearby' }
    case 'rules':
    case 'routines':
    {
      // ?project=<id>: the routines of one project, or a new one of it (routines-shared D12).
      const project = new URLSearchParams(query).get('project')
      const inProject = project && /^[\w-]{1,64}$/.test(project) ? { project } : {}
      if (hash === 'new' || parts[1] === 'new') return { view: 'rules', create: true, ...inProject }
      // /routines/describe: the Routines page with Describe it open (routines-describe-it).
      if (parts[1] === 'describe') return { view: 'rules', describe: true }
      if (parts[1] === 'starters') return parts[2] && /^[a-z0-9-]{1,64}$/.test(parts[2]) ? { view: 'rules', starters: true, starter: parts[2] } : { view: 'rules', starters: true }
      // ?run=<id>: a run opened from a notification, a channel message or an email.
      const run = new URLSearchParams(query).get('run')
      const base: Route = parts[1] === 'runs' ? { view: 'rules', tab: 'runs' } : parts[1] && /^[\w-]{1,64}$/.test(parts[1]) ? { view: 'rules', id: parts[1] } : { view: 'rules', ...inProject }
      return run && /^[\w-]{1,64}$/.test(run) ? { ...base, run } as Route : base
    }
    case 'location':
      return parts[1] ? { view: 'place', id: parts[1] } : { view: 'places' }
    case 'projects':
      return hash === 'archived' ? { view: 'projects', archived: true } : { view: 'projects' }
    case 'filter': {
      // The address before views-and-display, replaced by /views/new.
      // An initial query from the command palette (search-and-command-palette D4).
      const q = new URLSearchParams(query).get('q') ?? undefined
      return q ? { view: 'filter', q } : { view: 'filter' }
    }
    case 'share':
      return { view: 'share' }
    case 'trash':
      return { view: 'trash' }
    case 'workspaces':
      return parts[1] && parts[2] === 'activity' ? { view: 'workspace-activity', id: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'updates':
    case 'activity':
      // "Updates" (ux-overhaul vocabulary); /activity is the old address.
      return { view: 'feed' }
    case 'ask':
      return { view: 'ask' }
    case 'help': {
      // In-app Help (user-documentation): /help, /help/<guide>, /help?q=<topic>.
      const q = new URLSearchParams(query).get('q') ?? undefined
      return { view: 'help', ...(parts[1] ? { page: safeDecode(parts[1]) } : {}), ...(q ? { q } : {}) }
    }
    case 'views': {
      // Views (views-and-display D1): /views, /views/new (the New view page, with an
      // initial query from the command palette) and /views/<id>.
      if (parts[1] === 'new') {
        const q = new URLSearchParams(query).get('q') ?? undefined
        return q ? { view: 'filter', q } : { view: 'filter' }
      }
      return parts[1] ? { view: 'view', id: parts[1] } : { view: 'views' }
    }
    case 'view':
      // The address before views-and-display, replaced by /views/<id>.
      return parts[1] ? { view: 'view', id: parts[1] } : { view: 'views' }
    case 'project':
      return parts[1] ? { view: 'project', id: parts[1] } : { view: 'inbox' }
    case 'task':
      // The expanded task page (ux-overhaul, app-shell "Panel width and expansion").
      // ?as=task: a habit's full task page, from its habit page's menu (habits-polish D3).
      if (!parts[1]) return { view: 'inbox' }
      return new URLSearchParams(query).get('as') === 'task' ? { view: 'task', id: parts[1], asTask: true } : { view: 'task', id: parts[1] }
    case 'invite':
      // /invite/p/<token> is a project invite link (project-invite-links).
      if (parts[1] === 'p') return parts[2] ? { view: 'project-invite', token: safeDecode(parts[2]) } : { view: 'inbox' }
      if (parts[1] === 'w') return parts[2] ? { view: 'workspace-invite', token: safeDecode(parts[2]) } : { view: 'inbox' }
      // The secret is URL-safe base64; decode defensively in case a mail client encoded it.
      return parts[1] ? { view: 'invite', token: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'reset':
      // Password reset link from an administrator or `opentodo reset-owner-password`.
      return parts[1] ? { view: 'reset', token: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'confirm-email':
      return parts[1] ? { view: 'confirm-email', token: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'triage':
      // Process the Inbox one task at a time (inbox-triage).
      return { view: 'triage' }
    case 'forgot':
      // Self-service password reset request (outgoing-email).
      return { view: 'forgot' }
    case 'verify':
      // Emailed sign-up confirmation (outgoing-email); completes only on the button.
      return parts[1] ? { view: 'verify', token: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'public':
      // A public link to a project's list (public-links): no sign-in, no sync.
      return parts[1] ? { view: 'public', token: safeDecode(parts[1]) } : { view: 'inbox' }
    case 'label':
      return parts[1] ? { view: 'label', id: parts[1] } : { view: 'labels' }
    case 'display':
      // Display mode (display-mode D2): an unknown target shows Today; options come from the query.
      return { view: 'display', target: parseDisplayTarget(parts.slice(1)) ?? { kind: 'today' }, options: parseDisplayOptions(query) }
    // The weekly review and the statistics (stats-and-review).
    case 'review':
      if (parts[1] === 'daily') return { view: 'today' }
      return parts[1] ? { view: 'review', step: parts[1] } : { view: 'review' }
    case 'waiting':
      return { view: 'waiting' }
    case 'stats': {
      const period = new URLSearchParams(query).get('period')
      return STATS_PERIODS.includes(period as DashboardPeriod) ? { view: 'stats', period: period as DashboardPeriod } : { view: 'stats' }
    }
    case 'habits':
      // /habits/<id>: a habit's own page (habits-polish D3).
      // /habits/with/<id>: a habit partner (habit-partners).
      if (parts[1] === 'with' && parts[2] && /^[\w-]{1,64}$/.test(parts[2])) return { view: 'habits', partner: parts[2] }
      return parts[1] && /^[\w-]{1,64}$/.test(parts[1]) ? { view: 'habits', id: parts[1] } : { view: 'habits' }
    case 'goals':
      return parts[1] && /^[\w-]{1,64}$/.test(parts[1]) ? { view: 'goals', id: parts[1] } : { view: 'goals' }
    case 'people':
      return parts[1] && /^[\w-]{1,64}$/.test(parts[1]) ? { view: 'people', id: parts[1] } : { view: 'people' }
    case 'focus':
      return parts[1] ? { view: 'focus', id: safeDecode(parts[1]) } : { view: 'focus' }
    case 'notes': {
      const v = new URLSearchParams(query).get('view')
      const graph = v === 'graph' ? { graph: true } : v === 'stream' ? { stream: true } : v === 'list' ? { list: true } : {}
      // A daily note (daily-notes D5): /notes/day/YYYY-MM-DD.
      if (parts[1] === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(parts[2] ?? '')) return { view: 'notes', day: parts[2], ...graph }
      if (parts[1] === 'resurface' && !parts[2]) return { view: 'notes', resurface: true }
      // The journal (note-journal D1): the daily notes, newest first, beside the list.
      if (parts[1] === 'journal' && !parts[2]) return { view: 'notes', journal: true, ...graph }
      return parts[1] ? { view: 'notes', id: safeDecode(parts[1]), ...graph } : { view: 'notes', ...graph }
    }
    default:
      return { view: 'inbox' }
  }
}

/**
 * Old and alias addresses (`/activity`, `/calendar`, earlier settings ids) open
 * their page under its current address, replacing the entry (no extra history).
 */
export function canonicalPath(pathname: string): string | null {
  const [path] = pathname.split('?')
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'activity' || parts[0] === 'calendar' || parts[0] === 'rules') return routePath(parseRoute(path))
  // The places folded into others (fewer-destinations): Next into Anytime, the Loop home and the Daily check into Today, Year into Month.
  if (parts[0] === 'next' || parts[0] === 'loop' || parts[0] === 'year' || (parts[0] === 'review' && parts[1] === 'daily')) return routePath(parseRoute(path))
  // /filter and /view/<id> before views-and-display (D1); the caller keeps the query (?q=).
  if (parts[0] === 'filter') return '/views/new'
  if (parts[0] === 'view') return routePath(parseRoute(path))
  if (parts[0] === 'settings' && parts[1] && parts[1] in LEGACY_SETTINGS_IDS) return routePath(parseRoute(path))
  if (parts[0] === 'settings' && parts[1] && parts[2] && `${parts[1]}/${parts[2]}` in LEGACY_SUBPAGES) return routePath(parseRoute(path))
  if (parts[0] === 'settings' && parts[1] === 'general' && parts[2] === 'features') return '/settings/features/all'
  return null
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

export function routePath(r: Route): string {
  switch (r.view) {
    case 'stats':
      return r.period ? `/stats?period=${r.period}` : '/stats'
    case 'task':
      return `/task/${r.id}${r.asTask ? '?as=task' : ''}`
    case 'project':
    case 'label':
      return `/${r.view}/${r.id}`
    case 'view':
      return `/views/${r.id}`
    case 'place':
      return `/location/${r.id}`
    case 'places':
      return '/locations'
    case 'nearby':
      return '/nearby'
    case 'rules':
      if (r.describe) return '/routines/describe'
      if (r.starters) return r.starter ? `/routines/starters/${encodeURIComponent(r.starter)}` : '/routines/starters'
      return (r.create ? '/routines/new' : r.tab === 'runs' ? '/routines/runs' : r.id ? `/routines/${encodeURIComponent(r.id)}` : '/routines') + (r.run ? `?run=${encodeURIComponent(r.run)}` : '')
        + (r.project && !r.id && r.tab !== 'runs' ? `?project=${encodeURIComponent(r.project)}` : '')
    case 'invite':
    case 'reset':
    case 'confirm-email':
      return `/${r.view}/${encodeURIComponent(r.token)}`
    case 'project-invite':
      return `/invite/p/${encodeURIComponent(r.token)}`
    case 'workspace-invite':
      return `/invite/w/${encodeURIComponent(r.token)}`
    case 'forgot':
      return '/forgot'
    case 'verify':
      return `/verify/${encodeURIComponent(r.token)}`
    case 'public':
      return `/public/${encodeURIComponent(r.token)}`
    case 'day':
    case 'week':
    case 'month':
    case 'quarter':
    case 'plan':
      return r.date ? `/${r.view}/${r.date}` : `/${r.view}`
    case 'anytime':
      return (r.first ?? readString(ANYTIME_FIRST_KEY) === 'first') ? '/anytime/first' : '/anytime'
    case 'inbox':
      return '/'
    case 'settings':
      return r.section ? `/settings/${r.section}${r.page ? `/${r.page}` : ''}` : '/settings'
    case 'theme-editor':
      return `/settings/appearance/themes/${encodeURIComponent(r.id)}`
    case 'import':
      return '/settings/import'
    case 'projects':
      return r.archived ? '/projects#archived' : '/projects'
    case 'feed':
      return '/updates'
    case 'workspace-activity':
      return `/workspaces/${encodeURIComponent(r.id)}/activity`
    case 'ask':
      return '/ask'
    case 'filter':
      return r.q ? `/views/new?q=${encodeURIComponent(r.q)}` : '/views/new'
    case 'display': {
      const q = serializeDisplayOptions(r.options)
      return `${displayTargetPath(r.target)}${q ? `?${q}` : ''}`
    }
    case 'review':
      return r.step ? `/review/${r.step}` : '/review'
    case 'focus':
      return r.id ? `/focus/${encodeURIComponent(r.id)}` : '/focus'
    case 'habits':
      return r.partner ? `/habits/with/${r.partner}` : r.id ? `/habits/${r.id}` : '/habits'
    case 'goals':
      return r.id ? `/goals/${r.id}` : '/goals'
    case 'people':
      return r.id ? `/people/${r.id}` : '/people'
    case 'notes': {
      // An explicit mode wins; with none, the mode last shown on this device.
      const stored = readString(NOTES_VIEW_KEY)
      // All notes in the sidebar rules out the graph only: the List, once chosen, stays (notes-sheets D1).
      const listKept = stored === NOTES_VIEW_LIST && r.list === undefined && r.stream === undefined
      const mode = r.graph ? 'graph' : r.stream ? 'stream' : r.list || listKept ? 'list' : r.graph === false || r.stream === false ? '' : stored === 'graph' || stored === 'stream' ? stored : ''
      const q = mode ? `view=${mode}` : ''
      if (r.resurface) return '/notes/resurface'
      if (r.day) return `/notes/day/${r.day}${q ? `?${q}` : ''}`
      if (r.journal) return `/notes/journal${q ? `?${q}` : ''}`
      return r.id ? `/notes/${encodeURIComponent(r.id)}${q ? `?${q}` : ''}` : r.create ? `/notes?new=1${q ? `&${q}` : ''}` : q ? `/notes?${q}` : '/notes'
    }
    case 'help':
      return `/help${r.page ? `/${encodeURIComponent(r.page)}` : ''}${r.q ? `?q=${encodeURIComponent(r.q)}` : ''}`
    default:
      return `/${r.view}`
  }
}

/** Anytime's First task per project, last chosen on this device (fewer-destinations D1): "first" or nothing. */
export const ANYTIME_FIRST_KEY = 'opentodo.anytime.show'

/** The Notes page's mode last shown on this device (notes-graph-page D1), written by the page. */
export const NOTES_VIEW_KEY = 'opentodo.notes.view'
/** What the key holds once the List was chosen (notes-sheets D1); an earlier version wrote `list` on every visit, chosen or not, so that word opens the Sheets. */
export const NOTES_VIEW_LIST = 'rows'

/**
 * The address the router tracks: the path, plus the query on display routes,
 * whose presentation options live there (display-mode D2).
 */
export function addressOf(loc: Pick<Location, 'pathname' | 'search'>): string {
  // The Notes page's Graph mode is its address (notes-graph-page D1); its other parameters are not.
  const notesView = new URLSearchParams(loc.search).get('view')
  if ((loc.pathname === '/notes' || loc.pathname.startsWith('/notes/')) && (notesView === 'graph' || notesView === 'stream' || notesView === 'list')) return `${loc.pathname}?view=${notesView}`
  // A routine's page keeps ?run=<run> (routines-editor-page D1), so a reload shows the run.
  return loc.pathname === '/display' || loc.pathname.startsWith('/display/') || loc.pathname.startsWith('/routines/') ? `${loc.pathname}${loc.search}` : loc.pathname
}

/**
 * A page with unsaved changes (the routine editor, routines-editor-page D4): asked
 * before every navigation; it returns true when it took over (it asks first and
 * calls `go` to continue), false to let the navigation happen.
 */
export type LeaveGuard = (go: () => void) => boolean
let leaveGuard: LeaveGuard | null = null

/** Install or remove the page's leave guard. */
export function setLeaveGuard(guard: LeaveGuard | null): void {
  leaveGuard = guard
}
resettable('leaveGuard', () => { leaveGuard = null })

const listeners = new Set<() => void>()
let current = typeof location !== 'undefined' ? addressOf(location) : '/'
const emit = () => listeners.forEach((fn) => fn())

/**
 * How a route change reaches the screen (page-transitions D1): `apply` renders it, `from`
 * and `to` are the addresses, `popped` a step through history. app/pageTransition.ts
 * installs the animated one after the first paint; until then the page swaps at once.
 */
type ShowRouteChange = (apply: () => void, from: string, to: string, popped: boolean) => void
const swap: ShowRouteChange = (apply) => apply()
let show: ShowRouteChange = swap
export function setRouteShow(fn: ShowRouteChange | null): void {
  show = fn ?? swap
}
resettable('routeShow', () => { show = swap })
// The last address outside the Focus screen, where its Esc returns (focus-mode D7).
let beforeFocus = current.startsWith('/focus') ? '/' : current
const isFocusPath = (p: string) => p === '/focus' || p.startsWith('/focus/')
// The last Projects screen shown this visit (projects-tab-restores-screen): the
// Projects tab returns to it after another tab, instead of the top level.
let lastProjects: Route | null = null
function rememberProjects(path: string): void {
  const r = parseRoute(path)
  if (r.view === 'project' || r.view === 'projects') lastProjects = r.view === 'project' ? r : { view: 'projects' }
}
rememberProjects(current)
resettable('lastProjects', () => { lastProjects = null; rememberProjects(current) })
function track(next: string): void {
  if (!isFocusPath(current) && isFocusPath(next)) beforeFocus = current
  rememberProjects(next)
  current = next
}

/**
 * Where the Projects tab goes: the project last shown this visit when another
 * screen is current, else the top-level Projects page (also from a project,
 * so the tab still reaches every project).
 */
export function projectsTabRoute(): Route {
  const r = parseRoute(current)
  if (r.view === 'project' || r.view === 'projects') return { view: 'projects' }
  return lastProjects ?? { view: 'projects' }
}

/** The view to go back to from the Focus screen: the last one shown before it, else the Inbox. */
export function routeBeforeFocus(): Route {
  return parseRoute(beforeFocus)
}

// Where a guide in Help was opened from (help-back-to-origin): its Back returns there. Kept from
// guide to guide; none for a guide chosen on Help's own landing, or opened by its address.
let beforeGuide: string | null = null
resettable('beforeGuide', () => { beforeGuide = null })
const isGuidePath = (p: string) => p.startsWith('/help/')
function rememberGuideOrigin(from: string, to: string): void {
  if (!isGuidePath(to) || isGuidePath(from)) return
  beforeGuide = parseRoute(from).view === 'help' ? null : from
}

/** The page the open guide was reached from, or null when that was Help itself. */
export function useRouteBeforeGuide(): Route | null {
  const path = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => beforeGuide, () => null)
  return useMemo(() => (path === null ? null : parseRoute(path)), [path])
}

// How the current route was reached (native-chrome-android D3): the native frame mirrors history with it.
let step: 'push' | 'pop' | 'replace' = 'replace'
resettable('routeStep', () => { step = 'replace' })

/** How the current route was reached: a new history entry, a step back through history, or the entry replaced. */
export function routeStep(): 'push' | 'pop' | 'replace' {
  return step
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    // The browser's Back already left the page: put its address back and ask (D4). An
    // overlay's marker entries (useBackToClose) share the page's address: stepping over one
    // leaves nothing, so it never asks.
    if (leaveGuard && addressOf(location) !== current) {
      history.pushState(null, '', current)
      leaveGuard(() => { leaveGuard = null; history.back() })
      return
    }
    const from = current
    track(addressOf(location))
    if (from !== current) step = 'pop'
    // An overlay's marker entry shares the page's address: stepping over it changes no page.
    if (from === current) emit()
    else show(emit, from, current, true)
  })
}

/** Go to a route; `replace` swaps the current history entry (the start view on launch, leaving the capture screen). */
export function navigate(r: Route, opts: { replace?: boolean; resetScroll?: boolean } = {}): void {
  // A closed overlay's history.go() is still on its way: it would step back over the new entry.
  if (afterOverlayPops(() => navigate(r, opts))) return
  const path = routePath(r)
  if (path === current) return
  if (leaveGuard && leaveGuard(() => { leaveGuard = null; navigate(r, opts) })) return
  // An open overlay owns the top history entry (useBackToClose): the new route takes its place,
  // so Back returns to the page the overlay was opened from, not to a stale marker. (A marker
  // kept across a reload sits over the page's own entry: replacing it leaves Back on that page.)
  const onMarker = ((history.state as { overlay?: number } | null)?.overlay ?? 0) > 0
  if (opts.replace || onMarker) history.replaceState(null, '', path)
  else history.pushState(null, '', path)
  step = opts.replace ? 'replace' : 'push'
  const from = current
  rememberGuideOrigin(from, path)
  track(path)
  show(opts.resetScroll ? () => {
    const scroller = document.querySelector<HTMLElement>('[data-main-scroller]')
    if (scroller) scroller.scrollTop = 0
    emit()
  } : emit, from, path, false)
}

/** A different sidebar destination starts at the top of the shared content scroller. */
export function navigateFromSidebar(route: Route): void {
  navigate(route, { resetScroll: true })
}

export function useRoute(): Route {
  const path = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => current,
    () => '/',
  )
  // Memoized so effects that depend on the route only re-run on real navigation.
  return useMemo(() => parseRoute(path), [path])
}
