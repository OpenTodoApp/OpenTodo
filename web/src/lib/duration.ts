// Duration estimates (OpenSpec `time-blocking`): parsing the detail panel's shorthand
// and formatting minutes for rows, blocks and capacity headers.
import { MAX_ESTIMATE_MINUTES, matchDuration } from './nlp/attributes'
import { currentLanguage, currentLocale } from './i18n/catalog'
import { resettable } from './moduleState'

export { MAX_ESTIMATE_MINUTES }

/** Presets offered next to the estimate input, in minutes. */
export const ESTIMATE_PRESETS = [15, 30, 45, 60, 90, 120] as const

/**
 * Parse an estimate typed by the user: `15m`, `45min`, `1h`, `1.5h`, `1h30`, `1h 30m`,
 * `1:30` or a bare number of minutes (`90`). Case and inner spaces are ignored; a
 * leading `+` (quick-add style) is accepted. Returns whole minutes in 1–10080, or
 * null for anything else (empty, zero, out of range, unparseable).
 */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '').replace(/^\+/, '')
  if (!s) return null
  const clock = /^(\d{1,3}):([0-5]\d)$/.exec(s)
  if (clock) return inRange(Number(clock[1]) * 60 + Number(clock[2]))
  // The quick-add matcher already knows the `+…` forms; reuse it so both entry points agree.
  return matchDuration(`+${s}`, { bareHourIsTime: false })
}

function inRange(n: number): number | null {
  return Number.isInteger(n) && n >= 1 && n <= MAX_ESTIMATE_MINUTES ? n : null
}

/** `15` → `15m`, `60` → `1h`, `90` → `1h 30m`; the syntax `parseDuration` accepts. Zero and negatives format as `0m`. */
export function formatMinutesSyntax(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  return m ? `${h}h ${m}m` : `${h}h`
}

interface DurationFormatter {
  format(value: { hours?: number; minutes?: number }): string
}
type DurationFormatCtor = new (locale: string, options: { style: 'short' }) => DurationFormatter

let cachedFormatterLocale = ''
let cachedFormatter: DurationFormatter | null = null
resettable('durationFormatter', () => {
  cachedFormatterLocale = ''
  cachedFormatter = null
})

/** The interface language's short duration format, or null in English / without Intl.DurationFormat. */
function localizedFormatter(): DurationFormatter | null {
  const Ctor = (Intl as typeof Intl & { DurationFormat?: DurationFormatCtor }).DurationFormat
  if (currentLanguage() === 'en' || typeof Ctor !== 'function') return null
  const locale = currentLocale()
  if (!cachedFormatter || cachedFormatterLocale !== locale) {
    cachedFormatter = new Ctor(locale, { style: 'short' })
    cachedFormatterLocale = locale
  }
  return cachedFormatter
}

/**
 * The duration as the interface shows it: the compact `15m` / `1h 30m` syntax in English,
 * the language's own short units elsewhere (`15 мин`, `1 ч 30 мин`) through
 * Intl.DurationFormat, and the syntax again where the engine has no DurationFormat.
 * Zero and negatives format as `0m`.
 */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  if (total === 0) return formatMinutesSyntax(0)
  const h = Math.floor(total / 60)
  const m = total % 60
  const formatter = localizedFormatter()
  if (formatter) return formatter.format(h ? (m ? { hours: h, minutes: m } : { hours: h }) : { minutes: m })
  return formatMinutesSyntax(total)
}
