// Feature switches per workspace (OpenSpec change workspace-feature-switches,
// design D1, D3). A workspace's `features` map holds `false` for what its owner and
// admins switched off; a missing key, and a workspace without a map, read as on.
// The workspace gates and the person's own switch (Habits, Objectives, maps)
// refines: a feature shows only when both say on. Off only hides; nothing here
// writes or filters data. internal/sync/workspace_features.go lists the same ids.
import { createContext, useContext, useMemo } from 'react'
import { msg, t } from './i18n'
import { useWorkspaceState } from './localData'
import type { Workspace } from './types'
import { ALL_WORKSPACES, type WorkspaceState } from './workspaces'

/** The switchable features, in Settings order. */
export const FEATURES = ['notes', 'calendar', 'habits', 'time-tracking', 'focus', 'routines', 'reviews', 'locations', 'sharing'] as const
export type FeatureId = (typeof FEATURES)[number]

const NAMES: Record<FeatureId, string> = {
  notes: msg('Notes'), calendar: msg('Calendar'), habits: msg('Habits'), 'time-tracking': msg('Time tracking'),
  focus: msg('Focus'), routines: msg('Routines'), reviews: msg('Reviews'), locations: msg('Locations'), sharing: msg('Sharing'),
}

/** A feature's name in the interface language. */
export const featureName = (id: FeatureId): string => t(NAMES[id])

/**
 * The order the setup and the footer sheet show the tiles in when each
 * carries its line (start-guide-discovery D1): the features people most often did
 * not know about first (#2750), then the rest. Sharing is not among them: it is on
 * from the start, so it is nothing to discover, only to switch off (sharing-switch D2).
 */
export const FEATURE_DISCOVERY_ORDER: readonly FeatureId[] = ['notes', 'habits', 'routines', 'calendar', 'focus', 'reviews', 'time-tracking', 'locations']

// Everyday words only: no method vocabulary (first-run "Plain words in the setup").
const LINES: Partial<Record<FeatureId, string>> = {
  notes: msg('Ideas, lists and daily notes'),
  habits: msg('Keep a streak, like reading daily'),
  routines: msg('Rules that run steps for you'),
  calendar: msg('Your day by the hour'),
  focus: msg('One task, one timer'),
  reviews: msg('Close the day, review the week'),
  'time-tracking': msg('See where your time goes'),
  locations: msg('Tasks for a place, on a map'),
}

/** What a feature is for, in one line in the interface language (start-guide-discovery D1). */
export const featureLine = (id: FeatureId): string => { const line = LINES[id]; return line ? t(line) : '' }

/** Whether the workspace allows the feature: anything but an explicit `false` is on. */
export function featureOn(ws: Pick<Workspace, 'features'> | null | undefined, id: FeatureId): boolean {
  return ws?.features?.[id] !== false
}

/**
 * All workspaces as one row (all-workspaces D5): a feature is on when at least one
 * counted workspace allows it. No role, so nothing offers to turn a feature on.
 */
export function combinedRow(state: Pick<WorkspaceState, 'list' | 'shown'>): Workspace {
  const shown = state.list.filter((w) => state.shown?.includes(w.id))
  const features: Record<string, boolean> = {}
  for (const id of FEATURES) if (!shown.some((w) => featureOn(w, id))) features[id] = false
  return { id: ALL_WORKSPACES, name: t('All workspaces'), icon: '', color: '', default: false, role: 'member', ownerId: '', features }
}

/**
 * The workspace whose switches apply below it: a task's own, around its panel in All
 * workspaces (all-workspaces D5); null follows the current workspace.
 */
const FeatureScope = createContext<string | null>(null)
export const FeatureScopeProvider = FeatureScope.Provider

/** The device's current workspace, live; undefined before the first sync with a server that knows workspaces. */
export function useCurrentWorkspaceRow(): Workspace | undefined {
  const s = useWorkspaceState()
  const scope = useContext(FeatureScope)
  return useMemo(() => {
    const own = scope ? s.list.find((w) => w.id === scope) : undefined
    if (own) return own
    return s.all ? combinedRow(s) : s.list.find((w) => w.id === s.current)
  }, [s, scope])
}

/** Whether the current workspace allows the feature, live and offline (from the cached directory). */
export function useFeature(id: FeatureId): boolean {
  return featureOn(useCurrentWorkspaceRow(), id)
}

/**
 * The current workspace's answer for every feature, as one function (lists that
 * check several); the same function until a switch changes, so memoised readers stay put.
 */
export function useFeatures(): (id: FeatureId | null | undefined) => boolean {
  const ws = useCurrentWorkspaceRow()
  const off = FEATURES.filter((id) => !featureOn(ws, id)).join(',')
  return useMemo(() => {
    const set = new Set(off.split(','))
    return (id: FeatureId | null | undefined) => !id || !set.has(id)
  }, [off])
}
