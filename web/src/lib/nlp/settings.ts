// Per-device quick-add preferences. Stored only in this browser's localStorage and
// never synced (natural-language-capture: "Per-device parsing toggle").
import { activeLanguages, hasVocabulary, languageDayMonthOrder as vocabularyDayMonthOrder, loadVocabularies, type DayMonthOrder } from './vocab'
import { loadChinese } from './segment'
import { createStoredValue, jsonCodec, writeJSON } from '../deviceStorage'

export interface QuickAddSettings {
  /** Parse natural language in quick add. */
  enabled: boolean
  /** Explicit language list, or null to follow the browser's preferred languages. */
  languages: string[] | null
  /** A recognised due date stays in the title as typed (#3432); the task still gets the date. */
  keepDates?: boolean
}

export const DEFAULT_QUICK_ADD_SETTINGS: QuickAddSettings = { enabled: true, languages: null }

const KEY = 'opentodo.quickadd'

// Private mode, blocked storage or an unreadable value: parsing still works with the defaults.
const stored = createStoredValue(KEY, jsonCodec<QuickAddSettings>(DEFAULT_QUICK_ADD_SETTINGS, (v) => {
  if (v === null || typeof v !== 'object') return null
  const o = v as Partial<QuickAddSettings> & { dayMonthOrder?: unknown }
  const s: QuickAddSettings = {
    enabled: typeof o.enabled === 'boolean' ? o.enabled : true,
    languages: Array.isArray(o.languages) ? o.languages.filter((l): l is string => typeof l === 'string' && hasVocabulary(l)) : null,
    ...(o.keepDates === true ? { keepDates: true } : {}),
  }
  // The device-level numeric order of earlier versions is ignored and dropped
  // from the key (settings-refresh D6): numeric dates follow the date format.
  if ('dayMonthOrder' in o) writeJSON(KEY, s)
  return s
}), { crossTab: true })

export const loadQuickAddSettings: () => QuickAddSettings = stored.get

/** Stores the settings on this device (a per-device convenience only). */
export const saveQuickAddSettings: (s: QuickAddSettings) => void = stored.set

/** Call `fn` whenever the settings change in this tab or another tab. */
export const onQuickAddSettingsChange: (fn: () => void) => () => void = stored.subscribe

/**
 * The language tags handed to the parser: the device's explicit list, else the
 * interface language (app-localization D5; omitted or 'system' when none is
 * chosen) followed by the browser's languages. English is always active.
 */
export function resolveLanguages(s: QuickAddSettings, browser: readonly string[], language?: string | null): string[] {
  const out = activeLanguages(s.languages !== null ? s.languages : language && language !== 'system' ? [language, ...browser] : browser)
  // Chinese reads through a segmenter loaded only for those who use it (#3288): start it now, before the first keystroke.
  if (out.includes('zh')) void loadChinese()
  // So does every vocabulary but English (lazy-quick-add-vocabularies).
  void loadVocabularies(out)
  return out
}

/** What decided the numeric date order. */
export type DayMonthOrderSource = 'date-format' | 'language'

/**
 * Numeric date order and what decided it (settings-refresh D6; natural-language-
 * capture "Numeric dates follow the date format"): the user's date format when it
 * is day-month or month-day, else the language rule (design D2 of
 * natural-language-capture) for iso and system.
 */
export function dayMonthOrderSource(
  s: QuickAddSettings, browser: readonly string[], prefs?: { date_format?: string } | null,
): { order: DayMonthOrder; source: DayMonthOrderSource } {
  if (prefs?.date_format === 'day-month' || prefs?.date_format === 'day-month-dots') return { order: 'DM', source: 'date-format' }
  if (prefs?.date_format === 'month-day') return { order: 'MD', source: 'date-format' }
  return { order: languageDayMonthOrder(s, browser), source: 'language' }
}

/**
 * Numeric date order: the date format preference, else M/D
 * only when the first preference is US-style English ("en", "en-US"), D/M for
 * every other bundled language and for English outside the US (design D2).
 */
export function resolveDayMonthOrder(s: QuickAddSettings, browser: readonly string[], prefs?: { date_format?: string } | null): DayMonthOrder {
  return dayMonthOrderSource(s, browser, prefs).order
}

function languageDayMonthOrder(s: QuickAddSettings, browser: readonly string[]): DayMonthOrder {
  const first = (s.languages !== null ? s.languages[0] : browser.find((t) => hasVocabulary(t.toLowerCase().split(/[-_]/)[0]))) ?? 'en'
  const [lang, region] = first.toLowerCase().split(/[-_]/)
  if (lang === 'en') return !region || region === 'us' ? 'MD' : 'DM'
  return hasVocabulary(lang) ? vocabularyDayMonthOrder(lang) : 'MD'
}

/** `45` → `45m`, `90` → `1h30m`, `120` → `2h`. */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return m ? `${h}h${m}m` : `${h}h`
}
