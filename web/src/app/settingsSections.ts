// The Settings sections (OpenSpec change ux-overhaul, settings-navigation; design
// D6): one table of sections in four groups, shared by the section list, the
// pages, the search index, the palette and the tests. A long section is an
// overview of sub-pages (OpenSpec change settings-subpages, design D1), each at
// /settings/<section>/<page>.
import { getHosted } from '../lib/hosted'
import { isAdministrator } from '../lib/roles'
import type { User } from '../lib/types'
import type { IconName } from '../ui'
import type { SettingsSectionId } from './router'
import { t, msg, translatedList, currentLanguage, currentLocale } from '../lib/i18n'

export type SettingsGroupId = 'you' | 'work' | 'extras' | 'together' | 'server'

/** The list's groups, in order. */
export const SETTINGS_GROUPS: readonly { id: SettingsGroupId; label: string }[] = translatedList([
  { id: 'you' as const, label: msg('You') },
  // settings-see-and-try: Your day (Today, Tasks, Notifications, Capture), then Extras (Features).
  { id: 'work' as const, label: msg('Your day') },
  { id: 'extras' as const, label: msg('Extras') },
  { id: 'together' as const, label: msg('Together and connected') },
  { id: 'server' as const, label: msg('This server') },
], 'label')

/** One sub-page of a section (settings-subpages D1): a row on the overview, a page at /settings/<section>/<id>. */
export interface SettingsPage {
  id: string
  label: string
  icon: IconName
  /** Who sees it, after the section's own visibility; everyone when absent. `hosted` is the multi-tenant-host flag. */
  visible?: (user: User, hosted: boolean) => boolean
  /** Features the demo instance refuses on this page (named in its note). */
  demo?: readonly string[]
  /** The page's Help screen; the section's when absent. */
  help?: string
  /** Ids of earlier anchors inside the section that now open this page (legacy addresses and links). */
  anchors?: readonly string[]
  /** Whom the page's settings apply to beyond the viewer's account (settings-foundation D4); the section's when absent. */
  scope?: SettingsScope
  /** What the page is for, in one line under its name on the overview (ai-settings-clarity D1). */
  line?: () => string
  /** Set apart below the rows before it on the overview, by a gap (ai-settings-clarity D1). */
  apart?: boolean
  /**
   * A detail view (settings-see-and-try D1): a list or a flow opened from a row of the
   * section's page, at /settings/<section>/<id>. It is on no overview and not in the pane.
   */
  detail?: true
}

/**
 * Whom a page's settings apply to (OpenSpec change settings-foundation, design D4):
 * everyone on this server, or this device only. `account` says it once beside the
 * page's title, "On all your devices" (settings-see-and-try D5); absent says nothing.
 */
export type SettingsScope = 'server' | 'device' | 'account'

export interface SettingsSection {
  id: SettingsSectionId
  label: string
  group: SettingsGroupId
  icon: IconName
  /** One line in the list saying what the section holds, for this viewer. */
  description: (user: User) => string
  /** Who sees the section; everyone when absent. */
  visible?: (user: User) => boolean
  /** Features the demo instance refuses here: named in the page's note, their controls disabled. Derived from the pages when it has them. */
  demo?: (user: User) => string[]
  /** The sub-pages, in overview order; a section without them is one page. */
  pages?: readonly SettingsPage[]
  /** Whom its pages apply to; the Server group's sections apply to everyone on the server. */
  scope?: SettingsScope
  /** Show the overview at every width, instead of the first sub-page from 1024 px (ai-settings-clarity D1). */
  overview?: 'always'
  /** Left out of the section list and the home's group cards, still opened by its address (About, settings-regroup D1). */
  unlisted?: true
}

const owner = (u: User) => u.role === 'owner'
const ownsServer = (u: User, hosted: boolean) => owner(u) && !hosted
const page = (p: SettingsPage): SettingsPage => p
const pages = (list: SettingsPage[]): readonly SettingsPage[] => translatedList<SettingsPage, 'label'>(list, 'label')

