import type { Meta, StoryObj } from '@storybook/react-vite'
import type { PushState } from '../lib/push'
import type { EmailInbox } from '../lib/types'
import { SHIPPED } from '../locales'
import { CalendarSettingsView } from './CalendarSettings'
import { CaptureView } from './CaptureSettings'
import { DateTimeView } from './DateTimeSettings'
import { EmailInboxView, type EmailInboxViewProps } from './EmailInboxPanel'
import { NotificationsView, PushDelivery } from './NotificationsSettings'
import { KeyboardView, LanguageView, StartViewView } from './PreferencesPanels'
import { AutoArchiveView } from './ProjectsSettings'
import { PrioritiesView } from './PrioritiesSettings'
import { resolveDateTime } from '../lib/dates'
import { QuickAddSettingsSection } from './QuickAddSettings'
import { VoiceConsentDialog } from './VoiceConsent'
import { VoiceSettingsSection } from './VoiceSettings'

const noop = () => {}
const now = 1_760_000_060_000

const push: PushState = {
  supported: true, available: true, permission: 'granted', enabled: true, includeContent: false, notify: { reminder: true, assigned: false, mentioned: false, unblocked: false, status: false, page: false, routine: false }, needsRenewal: false,
  serviceWorker: true, serverUnreachable: false,
  subscription: { id: 's', deviceId: 'dev', includeContent: false, createdAt: 1, lastOkAt: now - 3_600_000, lastError: '', failures: 0, needsRenewal: false },
}
const notif = (state: PushState | null, message: { kind: 'error' | 'info'; text: string } | null = null) => (
  <NotificationsView state={state} busy={false} message={message} onEnable={noop} onIncludeContent={noop} onRenew={noop} now={now}
    delivery={state && <PushDelivery state={state} lastTest={null} online dev={false} busy={false} phase="idle" onTest={noop} onLocalTest={noop} onAction={noop} />} />
)

const inbox: EmailInbox = { enabledByOperator: true, address: 'todo+k3f9abc@example.com', enabled: true, allowlist: [], hourlyLimit: 60 }
const email = (over: Partial<EmailInboxViewProps>) => (
  <EmailInboxView inbox={inbox} draft="" copied={false} error={null} busy={false} onCopy={noop} onRotate={noop} onToggle={noop} onDraftChange={noop} onSaveAllowlist={noop} {...over} />
)

const meta: Meta = { title: 'Settings/App' }
export default meta
export const Preferences: StoryObj = {
  render: () => (
    <div className="space-y-6">
      <StartViewView views={[{ id: 'v1', name: 'Morning review' } as never]} startView="today" onChange={noop} />
      <CalendarSettingsView prefs={{ startHour: 6, endHour: 22, dayLength: 480, planDays: 14, countEvents: false, hourHeight: 48 }} onSave={noop} />
      <KeyboardView vim={false} onVim={noop} />
    </div>
  ),
}
// Language (app-localization): System first, naming what it resolves to; the failure when a catalog cannot load.
export const Language: StoryObj = { render: () => <LanguageView value="system" system="English" onChange={noop} /> }
// A community language (more-languages D4): listed after the maintained ones, with its caption once picked.
export const LanguageCommunity: StoryObj = { render: () => <LanguageView value="ru" system="English" languages={SHIPPED} onChange={noop} /> }
export const LanguageUnavailable: StoryObj = { render: () => <LanguageView value="de" system="English" status="failed" onChange={noop} /> }
// Date and time (date-time-preferences): a fixed day so the week strip is stable.
const dayMonth = { date_format: 'day-month', time_format: '24h', week_start: 'sun' } as const
export const DateAndTime: StoryObj = {
  render: () => <DateTimeView prefs={dayMonth} resolved={resolveDateTime(dayMonth, { order: 'MD', hour12: true, weekStart: 0 })} onChange={noop} today="2026-10-14" />,
}
// Priorities (priority-names): the defaults, then two names and one at the 24-character stop (a phone stacks the fields).
export const Priorities: StoryObj = { render: () => <PrioritiesView names={['', '', '', '']} onChange={noop} onReset={noop} /> }
export const PrioritiesNamed: StoryObj = { render: () => <PrioritiesView names={['Must', 'Should', 'Could, when there’s time', '']} onChange={noop} onReset={noop} /> }
// A workspace's own names (priority-names-per-workspace): one named, the others empty with the general name as placeholder.
export const PrioritiesWorkspace: StoryObj = { render: () => <PrioritiesView copy="workspace-priorities" names={['Paid', '', '', '']} placeholders={['Must', 'Should', 'Priority 3', 'No priority']} onChange={noop} onReset={noop} /> }
export const NotificationsOn: StoryObj = { render: () => notif(push) }
export const NotificationsBlocked: StoryObj = { render: () => notif({ ...push, enabled: false, permission: 'denied', subscription: null }) }
export const NotificationsRenew: StoryObj = { render: () => notif({ ...push, needsRenewal: true, subscription: { ...push.subscription!, failures: 5, lastError: 'push service answered 410' } }, { kind: 'error', text: 'The push service refused the subscription.' }) }
export const NotificationsServerOff: StoryObj = { render: () => notif({ ...push, available: false }) }
export const CaptureQuickAddAndVoice: StoryObj = { render: () => <div className="space-y-6"><QuickAddSettingsSection /><VoiceSettingsSection /></div> }
export const CaptureBookmarklet: StoryObj = { render: () => <CaptureView code="javascript:void(0)" copied="yes" onCopy={noop} /> }
export const EmailOn: StoryObj = { render: () => email({ copied: true }) }
export const EmailOff: StoryObj = { render: () => email({ inbox: { ...inbox, enabled: false, allowlist: ['me@example.org'] }, draft: 'me@example.org\nyou@example.org' }) }
export const EmailOffline: StoryObj = { render: () => email({ inbox: null }) }
export const EmailOperatorOff: StoryObj = { render: () => email({ inbox: { ...inbox, enabledByOperator: false, address: null } }) }
export const EmailError: StoryObj = { render: () => email({ error: 'allowlist: "nope" is not an email address' }) }
export const Projects: StoryObj = { render: () => <AutoArchiveView on onChange={noop} /> }
export const ProjectsEmpty: StoryObj = { render: () => <AutoArchiveView on={false} onChange={noop} /> }
/** Voice consent (screen-stories-rare D2): the statement shown before dictation turns on, with this browser recognising speech. */
export const CaptureVoiceConsent: StoryObj = {
  render: () => <VoiceConsentDialog confirming={{ recognizer: 'browser', enable: true }} host="" encrypted={false} onCancel={noop} onConfirm={noop} />,
}
