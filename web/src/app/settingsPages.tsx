// What each Settings page holds (OpenSpec changes ux-overhaul settings-navigation
// and settings-subpages): the cards of a one-page section, or of one sub-page of a
// section with an overview. Demo instances keep every card and disable the refused
// ones under one note at the top of the page.
import { type ReactNode, Suspense } from 'react'
import { lazy } from '../lib/lazy'
import type { User } from '../lib/types'
import { LearnMore, Notice, SettingsSection as SettingsCard } from '../ui'
import { useDemo } from '../lib/demo'
import { useHosted } from '../lib/hosted'
import { t } from '../lib/i18n'
import { noticeCopy, SETTINGS_COPY } from '../lib/settingsCopy'
import { HowYouWorkSection } from './method/HowYouWorkSection'
import { ProfileSection } from './profile/ProfileSection'
import { DateTimeSection } from './DateTimeSettings'
import { AssistantsPanel } from './AssistantsPanel'
import { AgentAccountsPage } from './AgentAccountsSection'
import { AppearanceSection, SidebarSection, TaskDetailsSection } from './AppearanceSection'
import { TabBarSection } from './TabBarSettings'
import { AppearancePreview, SettingsWithPreview } from './AppearancePreview'
import { SettingsDetailRow } from './SettingsDetailRow'
import { BackupsPanel } from './BackupsPanel'
import { AddPositionSection, QuickAddSettingsSection } from './QuickAddSettings'
import { FastestCaptureSection } from './FastestCapture'
import { DefaultRemindersSection, ReminderCardsSection, RemindersPreview, ReminderSoundSection } from './DefaultRemindersSettings'
import { RoutineRunsSection } from './routines/RoutineRunsSection'
import { VoiceSettingsSection } from './VoiceSettings'
import { CalendarSettingsSection } from './CalendarSettings'
import { PasswordSection } from './PasswordSection'
import { AdministrationSections } from './UsersPanel'
import { NotificationsSettings } from './NotificationsSettings'
import { AppBadgeSection } from './AppBadge'
import { IphonePushCard } from './IphonePushCard'
import { NotificationChannelsCard } from './NotificationChannels'
import { DigestCard } from './DigestCard'
import { ActivityPanel } from './ActivityPanel'
import { AuditPanel } from './AuditPanel'
import { SecurityPanel } from './SecurityPanel'
import { LinkedAccountsPanel, SsoPanel } from './SsoPanel'
import { ProjectInvitePolicyPanel } from './ProjectInvitePolicyPanel'
import { MfaPolicyPanel, TwoFactorPanel } from './TwoFactorPanel'
import { EncryptionPanel } from './EncryptionPanel'
import { AppLockSection } from './AppLockSettings'
import { AboutSection } from './AboutSection'
import { TokensSection } from './TokensSection'
import { WebhooksPanel } from './WebhooksPanel'
import { CalendarsSettings } from './CalendarsSettings'
import { IssuesPanel } from './IssuesPanel'
import { ConfigWarningsNotice } from './ConfigWarnings'
import { EmailInboxPanel } from './EmailInboxPanel'
import { FocusSection, KeyboardSection, LanguageSection } from './PreferencesPanels'
import { TodaySettingsPage } from './TodaySettings'
import { PrioritiesSection } from './PrioritiesSettings'
import { TasksSection } from './TasksSettings'
import { YourAppsSection } from './YourAppsSettings'
import { AppLinksSection } from './AppLinksSettings'
import { DailyNotesSection, ResurfaceSection } from './DailyNotesSettings'
// Daily notes (daily-notes): loaded when the page opens.
import { AutoArchiveSection } from './ProjectsSettings'
import { CaptureSection } from './CaptureSettings'
import { AttachmentSettingsPanel } from './AttachmentSettingsPanel'
import { OutgoingEmailPanel } from './OutgoingEmailPanel'
import { MapsServerPanel, MapsUserSection } from './locations/MapsSettings'
import { FeaturesSettings } from './FeaturesSettings'
import { AutomationsServerPanel } from './rules/AutomationsSettings'
import { TaskListsServerPanel } from './TaskListsServerPanel'
import { SpeechServerPanel } from './SpeechServerPanel'
import { BrandingPanel } from './BrandingPanel'
import { YourDataSection } from './DataSettings'
import { SessionPanel } from './AccountSettings'
import { AppSessions } from './AppSessions'
import { ConnectAppRow } from './ConnectApp'
import { ConnectedApps } from './ConnectedApps'
import { InvitationsPanel } from './MemberInvitations'
import { ServerArchivePanel } from './ServerArchivePanel'
import { WorkspacesSettings } from './WorkspacesSettings'
import { demoFeatures, joinList, type SettingsPage, type SettingsSection } from './settingsSections'

