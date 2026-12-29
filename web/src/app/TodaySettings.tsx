// Settings → Today (OpenSpec change settings-see-and-try): how the app opens and how
// Today fills, on one page beside a sample Today (design D3). Every row is the same
// preference as before, saved the same way; only its place changed. The sample is the
// theme preview's tasks, never the user's own (TodayPreview).
import { t } from '../lib/i18n'
import { SettingsSection } from '../ui'
import { SettingsWithPreview } from './AppearancePreview'
import { ClosedListSection } from './ClosedListSettings'
import { DailyFocusSection } from './method/HowYouWorkSection'
import { BriefingSection, DayPartsSection, StartViewSection } from './PreferencesPanels'
import { TodayPreview } from './TodayPreview'

export function TodaySettingsPage() {
  return (
    <SettingsWithPreview preview={<TodayPreview />}>
      <SettingsSection title={t('Start view')}>
        <StartViewSection bare />
        <BriefingSection bare />
      </SettingsSection>
      <SettingsSection title={t('The list')}>
        <DayPartsSection bare />
        <ClosedListSection bare />
      </SettingsSection>
      <SettingsSection title={t('Today’s focus')}>
        <DailyFocusSection />
      </SettingsSection>
    </SettingsWithPreview>
  )
}
