// The settings search index (OpenSpec change settings-rethink, design D1-D2;
// settings-navigation "Settings search"): generated from SETTINGS_COPY and
// SETTINGS_SECTIONS so every settings card and row is findable without a second
// hand-kept list. The settings search field and the command palette read the
// same index.
import { CAPTURE_WAYS, captureWays } from '../lib/captureWays'
import { encryptionSnapshot } from '../lib/e2ee'
import { getHosted } from '../lib/hosted'
import { t } from '../lib/i18n'
import { has } from '../lib/shell'
import { SETTINGS_COPY, type CardCopyEntry, type CopyText, type SettingsCopyId } from '../lib/settingsCopy'
import type { User } from '../lib/types'
import { prepare, prepareQuery } from '../ui'
import { navigate, type Route, type SettingsSectionId } from './router'
import { resolvePage, resolveSection, SETTINGS_SECTIONS, type SettingsSection, visiblePages, visibleSections } from './settingsSections'
import { frameState } from './nativeFrame'

export interface SettingsEntry {
  section: SettingsSectionId
  /** The card id in SETTINGS_COPY this entry came from. */
  cardId: SettingsCopyId
  /** The row key inside card.rows, when this entry represents a row rather than a card. */
  rowKey?: string
  /** The row or card as people name it ("Passkeys", "Week starts on"). */
  label: string
  description: string
  /** The sub-page that holds it (settings-subpages), for a section that has them. */
  page?: string
  /** id of the row, card heading or group wrapper inside the section page. */
  anchor: string
  /** Words the entry also matches on, never shown. */
  keywords?: string
  /** Who sees the row; the section's own visibility applies first. */
  visible?: (user: User) => boolean
  /** On a hosted service (multi-tenant-host): 'managed' rows belong to the operator and are hidden, 'only' rows exist only there. */
  hosted?: 'managed' | 'only'
}

interface CardLocation {
  section: SettingsSectionId
  page?: string
  anchor?: string
  visible?: (user: User) => boolean
  hosted?: 'managed' | 'only'
  keywords?: string
  rowAnchors?: Readonly<Record<string, string>>
  rowVisible?: Readonly<Record<string, (user: User) => boolean>>
  rowHosted?: Readonly<Record<string, 'managed' | 'only'>>
}

const owner = (u: User) => u.role === 'owner'

/**
 * Where each card in SETTINGS_COPY lives in Settings. Exhaustive over SettingsCopyId
 * so adding a card to SETTINGS_COPY requires mapping it here; `null` marks non-page
 * copy (such as the shared demo notice).
 */