// Settings → AI → Assistant (in-app-assistant): part of the lazy assistant code.
const AssistantSettingsSection = lazy(() => import('./assistant/AssistantSettings'))
// Settings → Server → Backups → Database storage (op-log-compaction): owner only, loaded with the page.
// Settings → Notifications → Location reminders (location-reminders D4): loaded with the page.
const LocationRemindersSection = lazy(() => import('./LocationRemindersSettings').then((m) => ({ default: m.LocationRemindersSection })))
const DatabaseStoragePanel = lazy(() => import('./DatabaseStoragePanel').then((m) => ({ default: m.DatabaseStoragePanel })))

interface PageProps { user: User; demo: boolean; hosted: boolean; onLogout: () => void }

/** The cards of each sub-page, by `<section>/<page>`. */
const PAGES: Record<string, (p: PageProps) => ReactNode> = {
  'account/profile': ({ user }) => (
    <>
      <Anchor id="profile"><ProfileSection user={user} /></Anchor><Anchor id="how-you-work"><HowYouWorkSection /></Anchor>
      <SettingsCard title={t('More')} id="account-more">
        <SettingsDetailRow section="account" page="security" label={t('Security')} />
        <SettingsDetailRow section="account" page="language" label={t('Language and region')} />
        <SettingsDetailRow section="account" page="invitations" label={t('Invitations')} />
      </SettingsCard>
    </>
  ),
  'account/security': ({ user, demo, onLogout }) => (
    <>
      <Anchor id="security">
        <DemoDisabled on={demo}>
          <PasswordSection />
          <TwoFactorPanel user={user} />
          <SecurityPanel />
          <LinkedAccountsPanel />
        </DemoDisabled>
      </Anchor>
      <Anchor id="encryption"><DemoDisabled on={demo}><EncryptionPanel /></DemoDisabled></Anchor>
      {/* The Android app's lock (android-app-lock): only where the shell offers it, and never demo-disabled (it is the phone's). */}
      <AppLockSection />
      <Anchor id="sessions">
        <SessionPanel onLogout={onLogout}><AppSessions /><ConnectedApps /><ConnectAppRow /></SessionPanel>
        <ActivityPanel />
      </Anchor>
    </>
  ),
  'account/invitations': ({ demo }) => <Anchor id="invitations"><DemoDisabled on={demo}><InvitationsPanel /></DemoDisabled></Anchor>,
  'today/day': () => <TodaySettingsPage />,
  'features/focus': () => <FocusSection />,
  'general/tasks': () => <><PrioritiesSection /><TasksSection /><KeyboardSection /></>,
  'features/notes': () => <><DailyNotesSection /><ResurfaceSection /></>,
  'features/maps': () => <MapsUserSection />,
  'features/all': ({ user }) => <FeaturesSettings isOwner={user.role === 'owner'} />,
  // Settings → Language and region (settings-calm D2): the language, the formats and the calendar grid on one page.
  'account/language': () => <><LanguageSection /><DateTimeSection /><CalendarSettingsSection /></>,
  // The phone UI's switch sits with how the app looks; it shows only on a phone (phone-ui-trial D3).
  // settings-see-and-try D1, D3: the choices beside a preview; the sidebar and task details open as a detail view.
  'appearance/theme': ({ user }) => (
    <SettingsWithPreview preview={<AppearancePreview />}>
      <AppearanceSection author={user.name || user.email} />
      <SettingsCard title={t('Layout')} id="appearance-layout">
        <SettingsDetailRow section="appearance" page="layout" anchor="sidebar-counts" label={t('Sidebar')} />
        <SettingsDetailRow section="appearance" page="layout" anchor="task-open" label={t('Task details')} />
      </SettingsCard>
    </SettingsWithPreview>
  ),
  'appearance/layout': () => <><SidebarSection /><TabBarSection /><TaskDetailsSection /></>,
  // Default reminders touch no server feature, so they stay usable on the demo (default-reminders D8).
  // settings-see-and-try D1, D3: the defaults beside what they would ring; how reminders reach you opens as detail views.
  'notifications/reminders': () => (
    <SettingsWithPreview preview={<RemindersPreview />}>
      <DefaultRemindersSection />
      <ReminderSoundSection />
      <ReminderCardsSection />
      <SettingsCard title={t('How they reach you')} id="reminders-reach">
        <SettingsDetailRow section="notifications" page="push" label={t('Push notifications')} />
        <SettingsDetailRow section="notifications" page="channels" label={t('Delivery channels')} />
        <SettingsDetailRow section="notifications" page="digest" label={t('Weekly digest')} />
      </SettingsCard>
    </SettingsWithPreview>
  ),
  'notifications/push': ({ demo }) => <><DemoDisabled on={demo}><NotificationsSettings /></DemoDisabled><Suspense fallback={null}><LocationRemindersSection /></Suspense><AppBadgeSection /><RoutineRunsSection /></>,
  'notifications/channels': ({ user, demo }) => <DemoDisabled on={demo}><NotificationChannelsCard isOwner={user.role === 'owner'} /><IphonePushCard isOwner={user.role === 'owner'} /></DemoDisabled>,
  'notifications/digest': ({ demo }) => <DemoDisabled on={demo}><DigestCard /></DemoDisabled>,
  // The device's own ways first (fastest-capture); absent where there are none.
  'capture/quick-add': () => (
    <>
      <FastestCaptureSection /><QuickAddSettingsSection /><AddPositionSection />
      <SettingsCard title={t('Other ways in')} id="capture-other">
        <SettingsDetailRow section="capture" page="voice" label={t('Voice capture')} />
        <SettingsDetailRow section="capture" page="browser" label={t('Bookmarklet and extension')} />
        <SettingsDetailRow section="capture" page="email" label={t('Email to task')} />
      </SettingsCard>
    </>
  ),
  'capture/voice': () => <VoiceSettingsSection />,
  'capture/browser': () => <CaptureSection />,
  'capture/email': ({ demo }) => <DemoDisabled on={demo}><EmailInboxPanel /></DemoDisabled>,
  'integrations/calendars': ({ user, demo }) => (
    <>
      <DemoDisabled on={demo}><CalendarsSettings isOwner={user.role === 'owner'} email={user.email} /></DemoDisabled>
      <SettingsCard title={t('More')} id="integrations-more">
        <SettingsDetailRow section="integrations" page="issues" label={t('Issues')} />
        <SettingsDetailRow section="integrations" page="webhooks" label={t('Webhooks')} />
        <SettingsDetailRow section="integrations" page="your-apps" label={t('Your apps')} />
        <SettingsDetailRow section="integrations" page="app-links" label={t('Links to other apps')} />
        <SettingsDetailRow section="integrations" page="tokens" label={t('API tokens')} />
      </SettingsCard>
    </>
  ),
  'integrations/issues': ({ user, demo }) => <DemoDisabled on={demo}><IssuesPanel isOwner={user.role === 'owner'} /></DemoDisabled>,
  'integrations/webhooks': ({ user, demo, hosted }) => <DemoDisabled on={demo}><WebhooksPanel isOwner={user.role === 'owner' && !hosted} /></DemoDisabled>,
  'integrations/tokens': ({ user, demo, hosted }) => <DemoDisabled on={demo}><TokensSection isOwner={user.role === 'owner' && !hosted} /></DemoDisabled>,
  // ai-settings-clarity D2: this device's switches close the Assistant page.
  'ai/assistant': ({ user, demo, hosted }) => (
    <Anchor id="ai"><DemoDisabled on={demo}><Suspense fallback={null}><AssistantSettingsSection isOwner={user.role === 'owner' && !hosted} part="assistant" /></Suspense></DemoDisabled></Anchor>
  ),
  'ai/routines': ({ user, demo, hosted }) => (
    <DemoDisabled on={demo}><Suspense fallback={null}><AssistantSettingsSection isOwner={user.role === 'owner' && !hosted} part="routines" /></Suspense></DemoDisabled>
  ),
  'integrations/your-apps': () => <YourAppsSection />,
  'integrations/app-links': () => <AppLinksSection />,
  'ai/apps': ({ user, demo, hosted }) => <DemoDisabled on={demo}><AssistantsPanel isOwner={user.role === 'owner' && !hosted} /></DemoDisabled>,
  'ai/agents': ({ user, demo, hosted }) => <DemoDisabled on={demo}><AgentAccountsPage isOwner={user.role === 'owner' && !hosted} /></DemoDisabled>,
  'people/users': ({ user, demo }) => <><ConfigWarningsNotice user={user} /><DemoDisabled on={demo}><AdministrationSections user={user} /></DemoDisabled></>,
  'people/access-policies': ({ demo }) => <Anchor id="access-policies"><DemoDisabled on={demo}><MfaPolicyPanel /><ProjectInvitePolicyPanel /></DemoDisabled></Anchor>,
  'people/sso': ({ demo }) => <DemoDisabled on={demo}><SsoPanel /></DemoDisabled>,
  // Backups, then the database file and notes compaction (op-log-compaction D7).
  'server/backups': ({ user, demo }) => <DemoDisabled on={demo}><BackupsPanel /><ServerArchivePanel card="backup-download" /><Suspense fallback={null}><DatabaseStoragePanel isOwner={user.role === 'owner'} /></Suspense></DemoDisabled>,
  'server/download': () => <ServerArchivePanel />,
  'server/attachments': () => <AttachmentSettingsPanel />,
  // Outgoing email (outgoing-email change): the owner's SMTP settings; a demo instance never builds the mailer.
  'server/outgoing-email': ({ demo }) => <DemoDisabled on={demo}><OutgoingEmailPanel /></DemoDisabled>,
  // Branding (instance-branding): the owner's name and logo; a demo keeps the app's own.
  'server/branding': ({ demo }) => <DemoDisabled on={demo}><BrandingPanel /></DemoDisabled>,
  // Maps (task-locations D6): the owner's switch and providers; off on a demo unless OPENTODO_MAPS=on.
  'server/defaults': ({ demo }) => <DemoDisabled on={demo}><MapsServerPanel /><TaskListsServerPanel /></DemoDisabled>,
  // Automation rules (automation-rules D9): the owner's switch; nothing runs on a demo.
  'server/automations': ({ demo }) => <DemoDisabled on={demo}><AutomationsServerPanel /></DemoDisabled>,
  // Speech to text (settings-refresh D7): the owner's speech service; never on a demo.
  'server/speech': ({ demo }) => <DemoDisabled on={demo}><SpeechServerPanel /></DemoDisabled>,
  'server/audit': () => <Anchor id="audit-log"><AuditPanel /></Anchor>,
}

