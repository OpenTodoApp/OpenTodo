// The `sidebar` view's provider (native-tablet-android D2): mounted by the channel host while a
// native sidebar subscribes, it hands every new view to the subscribers. Its own chunk.
import { useEffect } from 'react'
import type { ShellSidebarView } from '../../generated/bridge'
import { toggleCollapsedProject } from '../../lib/projects'
import type { GroupId } from '../useSidebarGroups'
import { useSidebarView } from './useSidebarView'

export interface SidebarFeed {
  emits: Set<(view: ShellSidebarView) => void>
  /** The last view sent, for a new subscriber. */
  last: ShellSidebarView | null
  /** A group's or a parent project's fold, for the `fold` intent with route `sidebar`. */
  fold: (section: string, open: boolean) => boolean
}

const GROUPS = new Set<string>(['projects', 'labels', 'filters'])

export default function SidebarViewHost({ feed }: { feed: SidebarFeed }): null {
  const { view, setGroupOpen, setMoreOpen } = useSidebarView()
  useEffect(() => {
    feed.fold = (section, open) => {
      if (section === 'more') { setMoreOpen(open); return true }
      if (GROUPS.has(section)) { setGroupOpen(section as GroupId, open); return true }
      // A parent project folds where the web sidebar keeps it: this device's collapsed set.
      if (section.startsWith('project:')) { void toggleCollapsedProject(section.slice(8), !open); return true }
      return false
    }
  }, [feed, setGroupOpen, setMoreOpen])
  useEffect(() => {
    if (!view) return
    feed.last = view
    for (const emit of feed.emits) emit(view)
  }, [feed, view])
  return null
}
