// Adding themes that came in a link or a paste (OpenSpec change theme-library,
// design D4, D5; theme-links "Add theme sheet"). A theme the user already keeps,
// colour for colour (D5), is reused rather than copied; a new one gets a new id
// and a free name and is kept without `$schema`, as an imported file is. Add and
// Add and use are one undoable batch of the ops Settings writes anyway (a custom
// theme's creation, a side's choice), so they work offline and converge as those do.
import { db } from '../db'
import { t } from '../i18n'
import { getDeviceId } from '../ops'
import type { UserPrefs } from '../types'
import { applyBatch } from '../undo'
import { USER_PREFS_ID } from '../userPrefs'
import type { AssistantUndo } from '../db'
import type { ProposedChange } from '../assistantTypes'
import { getDeviceColours, keepOnDevice, type DeviceColours } from '../deviceColours'
import { choiceField, customChoice, type Side } from './choice'
import { liveThemes, MAX_CUSTOM_THEMES, newThemeId, saveError, uniqueName, type LiveTheme } from './custom'
import { withoutFileKeys } from './files'
import type { ThemeDocument } from './format'

/** One theme of the sheet: what it is, and the custom theme it already is, if any. */
export interface AddItem {
  doc: ThemeDocument
  /** The id of the user's theme with the same colours and type (D5): nothing is added for it. */
  existing?: string
}

export interface AddPlan {
  items: AddItem[]
  /** How many new custom themes adding makes. */
  added: number
  /** Whether they fit under the limit of 20. */
  fits: boolean
}

function sortedValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortedValue)
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortedValue((v as Record<string, unknown>)[k])]))
  return v
}

/** A document as it looks, for "is this the same theme" (D5): everything but its id, name and `$schema`, keys sorted. */
export function canonicalTheme(doc: ThemeDocument): string {
  const { id: _i, name: _n, ...rest } = withoutFileKeys(doc)
  void _i
  void _n
  return JSON.stringify(sortedValue(rest))
}

/** What adding these documents means for a user who keeps `live`. */
export function planAdd(docs: readonly ThemeDocument[], live: readonly LiveTheme[]): AddPlan {
  const kept = new Map(live.map((x) => [canonicalTheme(x.doc), x.id]))
  const items = docs.map((doc): AddItem => {
    const existing = kept.get(canonicalTheme(doc))
    return existing ? { doc, existing } : { doc }
  })
  const added = items.filter((i) => !i.existing).length
  return { items, added, fits: live.length + added <= MAX_CUSTOM_THEMES }
}

/**
 * Adds the plan's themes (and with `use`, sets each theme's side to it) as one
 * undoable batch. Returns the undo entry and the toast's text. Throws when the
 * themes do not fit or one cannot be saved.
 */
export async function addThemes(docs: readonly ThemeDocument[], opts: { use: boolean; prefs: Partial<UserPrefs> | null | undefined }, now = Date.now()): Promise<{ entry: AssistantUndo | null; label: string; ids: string[] }> {
  const live = liveThemes(await db.themes.toArray())
  const plan = planAdd(docs, live)
  if (!plan.fits) throw new Error(t('You have {n} themes; delete one to add another.', { n: MAX_CUSTOM_THEMES }))
  await getDeviceId()
  const taken = live.map((x) => x.doc.name)
  let position = Math.max(0, ...live.map((r) => r.position))
  const changes: ProposedChange[] = []
  const ids: string[] = []
  const chosen: Partial<DeviceColours> = {}
  for (const item of plan.items) {
    let id = item.existing
    if (!id) {
      id = newThemeId()
      const name = uniqueName(item.doc.name, taken)
      taken.push(name)
      const doc: ThemeDocument = { ...withoutFileKeys(item.doc), id, name }
      const error = saveError(doc)
      if (error) throw new Error(error)
      position += 1024
      changes.push({ entity: 'theme', entityId: id, create: true, patch: { doc, position, created_at: now, deleted_at: null } })
    }
    ids.push(id)
    if (opts.use) {
      const field = choiceField(item.doc.kind as Side)
      const value = customChoice(id)
      chosen[field] = value
      if (!getDeviceColours() && opts.prefs?.[field] !== value) changes.push({ entity: 'user_prefs', entityId: USER_PREFS_ID, patch: { [field]: value }, base: { [field]: opts.prefs?.[field] ?? '' } })
    }
  }
  const label = opts.use ? t('Theme in use') : plan.added === 0 ? t('You already have this theme') : t('Theme added')
  const entry = await applyBatch(changes, { source: 'action', label })
  // A device with its own colours keeps the choice, once the themes are saved (own-colours-per-device D4).
  keepOnDevice(chosen)
  return { entry, label, ids }
}
