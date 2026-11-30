import { useState } from 'react'
import { readString, writeString } from '../lib/deviceStorage'

/**
 * Whether a group is open on this device (app-shell "Sidebar structure"): More is closed
 * by default, Projects open, Labels and Filters closed until the device stores a state,
 * since their items can be pinned to Favourites (sidebar-favourites D5). Favourites
 * itself has no chevron and is always open.
 */
const MORE_KEY = 'ot.sidebar.more'
export type GroupId = 'filters' | 'projects' | 'labels'
const groupKey = (id: GroupId) => `ot.sidebar.group.${id}`
function readOpen(key: string, fallback: boolean): boolean {
  const v = readString(key)
  return v === null ? fallback : v === '1'
}
function writeOpen(key: string, open: boolean): void {
  writeString(key, open ? '1' : '0') // device state only
}

/** The More group's and the Filters, Projects and Labels groups' fold state, kept per device. */
export function useSidebarGroups() {
  const [moreOpen, setMoreOpenState] = useState(() => readOpen(MORE_KEY, false))
  const setMoreOpen = (open: boolean) => { setMoreOpenState(open); writeOpen(MORE_KEY, open) }
  // Every group folds and remembers it per device (sidebar-groups 1.2).
  const [groupOpen, setGroupOpenState] = useState<Record<GroupId, boolean>>(() => ({
    filters: readOpen(groupKey('filters'), false), projects: readOpen(groupKey('projects'), true), labels: readOpen(groupKey('labels'), false),
  }))
  const setGroupOpen = (id: GroupId, open: boolean) => { setGroupOpenState((s) => ({ ...s, [id]: open })); writeOpen(groupKey(id), open) }
  const toggleGroup = (id: GroupId) => setGroupOpen(id, !groupOpen[id])
  return { moreOpen, setMoreOpen, groupOpen, setGroupOpen, toggleGroup }
}