export const SETTINGS_SECTIONS: readonly SettingsSection[] = translatedList<SettingsSection, 'label'>([
  // settings-regroup D1: You, How you work, Together and connected, This server.
  {
    id: 'account', label: msg('Account'), group: 'you', icon: 'user-check',
    description: () => t('Profile, security and sessions, language and region, and invitations'),
    pages: pages([
      // settings-see-and-try D1: the profile is the page; security, language and invitations open from it as detail views.
      page({ id: 'profile', label: msg('Profile'), icon: 'user-round', help: 'settings/account', anchors: ['profile', 'how-you-work'] }),
      // Security holds the sign-in settings, end-to-end encryption, the sessions and the recent activity (settings-calm D2).
      page({ id: 'security', label: msg('Security'), icon: 'shield-check', help: 'settings/security', anchors: ['security', 'session', 'sessions', 'encryption', 'activity'],
        demo: [msg('password and two-factor authentication'), msg('passkeys'), msg('linked accounts'), msg('end-to-end encryption')], detail: true }),
      // The language, the date and time formats and the calendar grid (settings-calm D2), a page of Account since settings-regroup.
      page({ id: 'language', label: msg('Language and region'), icon: 'languages', help: 'settings/language', detail: true }),
      // Invitations to join a project or workspace (member-add-consent).
      page({ id: 'invitations', label: msg('Invitations'), icon: 'mail', help: 'settings/invitations', anchors: ['invitations'], detail: true }),
    ]),
  },
  {
    id: 'appearance', label: msg('Appearance'), group: 'you', icon: 'palette', description: () => t('Light or dark, colour theme, density, the sidebar and how tasks open'),
    // settings-see-and-try D1: one page with a preview; the sidebar and task details are a detail view of it.
    scope: 'account',
    pages: pages([
      page({ id: 'theme', label: msg('Theme and density'), icon: 'palette' }),
      // The sidebar and task details, in one page (settings-calm D2); task-side-panel D1 sets how tasks open.
      page({ id: 'layout', label: msg('Layout'), icon: 'panel-left-open', help: 'settings/appearance', detail: true }),
    ]),
  },
  // settings-see-and-try: how the app opens and how Today fills, on one page with a preview of Today.
  {
    id: 'today', label: msg('Today'), group: 'work', icon: 'sun', description: () => t('Start view, briefing, day parts, the Today limit and the daily focus'),
    scope: 'account',
    pages: pages([page({ id: 'day', label: msg('Today'), icon: 'sun', help: 'settings/today' })]),
  },
  // Tasks (settings-regroup D1): what was General without the features' own settings; its id stays general.
  {
    id: 'general', label: msg('Tasks'), group: 'work', icon: 'list-checks', description: () => t('Priorities, completing tasks and the keyboard'),
    // settings-see-and-try: one page; priority-names, keep-open-subtasks D1 and the keyboard (this device) are its groups.
    scope: 'account',
    pages: pages([page({ id: 'tasks', label: msg('Tasks'), icon: 'list-checks', help: 'settings/general' })]),
  },
  {
    id: 'notifications', label: msg('Notifications'), group: 'work', icon: 'bell',
    description: () => t('Default reminders, push notifications on this device, delivery channels and the weekly digest'),
    pages: pages([
      // settings-see-and-try D1: Reminders is the page, with its preview; push, channels and the digest are its detail views.
      page({ id: 'reminders', label: msg('Reminders'), icon: 'alarm-clock', help: 'settings/default-reminders', scope: 'account' }),
      page({ id: 'push', label: msg('Push notifications'), icon: 'bell', help: 'settings/notifications', demo: [msg('push notifications')], detail: true, scope: 'device' }),
      page({ id: 'channels', label: msg('Delivery channels'), icon: 'send', help: 'settings/notification-channels', detail: true }),
      page({ id: 'digest', label: msg('Weekly digest'), icon: 'mail', help: 'settings/digest', demo: [msg('the weekly digest')], detail: true }),
    ]),
  },
  {
    id: 'capture', label: msg('Capture'), group: 'work', icon: 'send',
    description: () => t('Quick add, voice, the bookmarklet and extension, and email to task'),
    pages: pages([
      // settings-see-and-try D1: quick add is the page; voice, the browser and email open from it as detail views.
      page({ id: 'quick-add', label: msg('Quick add'), icon: 'zap', help: 'settings/quick-add' }),
      page({ id: 'voice', label: msg('Voice capture'), icon: 'mic', help: 'settings/voice', scope: 'device', detail: true }),
      page({ id: 'browser', label: msg('Bookmarklet and extension'), icon: 'globe', help: 'settings/capture', detail: true }),
      page({ id: 'email', label: msg('Email to task'), icon: 'mail', help: 'settings/email', demo: [msg('email to task')], detail: true }),
    ]),
  },
  // settings-features-section D1: the optional features; settings-regroup D1: with the settings of the focus timer, notes and maps.
  {
    id: 'features', label: msg('Features'), group: 'extras', icon: 'sliders-horizontal',
    description: () => t('Turn features on, and the settings of the focus timer, notes and maps'),
    pages: pages([
      page({ id: 'all', label: msg('All features'), icon: 'sliders-horizontal', help: 'settings/features' }),
      page({ id: 'focus', label: msg('Focus timer'), icon: 'timer', help: 'settings/focus' }),
      // daily-notes: one note per day.
      page({ id: 'notes', label: msg('Notes'), icon: 'notebook-pen', help: 'settings/notes' }),
      page({ id: 'maps', label: msg('Maps'), icon: 'map', help: 'settings/general' }),
    ]),
  },
  // workspaces: the account's workspaces, their members, groups and invite links.
  {
    id: 'workspaces', label: msg('Workspaces'), group: 'together', icon: 'layers',
    description: () => t('Workspaces, their members, groups and invite links'),
    demo: () => [msg('workspaces')],
  },
  // The AI section (settings-ai D1, ai-settings-clarity D1–D2): an overview that starts from what you want
  // to do, the three ways to use AI, then routines and memory. API tokens are under Integrations.
  {
    id: 'ai', label: msg('AI'), group: 'together', icon: 'sparkles', overview: 'always',
    description: () => t('The assistant, AI apps that use your tasks, and agent accounts'),
    pages: pages([
      // The built-in assistant: who answers, whether you accept it, and this device's switches.
      page({ id: 'assistant', label: msg('Assistant'), icon: 'sparkles', help: 'settings/assistant', anchors: ['ai'], demo: [msg('the assistant')],
        line: () => t('Chat with AI inside OpenTodo') }),
      // External AI apps that connect to your tasks.
      page({ id: 'apps', label: msg('AI apps'), icon: 'bot', help: 'settings/assistants', demo: [msg('AI apps')],
        line: () => t('Let Claude, ChatGPT or another app use your tasks') }),
      page({ id: 'agents', label: msg('Agent accounts'), icon: 'users', help: 'settings/assistants', demo: [msg('agent accounts')],
        line: () => t('Give an AI its own account to assign tasks to') }),
      page({ id: 'routines', label: msg('Routines and memory'), icon: 'rotate-ccw', help: 'settings/assistant', demo: [msg('the assistant')], apart: true }),
    ]),
  },
  {
    id: 'integrations', label: msg('Integrations'), group: 'together', icon: 'link',
    description: () => t('Calendar apps (CalDAV), calendar feeds and sync, issues, webhooks, links to other apps and API tokens'),
    pages: pages([
      // settings-see-and-try D1: calendars are the page; issues, webhooks, your apps, links and tokens open from it as detail views.
      // CalDAV apps, feeds and sync in one page with tabs (settings-calm D2).
      page({ id: 'calendars', label: msg('Calendars'), icon: 'calendar-sync', help: 'settings/caldav',
        demo: [msg('calendar apps (CalDAV)'), msg('calendar feeds'), msg('calendar sync')] }),
      page({ id: 'issues', label: msg('Issues'), icon: 'git-pull-request', help: 'settings/issues', detail: true }),
      page({ id: 'webhooks', label: msg('Webhooks'), icon: 'webhook', help: 'settings/webhooks', demo: [msg('webhooks')], detail: true }),
      // The other apps of the family, whose icons are at the foot of the sidebar (your-apps).
      page({ id: 'your-apps', label: msg('Your apps'), icon: 'blocks', help: 'settings/your-apps', detail: true }),
      page({ id: 'app-links', label: msg('Links to other apps'), icon: 'external-link', help: 'settings/app-links', detail: true }),
      // Keys for scripts, the command line and AI apps (account-access "API tokens in Settings").
      page({ id: 'tokens', label: msg('API tokens'), icon: 'key', help: 'settings/tokens', demo: [msg('API tokens')], detail: true }),
    ]),
  },
  { id: 'data', label: msg('Data'), group: 'together', icon: 'download', description: () => t('Export, import, sync status and archived projects') },
  {
    id: 'people', label: msg('People'), group: 'server', icon: 'users',
    description: (u) => (owner(u) ? (getHosted() ? t('Users, invitations, members and access policies') : t('Users, invitations, members, access policies and single sign-on')) : t('Users, invitations and members')),
    visible: (u) => isAdministrator(u),
    pages: pages([
      page({ id: 'users', label: msg('Users and invitations'), icon: 'users', help: 'settings/users', demo: [msg('users and invitations')] }),
      page({ id: 'access-policies', label: msg('Access policies'), icon: 'shield-check', help: 'settings/access', anchors: ['access-policies'], visible: owner,
        demo: [msg('the two-factor policy'), msg('project invite links')] }),
      page({ id: 'sso', label: msg('Single sign-on'), icon: 'key-round', help: 'settings/sso', visible: ownsServer, demo: [msg('single sign-on')] }),
    ]),
  },
  {
    id: 'server', label: msg('Server'), group: 'server', icon: 'upload',
    description: () => (getHosted() ? t('Download your data, branding, maps, task lists, automations and the audit log') : t('Backups, attachments, outgoing email, branding, maps, task lists, automations, speech to text and the audit log')),
    visible: owner,
    pages: pages([
      page({ id: 'backups', label: msg('Backups'), icon: 'archive', help: 'settings/backups', visible: ownsServer, demo: [msg('backups')] }),
      page({ id: 'download', label: msg('Download your data'), icon: 'download', help: 'settings/server', visible: (_, hosted) => hosted }),
      page({ id: 'attachments', label: msg('Attachments'), icon: 'paperclip', help: 'settings/attachments', visible: ownsServer }),
      page({ id: 'outgoing-email', label: msg('Outgoing email'), icon: 'mail', help: 'settings/outgoing-email', visible: ownsServer, demo: [msg('outgoing email')] }),
      page({ id: 'branding', label: msg('Branding'), icon: 'palette', help: 'settings/branding' }),
      // Maps and task lists: the owner's defaults for everyone (settings-calm D2); click-default D2 sets what a click on a task does.
      page({ id: 'defaults', label: msg('Defaults'), icon: 'sliders-horizontal', help: 'settings/server' }),
      page({ id: 'automations', label: msg('Automations'), icon: 'zap', help: 'settings/server' }),
      page({ id: 'speech', label: msg('Speech to text'), icon: 'audio-lines', help: 'settings/server', visible: ownsServer }),
      page({ id: 'audit', label: msg('Audit log'), icon: 'scroll-text', help: 'settings/server', anchors: ['audit-log'] }),
    ]),
  },
  // welcome-note: the version, docs, website, feedback and support links. Reached from the list's
  // footer line, not listed among the sections (settings-regroup D1).
  { id: 'about', label: msg('About'), group: 'you', icon: 'heart', unlisted: true, description: () => t('Version, documentation, website, feedback and support') },
], 'label')