export const CARD_LOCATIONS: Readonly<Record<SettingsCopyId, CardLocation | null>> = {
  // Account
  profile: { section: 'account', page: 'profile', keywords: 'avatar photo picture rename name email address' },
  'your-day': { section: 'account', page: 'profile', keywords: 'features start guide setup welcome' },
  'how-you-work': {
    section: 'account', page: 'profile',
    keywords: 'open loops gtd method mode loop home simple lists companion hints',
    rowAnchors: {
      guide: 'start-guide',
      features: 'how-you-work-features',
    },
  },
  // settings-see-and-try: the Today page holds the start view, the briefing, day parts, the Today limit and the daily focus.
  'daily-focus': { section: 'today', anchor: 'daily-focus', keywords: 'bento frog summit three tasks', rowAnchors: { focus: 'daily-focus', order: 'bento-order' } },
  features: {
    section: 'features', page: 'all',
    keywords: 'features switches toggles optional',
    rowAnchors: {
      habits: 'habits',
      sectors: 'time-sectors',
      objectives: 'objectives',
      goals: 'goals',
      people: 'people',
      energy: 'energy-levels',
      billing: 'billing',
      ownEnergy: 'own-energy',
      snippets: 'billing-snippets',
      unlinked: 'unlinked-mentions',
      formatting: 'formatting-button',
      notes: 'feature-notes',
      calendar: 'feature-calendar',
      routines: 'feature-routines',
      reviews: 'feature-reviews',
      focus: 'feature-focus',
      tracking: 'feature-time-tracking',
      locations: 'feature-locations',
      sharing: 'feature-sharing',
      desk: 'feature-desk',
    },
    rowVisible: { desk: owner },
  },
  'features-plan': { section: 'features', page: 'all', keywords: 'planning calendar routines reviews objectives goals sectors workspace turn on' },
  'features-work': { section: 'features', page: 'all', keywords: 'focus timer time tracking energy billing locations sharing workspace turn on' },
  'features-notes': { section: 'features', page: 'all', keywords: 'notes habits people contacts mentions formatting workspace turn on' },
  invitations: { section: 'account', page: 'invitations', keywords: 'invite project workspace' },
  session: { section: 'account', page: 'security', keywords: 'logout log out sign out' },
  password: { section: 'account', page: 'security' },
  mfa: { section: 'account', page: 'security', keywords: '2fa totp mfa two factor' },
  security: { section: 'account', page: 'security', keywords: 'webauthn passkey' },
  linked: { section: 'account', page: 'security', keywords: 'sso oidc' },
  e2ee: { section: 'account', page: 'security', keywords: 'e2ee passphrase recovery key' },
  'app-lock': { section: 'account', page: 'security', keywords: 'android fingerprint face pin biometric privacy' },
  activity: { section: 'account', page: 'security', keywords: 'sessions sign-ins' },
  // Workspaces
  'workspaces-list': { section: 'workspaces', keywords: 'workspace team' },
  'workspace-identity': { section: 'workspaces', keywords: 'workspace name colour color' },
  'workspace-priorities': { section: 'workspaces', keywords: 'workspace priority priorities rename names levels' },
  'workspace-look': { section: 'workspaces', keywords: 'workspace theme background picture wallpaper tab title' },
  'workspace-members': { section: 'workspaces' },
  'workspace-groups': { section: 'workspaces' },
  'workspace-invites': { section: 'workspaces' },
  'workspace-danger': { section: 'workspaces' },
  // Appearance
  appearance: {
    section: 'appearance',
    keywords: 'dark light theme palette colours colors look accent compact rows',
    rowAnchors: {
      ownColours: 'appearance-own-colours',
      mode: 'appearance-mode',
      themes: 'appearance-themes',
      accent: 'appearance-theme',
      density: 'appearance-density',
      rows: 'appearance-rows',
      titles: 'appearance-titles',
      deadlineDates: 'appearance-deadline-dates',
      nativeScreens: 'appearance-native-screens',
    },
    // Only where the page shows its switch: in an app that offers the native frame.
    rowVisible: { nativeScreens: () => frameState().available },
  },
  sidebar: {
    section: 'appearance', page: 'layout',
    keywords: 'promote more group order reorder move count badge',
    rowAnchors: { destinations: 'sidebar-destinations', counts: 'sidebar-counts' },
  },
  'tab-bar': { section: 'appearance', page: 'layout', keywords: 'tab bar bottom bar navigation phone calendar view' },
  'task-details': { section: 'appearance', page: 'layout', keywords: 'task details fields inspector always hidden order', rowAnchors: { fields: 'task-fields' } },
  // General
  'start-view': { section: 'today', anchor: 'start-view', keywords: 'launch open on' },
  briefing: { section: 'today', anchor: 'briefing-show', keywords: 'briefing summary sentence today upcoming hide' },
  'day-parts': { section: 'today', anchor: 'day-parts', keywords: 'morning afternoon evening' },
  'today-limit': { section: 'today', anchor: 'today-limit', keywords: 'closed list limit', rowAnchors: { limit: 'today-limit', done: 'today-done' } },
  keyboard: {
    section: 'general',
    keywords: 'keyboard shortcuts kbd badges vim hjkl',
    rowAnchors: { hints: 'shortcut-hints' },
  },
  focus: { section: 'features', page: 'focus', keywords: 'focus pomodoro flowtime countdown timer session break reminder sound tone' },
  priorities: { section: 'general', keywords: 'priority priorities rename name level flag p1 p2 p3 p4 must should' },
  tasks: { section: 'general', keywords: 'subtask subtasks parent complete keep open done cascade' },
  'daily-notes': { section: 'features', page: 'notes', keywords: 'daily note journal diary day template g j' },
  'resurface': { section: 'features', page: 'notes', keywords: 'resurface older notes per day bring back remember g b' },
  'maps-user': { section: 'features', page: 'maps', keywords: 'map location address places open in maps google apple openstreetmap link' },
  // Language and region
  language: { section: 'account', page: 'language', keywords: 'language locale translation sprache langue idioma lingua' },
  'date-time': { section: 'account', page: 'language', keywords: 'time zone timezone clock week start monday sunday day start night owl midnight' },
  calendar: { section: 'account', page: 'language', keywords: 'capacity hours working hours' },
  // Notifications
  'default-reminders': { section: 'notifications', page: 'reminders', keywords: 'reminder default automatic alarm due time all-day before' },
  'reminder-sound': { section: 'notifications', page: 'reminders', keywords: 'sound silent quiet mute vibrate notification' },
  'reminder-cards': { section: 'notifications', page: 'reminders', keywords: 'in-app popup card toast corner snooze dismiss notification device' },
  notifications: {
    section: 'notifications', page: 'push', keywords: 'reminders push',
    // Only the apps have the row, and only on an encrypted account (encrypted-reminder-titles D2).
    rowVisible: { shellEncryptedTitles: () => has('reminders') && encryptionSnapshot().enabled },
  },
  'location-reminders': { section: 'notifications', page: 'push', keywords: 'location place geofence arrive leave gps background phone android iphone' },
  'app-badge': { section: 'notifications', page: 'push', keywords: 'badge count icon home screen today' },
  'routine-runs': { section: 'notifications', page: 'push', keywords: 'routine notification' },
  'notification-channels': { section: 'notifications', page: 'channels', keywords: 'ntfy pushover gotify webhook phone' },
  'iphone-push': { section: 'notifications', page: 'channels', visible: owner, keywords: 'ios ipad apple apns push relay' },
  'email-digest': { section: 'notifications', page: 'digest', keywords: 'email summary review statistics' },
  // Capture
  'quick-add': { section: 'capture', page: 'quick-add', keywords: 'natural language parsing' },
  'add-position': { section: 'capture', page: 'quick-add', anchor: 'add-position', keywords: 'new tasks top bottom first last order position insert' },
  'fastest-capture': {
    section: 'capture', page: 'quick-add', keywords: 'fast quick anywhere',
    visible: () => captureWays().length > 0,
    rowVisible: Object.fromEntries(CAPTURE_WAYS.map((way) => [way, () => captureWays().includes(way)])),
  },
  'voice-settings': { section: 'capture', page: 'voice', keywords: 'dictation microphone' },
  capture: { section: 'capture', page: 'browser', keywords: 'browser bookmarklet extension outlook add-in' },
  'email-inbox': { section: 'capture', page: 'email', keywords: 'mail inbox' },
  // About
  about: {
    section: 'about',
    rowAnchors: {
      help: 'about-help',
      docs: 'about-docs',
      website: 'about-website',
      feedback: 'about-feedback',
      community: 'about-community',
      x: 'about-x',
      source: 'about-source',
      welcome: 'about-welcome',
    },
    rowVisible: { welcome: owner },
  },
  'about-news': { section: 'about', anchor: 'about-whats-new', keywords: "news changelog what's new release notes version updates" },
  'about-support': { section: 'about', keywords: 'donate sponsor sponsors github sponsors support coffee' },
  // Integrations
  caldav: { section: 'integrations', page: 'calendars', keywords: 'caldav app password' },
  'calendar-feeds': { section: 'integrations', page: 'calendars', keywords: 'ics subscribe google outlook apple calendar' },
  'calendar-sync': { section: 'integrations', page: 'calendars', keywords: 'google icloud fastmail nextcloud caldav outlook microsoft 365 two-way calendar events' },
  issues: { section: 'integrations', page: 'issues', keywords: 'github gitlab issue import' },
  webhooks: { section: 'integrations', page: 'webhooks' },
  tokens: { section: 'integrations', page: 'tokens', keywords: 'api key cli token' },
  'assistant-settings': { section: 'ai', page: 'assistant', anchor: 'ai', keywords: 'ai llm anthropic openai gemini this device clear conversations' },
  'assistant-routines': { section: 'ai', page: 'routines', keywords: 'routines ai steps ask summarise consent scheduled' },
  'assistant-memory': { section: 'ai', page: 'routines', keywords: 'memory remember facts' },
  'your-apps': { section: 'integrations', page: 'your-apps', keywords: 'opentodo family read other apps switch icons sidebar address' },
  'app-links': { section: 'integrations', page: 'app-links', keywords: 'url scheme zotero obsidian onenote mid message deep link' },
  assistants: { section: 'ai', page: 'apps', keywords: 'mcp claude chatgpt cursor connected apps ai apps' },
  'ai-instructions': { section: 'ai', page: 'apps', keywords: 'mcp custom instructions conventions rules prompt claude chatgpt' },
  'agent-accounts': { section: 'ai', page: 'agents', keywords: 'agent agents bot a2a delegate delegation token' },
  // Data
  data: { section: 'data', keywords: 'backup download json zip todoist things ticktick linear csv offline pending', rowVisible: { backups: owner }, rowHosted: { backups: 'managed', attachments: 'managed' } },
  projects: { section: 'data', keywords: 'archive archived projects trash' },
  // People
  users: { section: 'people', page: 'users', keywords: 'admin deactivate reset password' },
  members: { section: 'people', page: 'users', keywords: 'invite invitation' },
  'mfa-policy': { section: 'people', page: 'access-policies', visible: owner, keywords: '2fa mfa policy' },
  sso: { section: 'people', page: 'sso', visible: owner, hosted: 'managed', keywords: 'sso oidc' },
  'project-invite-policy': { section: 'people', page: 'access-policies', visible: owner, keywords: 'invite policy' },
  // Server
  backups: { section: 'server', page: 'backups', hosted: 'managed', keywords: 's3 webdav restore backup' },
  'backup-download': { section: 'server', page: 'backups', hosted: 'managed', keywords: 'archive export download backup move copy' },
  'database-storage': { section: 'server', page: 'backups', hosted: 'managed', keywords: 'disk size vacuum compaction space' },
  'attachments-settings': { section: 'server', page: 'attachments', hosted: 'managed', keywords: 'files upload limit quota' },
  'outgoing-email': { section: 'server', page: 'outgoing-email', hosted: 'managed', keywords: 'smtp mail sender send test email forgot password' },
  'server-archive': { section: 'server', page: 'download', hosted: 'only', keywords: 'archive export backup leave move self-host' },
  branding: { section: 'server', page: 'branding', keywords: 'logo favicon icon name white label personal brand' },
  'maps-server': { section: 'server', page: 'defaults', keywords: 'map tiles geocoder openstreetmap photon address' },
  'automations-server': { section: 'server', page: 'automations', keywords: 'rules automation trigger' },
  'task-lists-server': { section: 'server', page: 'defaults', keywords: 'click task default' },
  'speech-server': { section: 'server', page: 'speech', hosted: 'managed', keywords: 'voice dictation whisper speaches stt transcription microphone' },
  'audit-settings': { section: 'server', page: 'audit', keywords: 'retention ip address' },
  audit: { section: 'server', page: 'audit', keywords: 'audit' },
  // Non-page shared notice
  demo: null,
}

