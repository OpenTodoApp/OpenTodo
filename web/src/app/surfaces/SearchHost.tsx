// The `search` view's provider (native-search D1): mounted by the channel host while the iPhone's
// native search is open, it answers each question again whenever the tasks, the projects, the
// labels or the day change. Its own chunk.
import { useEffect, useMemo } from 'react'
import type { ShellSearchResults } from '../../generated/bridge'
import { useEncryption } from '../../lib/e2ee'
import { useLiveTasks } from '../../lib/liveTasks'
import { useLabels, useProjects } from '../../lib/localData'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import { useToday, useViewerZone } from '../useViews'
import { searchView } from './searchView'

export interface SearchSub {
  text: string
  emit: (view: ShellSearchResults) => void
}

export interface SearchFeed {
  subs: Set<SearchSub>
  /** Tells the host a question came, so it answers at once. */
  added: () => void
}

const NO_PROGRESS = new Map()

export default function SearchHost({ feed }: { feed: SearchFeed }): null {
  const live = useLiveTasks()
  const projects = useProjects()
  const labels = useLabels()
  const { resolved } = useDateTimeFormat()
  const zone = useViewerZone()
  const today = useToday()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const labelMap = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels])
  useEffect(() => {
    const send = () => {
      // Still reading the tasks: the question waits for them.
      if (!live && !locked) return
      for (const sub of [...feed.subs]) {
        sub.emit(searchView(sub.text, live ?? [], projects, labels, { today, zone, dateTime: resolved, projectMap, labelMap, progress: NO_PROGRESS }, locked))
      }
    }
    feed.added = send
    send()
  }, [feed, live, projects, labels, projectMap, labelMap, resolved, zone, today, locked])
  return null
}
