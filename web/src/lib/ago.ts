// How long ago, or how far off, a day is, in the app's language: "3 weeks ago", "in 8 days".
import { t } from './i18n'
import { currentLocale } from './i18n/catalog'

const words = () => new Intl.RelativeTimeFormat(currentLocale(), { numeric: 'auto' })

/** "8 months ago", "yesterday", "Today". */
export function agoWords(days: number): string {
  if (days < 1) return t('Today')
  if (days < 14) return words().format(-days, 'day')
  if (days < 60) return words().format(-Math.round(days / 7), 'week')
  if (days < 365) return words().format(-Math.round(days / 30), 'month')
  return words().format(-Math.round(days / 365), 'year')
}

/** "in 8 days", "tomorrow", "today". */
export const inDaysWords = (days: number): string => words().format(days, 'day')