/** The cards of a section that is one page (no overview). */
function SectionCards({ section, user, onLogout, demo, hosted }: { section: SettingsSection } & PageProps) {
  switch (section.id) {
    case 'workspaces':
      return <WorkspacesSettings user={user} />
    case 'about':
      return <AboutSection user={user} />
    case 'data':
      return <><YourDataSection demo={demo} isOwner={user.role === 'owner'} /><Anchor id="projects"><AutoArchiveSection /></Anchor></>
    default: {
      // A section whose only visible sub-page is the page itself (an admin's People).
      const only = section.pages?.find((p) => PAGES[`${section.id}/${p.id}`])
      return only ? <>{PAGES[`${section.id}/${only.id}`]({ user, onLogout, demo, hosted })}</> : null
    }
  }
}

/** The cards of a section or sub-page, under the demo note when the demo refuses some of them. */
export function SettingsPageContent({ section, page, sole, user, onLogout }: { section: SettingsSection; page: SettingsPage | null; sole?: SettingsPage | null; user: User; onLogout: () => void }) {
  const demo = !!useDemo()
  // A hosted service's operator owns the server-level settings (multi-tenant-host D4).
  const hosted = useHosted()
  const shown = page ?? sole ?? null
  const refused = demo ? demoFeatures(user, section, shown, hosted) : []
  const props = { user, onLogout, demo, hosted }
  const render = shown ? PAGES[`${section.id}/${shown.id}`] : undefined
  return (
    <>
      {refused.length > 0 && <DemoRestrictedNote features={refused} />}
      {render ? render(props) : <SectionCards section={section} {...props} />}
    </>
  )
}

