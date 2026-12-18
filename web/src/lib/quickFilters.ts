// The quick filters of a list's Filter menu (OpenSpec change quick-filters, design D5):
// which ones show and in what order, one synced `user_prefs` string. The ids in order,
// comma-separated, a hidden one prefixed with "-". Empty reads as every quick filter in
// the default order; one missing from it follows in that order, shown; an unknown id
// (a newer client's) is ignored and kept on write.
import { mutate } from './ops'
import { USER_PREFS_ID } from './userPrefs'
import { DURATION_FILTERS, isDurationFilter, type DurationFilter } from './filters'
import type { UserPrefs } from './types'

export interface QuickFilterEntry { kind: DurationFilter; shown: boolean }

const tokens = (raw: string | null | undefined): string[] => (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const idOf = (token: string): string => (token.startsWith('-') ? token.slice(1) : token)

/** Every quick filter in the person's order, each shown or hidden. */
export function quickFilterLayout(raw: string | null | undefined): QuickFilterEntry[] {
  const out: QuickFilterEntry[] = []
  const seen = new Set<string>()
  for (const token of tokens(raw)) {
    const id = idOf(token)
    if (!isDurationFilter(id) || seen.has(id)) continue
    seen.add(id)
    out.push({ kind: id, shown: !token.startsWith('-') })
  }
  for (const f of DURATION_FILTERS) if (!seen.has(f.kind)) out.push({ kind: f.kind, shown: true })
  return out
}

/** The stored value for `entries`; the unknown ids of `raw` are kept, after them. */
export function writeQuickFilters(entries: readonly QuickFilterEntry[], raw: string | null | undefined): string {
  const unknown = tokens(raw).filter((token) => !isDurationFilter(idOf(token)))
  return [...entries.map((e) => (e.shown ? e.kind : `-${e.kind}`)), ...unknown].join(',')
}

/** Saves the quick filters through the op log: synced to the person's devices, offline included. */
export function saveQuickFilters(row: Pick<UserPrefs, 'quick_filters'> | null | undefined, entries: readonly QuickFilterEntry[]): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { quick_filters: writeQuickFilters(entries, row?.quick_filters) })
}

/** `entries` with the one at `index` moved by `delta`; unchanged at an end. */
export function moveQuickFilter(entries: readonly QuickFilterEntry[], index: number, delta: -1 | 1): QuickFilterEntry[] {
  const to = index + delta
  if (to < 0 || to >= entries.length) return [...entries]
  const next = [...entries]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

/**
 * A named query of the Filter menu (OpenSpec change quick-filter-queries): a name and
 * a query in the filter language, shown after the quick filters. Stored as one synced,
 * encrypted `user_prefs` string, a JSON array in the person's order; keys a newer
 * client adds to an entry are kept.
 */
export interface QuickQuery { name: string; query: string; [key: string]: unknown }

/** The named queries of `raw`; a malformed value reads as none, an entry without a name or a query is left out. */
export function quickQueries(raw: string | null | undefined): QuickQuery[] {
  if (!raw) return []
  let parsed: unknown
  try { parsed = JSON.parse(raw) } catch { return [] }
  if (!Array.isArray(parsed)) return []
  return parsed.filter((e): e is QuickQuery => !!e && typeof e === 'object' && typeof e.name === 'string' && typeof e.query === 'string' && !!e.name.trim() && !!e.query.trim())
}

/** Saves the named queries through the op log: synced to the person's devices, offline included. */
export function saveQuickQueries(list: readonly QuickQuery[]): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { quick_queries: list.length ? JSON.stringify(list) : '' })
}
