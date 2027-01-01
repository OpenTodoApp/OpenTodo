// The starts of the first-run setup (OpenSpec change full-page-setup, design D3): what
// the account is for, each turning on a few of the workspace's switchable features.
// A start only preselects the switches of the next step; nothing is written until the
// person moves on from it. Calendar is in every start, as in a new account (simple-core).
import type { IconName } from '../ui'
import { msg, t } from './i18n'
import { FEATURE_DISCOVERY_ORDER, FEATURES, featureOn, type FeatureId } from './features'
import type { Workspace } from './types'

export type SetupPresetId = 'personal' | 'work' | 'study' | 'home'

export const SETUP_PRESETS: readonly { id: SetupPresetId; icon: IconName; label: string; line: string; features: readonly FeatureId[] }[] = [
  { id: 'personal', icon: 'heart', label: msg('Personal life'), line: msg('Errands, ideas, a habit or two'), features: ['calendar', 'notes', 'habits'] },
  { id: 'work', icon: 'briefcase', label: msg('Work'), line: msg('Projects, deep work, where the hours go'), features: ['calendar', 'notes', 'focus', 'time-tracking', 'reviews'] },
  { id: 'study', icon: 'graduation-cap', label: msg('Studying'), line: msg('Courses, deadlines, steady practice'), features: ['calendar', 'notes', 'focus', 'habits'] },
  { id: 'home', icon: 'house', label: msg('Home and family'), line: msg('Chores, shopping, places to go'), features: ['calendar', 'routines', 'locations', 'habits'] },
]

/** "Start with just the basics": the core of a new account. */
export const BASICS: readonly FeatureId[] = ['calendar']

export const presetLabel = (id: SetupPresetId): string => t(SETUP_PRESETS.find((p) => p.id === id)!.label)

/** The features a start turns on; `null` is the basics. */
export function presetFeatures(id: SetupPresetId | null): FeatureId[] {
  return [...(id ? SETUP_PRESETS.find((p) => p.id === id)!.features : BASICS)]
}

/** The features the workspace has on now, in Settings order. */
export function featuresOn(ws: Pick<Workspace, 'features'> | null | undefined): FeatureId[] {
  return FEATURES.filter((id) => featureOn(ws, id))
}

/**
 * The switches that differ between the workspace and the chosen set: one PATCH body, or
 * null when nothing changes. Only what the setup shows: Sharing stays as it is (sharing-switch D2).
 */
export function featureChanges(ws: Pick<Workspace, 'features'>, chosen: readonly FeatureId[]): Record<string, boolean> | null {
  const out: Record<string, boolean> = {}
  for (const id of FEATURE_DISCOVERY_ORDER) {
    const want = chosen.includes(id)
    if (want !== featureOn(ws, id)) out[id] = want
  }
  return Object.keys(out).length ? out : null
}
