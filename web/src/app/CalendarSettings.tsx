import { saveGridPrefs } from '../lib/localData'
import { type GridPrefs } from '../lib/calendar'
import { formatMinutes } from '../lib/duration'
import { useCalendarSubscriptions } from '../lib/liveData'
import { Select, Switch } from '../ui'
import { SettingRow, SettingsSection } from '../ui'
import { useGridPrefs } from './CalendarView'
import { t } from '../lib/i18n'
import { cardCopy, rowCopy } from '../lib/settingsCopy'

const HOURS = Array.from({ length: 25 }, (_, h) => h)
const DAY_LENGTHS = [240, 300, 360, 420, 480, 540, 600, 720]
const hour = (h: number) => `${String(h).padStart(2, '0')}:00`

/** Day and Week view preferences (OpenSpec `time-blocking`, design D7): this device only, never synced. */
export function CalendarSettingsSection() {
  const prefs = useGridPrefs()
  // "Count meetings in capacity" is offered only while the device knows a calendar (meeting-aware-capacity D2).
  const hasCalendars = useCalendarSubscriptions().length > 0
  return <CalendarSettingsView prefs={prefs} hasCalendars={hasCalendars} onSave={(patch) => void saveGridPrefs({ ...prefs, ...patch })} />
}

export function CalendarSettingsView({ prefs, hasCalendars = false, onSave }: { prefs: GridPrefs; hasCalendars?: boolean; onSave: (patch: Partial<GridPrefs>) => void }) {
  const lengths = DAY_LENGTHS.includes(prefs.dayLength) ? DAY_LENGTHS : [...DAY_LENGTHS, prefs.dayLength].sort((a, b) => a - b)
  return (
    <SettingsSection {...cardCopy('calendar')}>
      <SettingRow {...rowCopy('calendar', 'gridStart')} htmlFor="grid-start" control={
        <Select id="grid-start" className="sm:w-32" aria-label={t('Grid start hour')} value={prefs.startHour}
          onChange={(e) => onSave({ startHour: Number(e.target.value), endHour: Math.max(prefs.endHour, Number(e.target.value) + 1) })}>
          {HOURS.slice(0, 24).map((h) => <option key={h} value={h}>{hour(h)}</option>)}
        </Select>
      } />
      <SettingRow {...rowCopy('calendar', 'gridEnd')} htmlFor="grid-end" control={
        <Select id="grid-end" className="sm:w-32" aria-label={t('Grid end hour')} value={prefs.endHour} onChange={(e) => onSave({ endHour: Number(e.target.value) })}>
          {HOURS.filter((h) => h > prefs.startHour).map((h) => <option key={h} value={h}>{hour(h)}</option>)}
        </Select>
      } />
      <SettingRow {...rowCopy('calendar', 'dayLength')} htmlFor="day-length" control={
        <Select id="day-length" className="sm:w-32" aria-label={t('Day length')} value={prefs.dayLength} onChange={(e) => onSave({ dayLength: Number(e.target.value) })}>
          {lengths.map((m) => <option key={m} value={m}>{formatMinutes(m)}</option>)}
        </Select>
      } />
      <SettingRow {...rowCopy('calendar', 'weekCapacity')} htmlFor="week-capacity"
        control={<span data-week-capacity-switch><Switch id="week-capacity" checked={!!prefs.weekCapacity} onChange={(on) => onSave({ weekCapacity: on })} label={t('Day totals in Week')} hideLabel /></span>} />
      {hasCalendars && (
        <SettingRow {...rowCopy('calendar', 'countEvents')} htmlFor="count-events"
          control={<span data-count-events-switch><Switch id="count-events" checked={prefs.countEvents} onChange={(on) => onSave({ countEvents: on })} label={t('Count meetings in capacity')} hideLabel /></span>} />
      )}
    </SettingsSection>
  )
}