/** The demo note on a section's overview, naming what its pages refuse. */
export function SectionDemoNote({ section, user }: { section: SettingsSection; user: User }) {
  const demo = !!useDemo()
  const hosted = useHosted()
  const refused = demo ? demoFeatures(user, section, null, hosted) : []
  return refused.length > 0 ? <DemoRestrictedNote features={refused} /> : null
}

/** A focusable landmark for a legacy address or a search result inside a page. */
function Anchor({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id} tabIndex={-1} className="space-y-8 outline-none" data-settings-anchor={id}>{children}</div>
}

/** On a demo instance, the refused cards stay visible with their controls disabled (settings-navigation "Demo instance sections"). */
function DemoDisabled({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>
  return <fieldset disabled className="m-0 min-w-0 space-y-8 border-0 p-0" data-demo-disabled>{children}</fieldset>
}

/**
 * The demo note once at the top of a page, naming the rows whose controls are disabled:
 * one line, with Learn more opening the demo section of the getting-started guide
 * (settings-copy D6), which says what the sandbox is and how to run your own server.
 */
export function DemoRestrictedNote({ features }: { features: string[] }) {
  const learn = (
    <LearnMore screen={SETTINGS_COPY.demo.learnMore} topic={t('Demo instance')} className="text-meta" />
  )
  return (
    <div data-testid="demo-restricted">
      <Notice tone="info" action={learn}>
        {noticeCopy('demo', 'restricted', { variant: features.length === 1 ? 'one' : 'other', values: { features: joinList(features.map((x) => t(x))) } })}
      </Notice>
    </div>
  )
}