/** Whom a section or one of its pages applies to (settings-foundation D4). */
export function scopeOf(section: SettingsSection, page?: SettingsPage | null): SettingsScope | undefined {
  return page?.scope ?? section.scope ?? (section.group === 'server' ? 'server' : undefined)
}

/** The sections this user may see, in list order. */
export function visibleSections(user: User): SettingsSection[] {
  return SETTINGS_SECTIONS.filter((s) => !s.visible || s.visible(user))
}

/** Visible sections grouped for the list; empty groups are omitted. */
export function groupedSections(user: User): { group: (typeof SETTINGS_GROUPS)[number]; sections: SettingsSection[] }[] {
  const visible = visibleSections(user).filter((s) => !s.unlisted)
  return SETTINGS_GROUPS.map((group) => ({ group, sections: visible.filter((s) => s.group === group.id) })).filter((g) => g.sections.length > 0)
}

/** The section to show for a route's section id, or null (no id, unknown, or not visible to this role). */
export function resolveSection(user: User, id: SettingsSectionId | undefined): SettingsSection | null {
  if (!id) return null
  return visibleSections(user).find((s) => s.id === id) ?? null
}

/** The section `/settings` opens from 1024 px, and the one an unknown or hidden id falls back to. */
export function firstSection(user: User): SettingsSection {
  return visibleSections(user)[0]
}

