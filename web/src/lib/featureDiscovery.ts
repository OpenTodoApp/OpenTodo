// What the sidebar's "n more features" button counts (OpenSpec changes start-guide-discovery
// D6, new-features-come-back): the workspace's switches for its owner and admins, and the
// person's own switches that start off, so a feature that is only the person's (People,
// Goals) is not missed. A feature a release adds goes into NEW_FEATURES: it is offered
// once to everyone, before the others, even to someone who hid the button.
import { FEATURE_DISCOVERY_ORDER, FEATURES, featureOn, type FeatureId } from './features'
import type { UserPrefs, Workspace } from './types'

/** The person's own switches that start off, in the order the sheet shows them. */
export const PERSONAL_FEATURES = ['people', 'goals', 'objectives', 'sectors', 'energy', 'billing'] as const
export type PersonalFeature = (typeof PERSONAL_FEATURES)[number]
export type AnyFeature = FeatureId | PersonalFeature

/**
 * Features added after the button existed, newest first. Add a new optional feature here
 * in the change that ships it: someone who hid the button sees it again, once, for it.
 */
export const NEW_FEATURES: readonly AnyFeature[] = ['people']

type Prefs = Partial<Pick<UserPrefs, 'people' | 'goals' | 'objectives' | 'time_sectors' | 'energy' | 'billing' | 'tips'>> | null | undefined

/** Whether one of the person's own switches is on: only "on" is on, as each switch reads it. */
export function personalOn(prefs: Prefs, id: PersonalFeature): boolean {
  const field = id === 'sectors' ? 'time_sectors' : id
  return prefs?.[field] === 'on'
}

/** The tip id that records a new feature as offered to the account (kept in user_prefs.tips). */
export const seenTip = (id: AnyFeature): `seen:${AnyFeature}` => `seen:${id}`

export interface MoreFeatures {
  /** The workspace's features that are off, when this person can switch them; discovery order is the sheet's. */
  workspace: FeatureId[]
  /** The person's own switches that are off (Objectives only where the workspace allows Reviews). */
  personal: PersonalFeature[]
  /** Of those, the ones a release added that the account has not been offered yet, newest first. */
  fresh: AnyFeature[]
}

/**
 * The features the button offers. `manager`: the person may switch the workspace's
 * features (owner or admin of one workspace, never All workspaces).
 */
export function moreFeatures(ws: Pick<Workspace, 'features'> | null | undefined, manager: boolean, prefs: Prefs, tips: readonly string[]): MoreFeatures {
  const workspace = manager ? FEATURES.filter((id) => FEATURE_DISCOVERY_ORDER.includes(id) && !featureOn(ws, id)) : []
  const personal = PERSONAL_FEATURES.filter((id) => !personalOn(prefs, id) && (id !== 'objectives' || featureOn(ws, 'reviews')))
  const off = new Set<AnyFeature>([...workspace, ...personal])
  const fresh = NEW_FEATURES.filter((id) => off.has(id) && !tips.includes(seenTip(id)))
  return { workspace, personal, fresh }
}

/**
 * The number on the button: every feature off; after "Hide this button", only the new
 * ones not offered yet, so hiding it never brings back the features it already showed.
 */
export function moreFeaturesCount(m: MoreFeatures, hidden: boolean): number {
  return hidden ? m.fresh.length : m.workspace.length + m.personal.length
}
