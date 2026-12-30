// The `list` view's provider for one route (native-lists-android D1): mounted by the channel
// host while a surface subscribes to the route, it works out the view from the live list
// model and hands every new one to the subscribers. Its own chunk, as TodayViewHost.
import { useEffect } from 'react'
import type { ShellListView } from '../../generated/bridge'
import { useListView, type LiveList } from './useListView'

export interface ListFeed {
  emits: Set<(view: ShellListView) => void>
  /** The last view sent, for a new subscriber. */
  last: ShellListView | null
  /** The list's fold, for the `fold` intent (design D3); false while the list is not mounted. */
  fold: (section: string, open: boolean) => boolean
  /** A drag's drop in the list (native-list-reorder); null while the list is not mounted. */
  reorder: LiveList['reorder']
  /** A row's Move up or Move down (native-row-menu). */
  step: LiveList['step']
  /** Ticked rows dragged together (native-list-select). */
  gather: LiveList['gather']
}

export default function ListViewHost({ route, feed }: { route: string; feed: ListFeed }): null {
  const { view, fold, reorder, step, gather } = useListView(route)
  useEffect(() => { feed.fold = fold; feed.reorder = reorder; feed.step = step; feed.gather = gather }, [feed, fold, reorder, step, gather])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}