/**
 * The sub-pages this viewer sees in a section. A section with one visible page
 * (an admin's People) has no overview: it is that page, so the list is empty.
 */
export function visiblePages(user: User, section: SettingsSection, hosted = getHosted()): SettingsPage[] {
  const list = (section.pages ?? []).filter((p) => !p.detail && (!p.visible || p.visible(user, hosted)))
  return list.length > 1 ? list : []
}

/** The pages a section with one visible page renders as itself (see visiblePages). */
export function soleVisiblePage(user: User, section: SettingsSection, hosted = getHosted()): SettingsPage | null {
  const list = (section.pages ?? []).filter((p) => !p.detail && (!p.visible || p.visible(user, hosted)))
  return list.length === 1 ? list[0] : null
}

/** The sub-page or detail view for a route's page id, or null (none, unknown, or not visible). */
export function resolvePage(user: User, section: SettingsSection, id: string | undefined, hosted = getHosted()): SettingsPage | null {
  if (!id) return null
  const detail = (section.pages ?? []).find((p) => p.detail && p.id === id && (!p.visible || p.visible(user, hosted)))
  return detail ?? visiblePages(user, section, hosted).find((p) => p.id === id) ?? null
}

/** Features the demo refuses in a section or one of its pages, for the note at the top. */
export function demoFeatures(user: User, section: SettingsSection, current?: SettingsPage | null, hosted = getHosted()): string[] {
  if (current) return [...(current.demo ?? [])]
  if (section.pages) {
    const all = (section.pages ?? []).filter((p) => !p.visible || p.visible(user, hosted))
    return all.flatMap((p) => [...(p.demo ?? [])])
  }
  return section.demo?.(user) ?? []
}

/** "a, b and c" for the demo note; other languages use their own list pattern. */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  if (currentLanguage() !== 'en' && typeof Intl.ListFormat === 'function') return new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(items)
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
