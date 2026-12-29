// Settings → Integrations → Calendars (OpenSpec change settings-calm, design D2): the CalDAV
// apps, the calendar feeds and the calendar sync, one page with a segmented control in
// place of three sub-pages. Each part keeps its own panel and its own demo rules.
import { useState } from 'react'
import { SegmentedControl, useMediaQuery } from '../ui'
import { t } from '../lib/i18n'
import { CaldavPanel } from './CaldavPanel'
import { CalendarFeedsPanel } from './CalendarFeedsPanel'
import { CalendarSyncPanel } from './CalendarSyncPanel'
import { peekSettingsFocus } from './settingsIndex'

type CalendarPart = 'apps' | 'feeds' | 'sync'

// A calendar sign-in returns to the sync address with its result in the query (?calendar-sync=…),
// so that visit opens the Sync part where the result is shown, as does a link to the
// calendar sync card (a calendar view's "hasn't synced" line, the settings search).
function initialPart(): CalendarPart {
  if (typeof window === 'undefined') return 'apps'
  if (peekSettingsFocus()?.startsWith('calendar-sync')) return 'sync'
  return new URLSearchParams(window.location.search).has('calendar-sync') ? 'sync' : 'apps'
}

export function CalendarsSettings({ isOwner, email }: { isOwner: boolean; email: string }) {
  const [part, setPart] = useState<CalendarPart>(initialPart)
  // On a phone the three fill the row, each as wide as its own name, so a long one is never cut.
  const phone = !useMediaQuery('(min-width: 40rem)')
  return (
    <div className="space-y-6">
      <SegmentedControl<CalendarPart>
        fill={phone}
        label={t('Calendars')}
        value={part}
        onChange={setPart}
        options={[
          { id: 'apps', label: t('CalDAV apps') },
          { id: 'feeds', label: t('Feeds') },
          { id: 'sync', label: t('Sync') },
        ]}
      />
      {part === 'apps' && <CaldavPanel isOwner={isOwner} email={email} />}
      {part === 'feeds' && <CalendarFeedsPanel isOwner={isOwner} />}
      {part === 'sync' && <CalendarSyncPanel isOwner={isOwner} />}
    </div>
  )
}
