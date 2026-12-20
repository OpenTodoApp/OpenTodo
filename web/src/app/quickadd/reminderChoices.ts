// The reminder tool's presets (OpenSpec change quick-add-reminder, D1, D2): at the due time,
// 15 minutes, an hour and a day before (only while the line has a due), and tomorrow at 09:00;
// then Custom…, which starts the reminder word for a phrase typed by hand. Shared by the web
// sheet, a list's line and the engine's `reminder` tool for the native sheets.
import { addDaysISO, formatTime, type ResolvedDateTime } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { describeOffset, type ReminderPhrase } from '../../lib/nlp'

export interface ReminderChoice {
  id: string
  label: string
  reminder: ReminderPhrase
}

const OFFSETS = [0, -15, -60, -1440]
const MOMENT = '09:00'

const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1)

export function reminderChoices(hasDue: boolean, today: string, dateTime: ResolvedDateTime): ReminderChoice[] {
  const offsets = hasDue ? OFFSETS.map((m): ReminderChoice => ({ id: `offset${m}`, label: capital(describeOffset(m)), reminder: { kind: 'offset', minutes: m } })) : []
  return [...offsets, { id: 'tomorrow', label: `${t('Tomorrow')} ${formatTime(MOMENT, dateTime)}`, reminder: { kind: 'moment', date: addDaysISO(today, 1), time: MOMENT } }]
}

export const customLabel = () => t('Custom…')
