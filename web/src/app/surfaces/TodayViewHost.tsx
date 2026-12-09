// The `today` view's provider (native-today-android D1): mounted by the channel host while a
// surface subscribes, it works out the view from the live list model and hands every new
// one to the subscribers; the channel coalesces them per frame. Its own chunk.
import { useEffect, useState } from 'react'
import type { ShellListView } from '../../generated/bridge'
import type { Task } from '../../lib/types'
import { useTodayView } from './useTodayView'

export interface TodayFeed {
  emits: Set<(view: ShellListView) => void>
  /** The last view sent, for a new subscriber. */
  last: ShellListView | null
  /** The day order's tasks, for a reorder intent. */
  dayOrder: readonly Task[]
  /** Today's fold, for the `fold` intent (native-lists-android D3). */
  fold: (section: string, open: boolean) => boolean
}

/** The clock for Up next: the minute, as the glance reads it. */
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  return now
}

export default function TodayViewHost({ feed }: { feed: TodayFeed }): null {
  const { view, dayOrder, fold } = useTodayView(useMinute())
  useEffect(() => { feed.dayOrder = dayOrder; feed.fold = fold }, [feed, dayOrder, fold])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}