function firstCopyText(text: CopyText | undefined): string {
  if (!text) return ''
  if (typeof text === 'string') return text
  // A variant with a placeholder ("OpenTodo {version} · …") has nothing to fill it here: the plain one reads right (#4106).
  const all = Object.values(text)
  return all.find((v) => !v.includes('{')) ?? all[0] ?? ''
}

function joinKeywords(...parts: (string | readonly string[] | undefined)[]): string | undefined {
  const out: string[] = []
  for (const p of parts) {
    if (!p) continue
    if (typeof p === 'string') { if (p.trim()) out.push(p.trim()) }
    else for (const item of p) if (item.trim()) out.push(item.trim())
  }
  return out.length ? out.join(' ') : undefined
}

interface RawSettingsEntry extends Omit<SettingsEntry, 'label' | 'description'> {
  labelKey: string
  descriptionKey: string
}

function buildRawIndex(): RawSettingsEntry[] {
  const out: RawSettingsEntry[] = []
  for (const [rawId, rawCard] of Object.entries(SETTINGS_COPY)) {
    const cardId = rawId as SettingsCopyId
    const loc = CARD_LOCATIONS[cardId]
    if (!loc) continue
    const card = rawCard as CardCopyEntry
    const cardAnchor = loc.anchor ?? `${cardId}-heading`
    const cardDesc = firstCopyText(card.description)
    const cardKw = joinKeywords(loc.keywords, card.keywords)
    const rows = card.rows ? Object.entries(card.rows) : []
    // Emit the card itself when it has a title.
    if (card.title) {
      out.push({
        section: loc.section,
        cardId,
        labelKey: card.title,
        descriptionKey: cardDesc,
        ...(loc.page ? { page: loc.page } : {}),
        anchor: cardAnchor,
        ...(cardKw ? { keywords: cardKw } : {}),
        ...(loc.visible ? { visible: loc.visible } : {}),
        ...(loc.hosted ? { hosted: loc.hosted } : {}),
      })
    }
    for (const [rowKey, row] of rows) {
      // Avoid duplicate entry when a single-purpose card has a row with the exact same label.
      if (card.title && row.label === card.title && !loc.rowAnchors?.[rowKey]) continue
      const rowDesc = firstCopyText(row.description) || cardDesc
      const rowKw = joinKeywords(row.keywords, cardKw)
      const rowAnchor = loc.rowAnchors?.[rowKey] ?? cardAnchor
      const rowVisible = loc.rowVisible?.[rowKey] ?? loc.visible
      const rowHosted = loc.rowHosted?.[rowKey] ?? loc.hosted
      out.push({
        section: loc.section,
        cardId,
        rowKey,
        labelKey: row.label,
        descriptionKey: rowDesc,
        ...(loc.page ? { page: loc.page } : {}),
        anchor: rowAnchor,
        ...(rowKw ? { keywords: rowKw } : {}),
        ...(rowVisible ? { visible: rowVisible } : {}),
        ...(rowHosted ? { hosted: rowHosted } : {}),
      })
    }
  }
  return out
}

