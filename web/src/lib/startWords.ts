// The start chip's words (someday-and-evening D2, start-time D3, multi-day-tasks D5), shared by
// the web row and the native row (native-row-details).
import { formatDate, formatTime, logicalToday, type ResolvedDateTime } from './dates'
import { t } from './i18n'
import type { Span } from './span'
import { startClock } from './startClock'

/**
 * The start chip's words: Someday, "Starts 3 Nov" or "Started 3 Nov"; a span
 * (multi-day-tasks D5) shows its range in the date's place, so the chip reads
 * "until 5 Nov" once it has begun and nothing before.
 */
export function startWords(start: string, time: string | null, span: Span | null, p: ResolvedDateTime): string | null {
  if (span) return start > logicalToday() ? null : t('until {date}', { date: formatDate(span.last, 'compact', p) })
  if (start === 'someday') return t('Someday')
  // A start time (start-time D3) follows the date, and keeps the task waiting until then.
  const date = time ? `${formatDate(start, 'compact', p)} ${formatTime(time, p)}` : formatDate(start, 'compact', p)
  const ahead = start > logicalToday() || (!!time && `${start}T${time}` > startClock())
  return ahead ? t('Starts {date}', { date }) : t('Started {date}', { date })
}
