// Today's lead line (time-tracking D4, today-closed-list D1 and D6, away-periods D4): the day,
// "Away until Friday", the closed list's "3 of 5 · 4 done" and the planned total, then the
// tracked total, which the web header links to Statistics. The phone header and the native
// Today (native-today-android D1) read the same words from here.
import { useMemo } from 'react'
import { useFeature } from '../../lib/features'
import { dayTotalsParts } from '../../lib/time'
import { useDayTotals } from '../../lib/timeEntries'
import type { Task } from '../../lib/types'
import { useAwayMeta } from '../away/AwayMenu'
import { closedListMeta, type ClosedList } from './useClosedList'

export interface TodayLead {
  /** The line up to the planned total. */
  text: string
  /** The tracked total, when Time tracking is on and time was tracked. */
  tracked?: string
}

export function useTodayLead(on: boolean, today: string, heading: string, listed: readonly Task[], closed: Pick<ClosedList, 'fill' | 'doneToday'>): TodayLead {
  const totals = useDayTotals(listed, today, on)
  // The totals belong to Time tracking (workspace-feature-switches D4).
  const tracking = useFeature('time-tracking')
  const parts = tracking ? dayTotalsParts(totals.planned, totals.tracked) : null
  const away = useAwayMeta(today, on)
  const text = [heading, away, closedListMeta(closed), parts?.planned].filter(Boolean).join(' · ')
  const tracked = parts?.tracked || undefined
  return useMemo(() => ({ text, ...(tracked ? { tracked } : {}) }), [text, tracked])
}
