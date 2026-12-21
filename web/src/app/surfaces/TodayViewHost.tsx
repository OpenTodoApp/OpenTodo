// The `today` view's provider (native-today-android D1): mounted by the channel host while a
// surface subscribes, it works out the view from the live list model and hands every new
// one to the subscribers; the channel coalesces them per frame. Its own chunk.
import { useEffect, useState } from 'react'
import type { ShellListView } from '../../generated/bridge'
import type { Task } from '../../lib/types'
import type { UndoableResult } from '../../lib/undoActions'
import { useTodayView, type LiveToday } from './useTodayView'

export interface TodayFeed {
  emits: Set<(view: ShellListView) => void>
  /** The last view sent, for a new subscriber. */
  last: ShellListView | null
  /** The day order's tasks, for a reorder intent. */
  dayOrder: readonly Task[]
  /** Today's fold, for the `fold` intent (native-lists-android D3). */
  fold: (section: string, open: boolean) => boolean
  /** A drag's drop in another group of Today (native-list-move); undefined when it stayed in its own group. */
  move: LiveToday['move']
  /** A row's Move up or Move down (native-row-menu). */
  step: (id: string, step: -1 | 1) => Promise<UndoableResult | null>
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
  const { view, dayOrder, fold, step, move } = useTodayView(useMinute())
  useEffect(() => { feed.dayOrder = dayOrder; feed.fold = fold; feed.step = step; feed.move = move }, [feed, dayOrder, fold, step, move])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}
