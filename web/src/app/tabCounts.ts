// The counts on the phone tab bar (OpenSpec change phone-delight, design D7): the Inbox's
// and Today's open tasks, the numbers the drawer shows, from the same function, counted
// from the same live tasks as the list. And the task a hold on Today opens: the
// first open task due today at a time still ahead.
import { useMemo } from 'react'
import { hhmmOf } from '../lib/dates'
import { NO_TASKS, useLiveTasks } from '../lib/liveTasks'
import { useArchivedIds, useWorkspaceState } from '../lib/localData'
import { useMe } from '../lib/sharing'
import { countLookups, inboxRow, sidebarCounts } from '../lib/sidebarCounts'
import type { Task } from '../lib/types'
import type { ShellCounts } from '../generated/bridge'
import { assignedToSomeoneElse, listed } from '../lib/dayLists'
import { inToday } from '../lib/views'
import { useToday } from './useViews'

type Selection = { archived: ReadonlySet<string>; me: string | null }

export function useTabCounts() {
  const live = useLiveTasks() ?? NO_TASKS
  const today = useToday()
  const me = useMe()
  // All workspaces has no Inbox tab.
  const all = !!useWorkspaceState().all
  const archived = useArchivedIds()
  return useMemo(() => ({ ...tabCountsOf(live, today, me, all, archived), selection: { archived, me } }), [live, today, me, all, archived])
}

/** The tab bar's two numbers for `live`, worked out as `useTabCounts` does. */
export function tabCountsOf(live: readonly Task[], today: string, me: string | null, all: boolean, archived: ReadonlySet<string> = new Set()): { inbox: number; today: number } {
  if (!me) return { inbox: 0, today: 0 }
  const c = sidebarCounts(live, today, me, countLookups(live, archived))
  return { inbox: all ? 0 : c.inbox.size, today: c.today }
}

/**
 * The `counts` view of the version 2 channel (bridge-contract D8): the tab bar's numbers `tab` and
 * the next timed task of today among `live`. Nothing while `locked`; the title only when `titles`
 * allows it (the include-titles rule, never on an encrypted account).
 */
export function shellCounts(tab: { inbox: number; today: number; selection?: Selection }, live: readonly Task[], today: string, now: Date, o: { locked: boolean; titles: boolean; tabs?: ShellCounts['tabs']; encrypted?: boolean }): ShellCounts {
  // The tab bar's order is no task data: it is sent while locked too (native-chrome-android D4).
  const tabs = { ...(o.tabs ? { tabs: o.tabs } : {}), ...(o.encrypted ? { encrypted: true } : {}) }
  if (o.locked) return { inbox: 0, today: 0, locked: true, ...tabs }
  const next = nextTimedToday(live, today, now, tab.selection)
  return {
    inbox: tab.inbox,
    today: tab.today,
    ...(next ? { nextTimedToday: { id: next.id, time: next.due!.time!, ...(o.titles && next.title ? { title: next.title } : {}) } } : {}),
    locked: false,
    ...tabs,
  }
}

/**
 * The Inbox's one number (state-fixes): its top-level open Inbox tasks, a task with its subtasks
 * counted once (count-top-level-tasks), as the sidebar and the tab bar count them (`sidebarCounts`),
 * for the Inbox's header and the daily check. Live, not settled: the header shows it with the
 * list. Not counted while `on` is false.
 */
export function useInboxCount(on = true): number {
  const live = useLiveTasks()
  const archived = useArchivedIds()
  return useMemo(() => {
    if (!on || !live) return 0
    const look = countLookups(live, archived)
    let n = 0
    for (const task of live) if (inboxRow(task, look)) n++
    return n
  }, [on, live, archived])
}

/** The first open task due today at a time still ahead, or null. */
export function nextTimedToday(open: readonly Task[], today: string, now: Date, selection?: Selection): Task | null {
  const at = hhmmOf(now)
  let best: Task | null = null
  for (const x of open) {
    const time = x.due?.date === today && !x.completed_at && !x.deleted_at ? x.due.time : undefined
    if (!time || time < at || (best && time >= best.due!.time!)) continue
    if (selection && (!listed(x, selection.archived) || !inToday(x, today) || assignedToSomeoneElse(x, selection.me))) continue
    best = x
  }
  return best
}