const RAW_INDEX: readonly RawSettingsEntry[] = buildRawIndex()

function materialize(r: RawSettingsEntry): SettingsEntry {
  return {
    section: r.section,
    cardId: r.cardId,
    ...(r.rowKey ? { rowKey: r.rowKey } : {}),
    label: t(r.labelKey),
    description: r.descriptionKey ? t(r.descriptionKey) : '',
    ...(r.page ? { page: r.page } : {}),
    anchor: r.anchor,
    ...(r.keywords ? { keywords: r.keywords } : {}),
    ...(r.visible ? { visible: r.visible } : {}),
    ...(r.hosted ? { hosted: r.hosted } : {}),
  }
}

/** The entries this user may open, in section order. */
export function visibleEntries(user: User): SettingsEntry[] {
  const sections = visibleSections(user)
  const order = new Map(sections.map((s, i) => [s.id, i]))
  const hosted = getHosted()
  const out = RAW_INDEX
    .filter((e) => order.has(e.section) && (!e.visible || e.visible(user)) &&
      (e.hosted === 'managed' ? !hosted : e.hosted === 'only' ? hosted : true))
    .map(materialize)
  out.sort((a, b) => (order.get(a.section) ?? 99) - (order.get(b.section) ?? 99))
  return out
}

export interface RankedSettingHit {
  entry: SettingsEntry
  section: SettingsSection
  pageLabel?: string
  /** Display path, e.g. "Language and region › Date and time" or "About". */
  path: string
  score: number
}

