import { saveGridPrefs, useUserPrefsRow } from '../lib/localData'
import { type GridPrefs, MAX_END_HOUR } from '../lib/calendar'
import { formatMinutes } from '../lib/duration'
import { useCalendarSubscriptions } from '../lib/liveData'
import { readDayStart } from '../lib/userPrefs'
import { Select, Switch } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { useGridPrefs } from './CalendarView'
import { t } from '../lib/i18n'
import { cardCopy, rowCopy } from '../lib/settingsCopy'

const HOURS = Array.from({ length: MAX_END_HOUR + 1 }, (_, h) => h)
const DAY_LENGTHS = [240, 300, 360, 420, 480, 540, 600, 720]
const hour = (h: number) => (h > 24 ? `${String(h - 24).padStart(2, '0')}:00 (+1)` : `${String(h).padStart(2, '0')}:00`)

/** Day and Week view preferences (OpenSpec `time-blocking`, design D7): this device only, never synced. */
export function CalendarSettingsSection() {
  const prefs = useGridPrefs()
  const dayStartHour = Math.floor(readDayStart(useUserPrefsRow()) / 60)
  // "Count meetings in capacity" is offered only while the device knows a calendar (meeting-aware-capacity D2).
  const hasCalendars = useCalendarSubscriptions().length > 0
  return <CalendarSettingsView prefs={prefs} dayStartHour={dayStartHour} hasCalendars={hasCalendars} onSave={(patch) => void saveGridPrefs({ ...prefs, ...patch })} />
}

export function CalendarSettingsView({ prefs, dayStartHour = 0, hasCalendars = false, onSave }: { prefs: GridPrefs; dayStartHour?: number; hasCalendars?: boolean; onSave: (patch: Partial<GridPrefs>) => void }) {
  const lengths = DAY_LENGTHS.includes(prefs.dayLength) ? DAY_LENGTHS : [...DAY_LENGTHS, prefs.dayLength].sort((a, b) => a - b)
  const maxEnd = Math.min(MAX_END_HOUR, Math.max(24 + dayStartHour, prefs.endHour))
  return (
    <SettingsSection {...cardCopy('calendar')}>
      <SettingRow {...rowCopy('calendar', 'gridStart')} htmlFor="grid-start" control={
        <Select id="grid-start" className="sm:w-32" aria-label={t('Grid start hour')} value={prefs.startHour}
          onChange={(e) => onSave({ startHour: Number(e.target.value), endHour: Math.max(prefs.endHour, Number(e.target.value) + 1) })}>
          {HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{hour(h)}</option>)}
        </Select>
      } />
      <SettingRow {...rowCopy('calendar', 'gridEnd')}
        description={dayStartHour === 0 ? t('Set "My day starts at" in Date & time to extend past 24:00.') : undefined}
        htmlFor="grid-end" control={
        <Select id="grid-end" className="sm:w-36" aria-label={t('Grid end hour')} value={prefs.endHour} onChange={(e) => onSave({ endHour: Number(e.target.value) })}>
          {HOURS.filter((h) => h > prefs.startHour && h <= maxEnd).map((h) => <option key={h} value={h}>{hour(h)}</option>)}
        </Select>
      } />
      <SettingRow {...rowCopy('calendar', 'dayLength')} htmlFor="day-length" control={
        <Select id="day-length" className="sm:w-32" aria-label={t('Day length')} value={prefs.dayLength} onChange={(e) => onSave({ dayLength: Number(e.target.value) })}>
          {lengths.map((m) => <option key={m} value={m}>{formatMinutes(m)}</option>)}
        </Select>
      } />
      {hasCalendars && (
        <SettingRow {...rowCopy('calendar', 'countEvents')} htmlFor="count-events"
          control={<span data-count-events-switch><Switch id="count-events" checked={prefs.countEvents} onChange={(on) => onSave({ countEvents: on })} label={t('Count meetings in capacity')} hideLabel /></span>} />
      )}
    </SettingsSection>
  )
}
