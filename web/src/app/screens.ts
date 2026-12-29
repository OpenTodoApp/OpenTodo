// The app's screens, as Help screen ids (OpenSpec change docs-1-0, design D1):
// every route of the router, every Settings section and sub-page, and every
// dialog with a Help action. The docs build writes the list to
// web/src/generated/screen-ids.json, and the docs check fails for an id that no
// docs page declares in its `screens:` front matter, so no screen ships without
// a guide.
//
// This module has no runtime imports: the docs build loads it directly in Node.
import type { FeatureId } from '../lib/features'
import type { Route } from './router'

/**
 * The guide screen of each route. `null` is a page reached only from a link
 * (an invitation, a reset, a public list) or Help itself, explained by the guide
 * of the screen that makes the link. TypeScript fails when a route is added
 * without an entry; screens.test.ts names it.
 */
export const ROUTE_SCREENS: Record<Route['view'], string | null> = {
  inbox: 'inbox',
  goals: 'goals',
  people: 'people',
  today: 'today',
  upcoming: 'upcoming',
  someday: 'someday',
  anytime: 'anytime',
  day: 'calendar',
  week: 'calendar',
  month: 'calendar',
  quarter: 'calendar',
  plan: 'calendar',
  completed: 'completed',
  assigned: 'assigned',
  project: 'project',
  task: 'task-panel',
  label: 'label',
  labels: 'labels',
  places: 'locations',
  place: 'locations',
  nearby: 'nearby',
  rules: 'routines',
  projects: 'projects',
  filter: 'filter',
  views: 'filters',
  view: 'saved-filter',
  settings: 'settings',
  'theme-editor': 'themes-files',
  import: 'import',
  triage: 'inbox/triage',
  trash: 'trash',
  feed: 'updates',
  'workspace-activity': 'workspace-activity',
  ask: 'ask',
  display: 'display',
  review: 'review',
  stats: 'stats',
  habits: 'habits',
  waiting: 'waiting',
  focus: 'focus',
  notes: 'notes',
  // Reached from a link someone sent or the app made; the guide of that link explains it.
  invite: null,
  'project-invite': null,
  'workspace-invite': null,
  reset: null,
  'confirm-email': null,
  forgot: null,
  verify: null,
  public: null,
  share: null,
  help: null,
}

/**
 * The workspace feature of each gated route (workspace-feature-switches D4); a
 * route not listed is always on. While the current workspace has the feature off,
 * the shell shows its off state instead, and the sidebar, the palette and the `g`
 * keys leave the route out. features.test.tsx classifies every route of
 * ROUTE_SCREENS, so a new route must be listed here or named always on there.
 */
export const ROUTE_FEATURES: Partial<Record<Route['view'], FeatureId>> = {
  day: 'calendar', week: 'calendar', month: 'calendar', quarter: 'calendar', plan: 'calendar',
  places: 'locations', place: 'locations', nearby: 'locations', rules: 'routines',
  review: 'reviews', stats: 'reviews', habits: 'habits', focus: 'focus', notes: 'notes',
}

/**
 * Settings: each section (`settings/<section>`) and the Help screen of each
 * sub-page (its `help` in settingsSections.ts). screens.test.ts keeps this
 * equal to SETTINGS_SECTIONS.
 */
export const SETTINGS_SCREENS: readonly string[] = [
  'settings/about', 'settings/access', 'settings/account', 'settings/ai', 'settings/app-links', 'settings/appearance',
  'settings/assistant', 'settings/assistants', 'settings/attachments', 'settings/backups', 'settings/branding',
  'settings/caldav', 'settings/calendar', 'settings/calendar-feeds', 'settings/calendar-sync', 'settings/capture',
  'settings/data', 'settings/date-time', 'settings/default-reminders', 'settings/digest', 'settings/email', 'settings/encryption', 'settings/features', 'settings/focus',
  'settings/general', 'settings/integrations', 'settings/invitations', 'settings/issues', 'settings/keyboard',
  'settings/language', 'settings/notification-channels', 'settings/notifications', 'settings/outgoing-email',
  'settings/notes', 'settings/people', 'settings/priorities', 'settings/quick-add', 'settings/security', 'settings/server', 'settings/sso',
  'settings/start-view', 'settings/tasks', 'settings/today', 'settings/today-limit', 'settings/tokens', 'settings/users', 'settings/voice', 'settings/webhooks',
  'settings/workspaces', 'settings/your-apps',
]

/** Dialogs and panels with their own Help action. */
export const DIALOG_SCREENS: readonly string[] = [
  'share-dialog', 'project-fields', 'palette', 'templates', 'demo',
]

/** Every screen id, sorted. */
export const SCREEN_IDS: readonly string[] = [...new Set([
  ...Object.values(ROUTE_SCREENS).filter((s): s is string => s !== null),
  ...SETTINGS_SCREENS,
  ...DIALOG_SCREENS,
])].sort()