function wordPrefix(p: ReturnType<typeof prepare>, word: string): boolean {
  return p.starts.some((st) => p.l.startsWith(word, st))
}

function wordTier(
  word: string,
  label: ReturnType<typeof prepare>,
  keywords: ReturnType<typeof prepare>,
  description: ReturnType<typeof prepare>,
  place: ReturnType<typeof prepare>,
): number {
  if (wordPrefix(label, word)) return 5
  if (label.l.includes(word)) return 4
  if (wordPrefix(keywords, word)) return 3
  if (wordPrefix(description, word)) return 2
  if (wordPrefix(place, word)) return 1
  return 0
}

/**
 * Ranked settings search (settings-navigation "Settings search"):
 * every query word must match one of label, keywords, description, section or page.
 * Ranked by best field per word: label word prefix (5) > label substring (4) >
 * keyword (3) > description (2) > section/page name (1); ties keep section order.
 */
export function searchSettingsRanked(query: string, user: User): RankedSettingHit[] {
  const q = prepareQuery(query)
  if (!q.q) return []
  const sections = visibleSections(user)
  const sectionById = new Map(sections.map((s) => [s.id, s]))
  const pageLabels = new Map<string, string>()
  for (const s of sections) {
    for (const p of visiblePages(user, s)) pageLabels.set(`${s.id}/${p.id}`, p.label)
    // A detail view keeps its name in the path, though the pane does not list it (settings-see-and-try D1).
    for (const p of s.pages ?? []) if (p.detail && (!p.visible || p.visible(user, false))) pageLabels.set(`${s.id}/${p.id}`, p.label)
  }
  const entries = visibleEntries(user)
  const hits: (RankedSettingHit & { index: number })[] = []
  entries.forEach((entry, index) => {
    const section = sectionById.get(entry.section)
    if (!section) return
    const pageLabel = entry.page ? pageLabels.get(`${entry.section}/${entry.page}`) : undefined
    const path = pageLabel ? `${section.label} › ${pageLabel}` : section.label
    const prepLabel = prepare(entry.label)
    const prepKeywords = prepare(entry.keywords ?? '')
    const prepDesc = prepare(entry.description)
    const prepPlace = prepare(path)
    let total = 0
    for (const w of q.words) {
      const tier = wordTier(w, prepLabel, prepKeywords, prepDesc, prepPlace)
      if (tier === 0) return
      total += tier
    }
    hits.push({ entry, section, pageLabel, path, score: total, index })
  })
  hits.sort((a, b) => b.score - a.score || a.index - b.index)
  return hits.map(({ index: _i, ...rest }) => rest)
}

