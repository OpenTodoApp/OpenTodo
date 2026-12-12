// "A year of notes" (OpenSpec change notes-statistics, D3): notes written per logical
// day for the 53 weeks ending today, in the grid of "A year of done tasks". No streak,
// no score, no selection; Show as table gives one row per month.
import { useCallback } from 'react'
import { formatDate, monthName, weekdayName } from '../../lib/dates'
import type { Heatmap as HeatmapData } from '../../lib/dashboard'
import { t } from '../../lib/i18n'
import { ChartFigure, Heatmap, type HeatDay } from './charts'

/** The month name over the week column holding the 1st of a month, else nothing. */
export function heatColumnLabels(weeks: HeatmapData['weeks']): string[] {
  return weeks.map((col) => {
    const first = col.find((d) => d?.date.slice(8) === '01')
    return first ? monthName(first.date, 'short') : ''
  })
}

/** Show as table: one row per month, the count of each day of the month. */
export function heatMonthRows(weeks: HeatmapData['weeks']): string[][] {
  const months = new Map<string, string[]>()
  for (const d of weeks.flat()) {
    if (!d) continue
    const key = d.date.slice(0, 7)
    const row = months.get(key) ?? Array.from({ length: 31 }, () => '')
    row[Number(d.date.slice(8)) - 1] = String(d.count)
    months.set(key, row)
  }
  return [...months.entries()].map(([m, r]) => [monthName(m, 'long', true), ...r])
}

export const heatTableHead = (): string[] => [t('Month'), ...Array.from({ length: 31 }, (_, i) => String(i + 1))]

export function YearOfNotes({ heat, weekStart }: { heat: HeatmapData; weekStart: number }) {
  const { weeks, total, busiest } = heat
  const tip = useCallback((d: HeatDay) => t('{date}: {n, plural, one {# note} other {# notes}}', { date: formatDate(d.date, 'long'), n: d.count }), [])
  if (!busiest) return null
  const summary = t('{total, plural, one {# note} other {# notes}} written in the last 53 weeks; busiest day {date} with {n}.', { total, date: formatDate(busiest.date, 'long'), n: busiest.count })
  return (
    <ChartFigure title={t('A year of notes')} summary={summary} className="col-span-full" testId="notes-heatmap"
      table={{ head: heatTableHead(), rows: heatMonthRows(weeks) }}>
      <Heatmap weeks={weeks} tip={tip} summary={summary} columnLabels={heatColumnLabels(weeks)} legend={false}
        rowLabels={Array.from({ length: 7 }, (_, i) => weekdayName((weekStart + i) % 7, 'short'))} />
    </ChartFigure>
  )
}