/** Where an entry lives for this viewer: its sub-page, or the section when it has no overview (settings-subpages D1). */
export function entryRoute(user: User, e: Pick<SettingsEntry, 'section' | 'page'>): Route & { view: 'settings' } {
  const section = resolveSection(user, e.section)
  // A detail view keeps its own address even when its section has no overview (settings-see-and-try D1).
  const page = section && e.page && (visiblePages(user, section).some((p) => p.id === e.page) || resolvePage(user, section, e.page)?.detail) ? e.page : undefined
  return { view: 'settings', section: e.section, ...(page ? { page } : {}) }
}

/**
 * Where an anchor of an earlier layout now lives (settings-subpages D4): a link
 * such as /settings/integrations#webhooks or /settings/general#date-time-heading
 * opens the sub-page, or the section, that holds it. Matches a sub-page id, a
 * page's earlier wrapper ids, then the index's anchors (same section first).
 */
export function anchorTarget(user: User, section: SettingsSectionId, anchor: string): { section: SettingsSectionId; page?: string; anchor?: string } | null {
  const own = SETTINGS_SECTIONS.find((s) => s.id === section)
  const byPage = own?.pages?.find((p) => p.id === anchor || p.anchors?.includes(anchor))
  if (byPage) return { section, page: byPage.id, ...(byPage.id === anchor || byPage.anchors?.[0] === anchor ? {} : { anchor }) }
  const entries = RAW_INDEX.filter((e) => e.anchor === anchor)
  const e = entries.find((x) => x.section === section) ?? entries[0]
  if (!e) return null
  const r = entryRoute(user, e)
  return { section: r.section!, ...(r.page ? { page: r.page } : {}), anchor }
}

// The element to scroll to, focus and briefly highlight once the page renders
// (settings search, the palette, in-app links): handed over out of band because
// the address carries only the section and sub-page.
let pending: string | null = null

export function requestSettingsFocus(anchor: string): void {
  pending = anchor
}

/** The setting a link asked to open, without taking it (a page that opens the part holding it). */
export function peekSettingsFocus(): string | null {
  return pending
}

export function takeSettingsFocus(): string | null {
  const a = pending
  pending = null
  return a
}

/** Opens the page that holds a setting, scrolled to it (settings search, the palette, in-app links). */
export function openSetting(user: User, e: Pick<SettingsEntry, 'section' | 'page'> & { anchor?: string }): void {
  if (e.anchor) requestSettingsFocus(e.anchor)
  navigate(entryRoute(user, e))
}
