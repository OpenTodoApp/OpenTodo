// Reusable lists (OpenSpec reusable-lists, design D2 and D4): the title
// normalization, the match quick add looks for before creating an item, and the
// duplicates a device collapses. Pure functions with no data access. The Go port
// is internal/reuse (used by POST /api/v1/tasks with reuse and the agent tools);
// both are pinned by reusable.vectors.json.
//
// Known difference: the server decomposes the blocks internal/notesearch's fold
// table covers (Latin, Greek, Cyrillic, punctuation, ligatures, fullwidth
// forms); this side uses full NFKD.

import type { Project, Task } from './types'

const MARKS = /\p{M}/gu
// JavaScript's \s, plus U+0085 (NEL), which Go's unicode.IsSpace counts and \s does not.
const SPACES = /[\s\u0085]+/g
const ASCII = /^[\x00-\x7f]*$/

/**
 * A title for comparison: NFKD, combining marks dropped, lower-cased with the
 * root locale ("ς" written "σ"), trimmed, runs of white space collapsed to one
 * space, and one trailing full stop dropped. "" never matches anything.
 */
export function normalizeTitle(s: string): string {
  let t = ASCII.test(s) ? s.toLowerCase() : s.normalize('NFKD').replace(MARKS, '').toLowerCase().replace(/ς/g, 'σ')
  t = t.replace(SPACES, ' ').trim()
  if (t.endsWith('.')) t = t.slice(0, -1).trimEnd()
  return t
}

// An item's quantity (reusable-quantities D1): a number, alone or with a unit or a
// multiplier, at the end of the title ("Cream 6 dl", "Eggs 12", "Milk x2") or at its
// start ("2x Milk", "500 g flour"). Written with plain spaces and no \s or \d
// shorthands beyond ASCII digits, so Go's regexp (internal/reuse) reads it the same way.
const NUM = '(?:[1-9][0-9]*(?:[.,][0-9]+)?|0[.,][0-9]+|[½¼¾])'
const UNIT = '(?:kg|g|gr|mg|l|lt|dl|cl|ml|oz|lb|lbs|pc|pcs|pz|pkt|pack|packs|st|stk|stück|x|×)'
const QTY = `(?:[x×] ?${NUM}|${NUM} ?${UNIT}|${NUM})`
const TRAILING = new RegExp(`^(.*?[^ ]) +(${QTY})$`, 'iu')
const LEADING = new RegExp(`^(${QTY}) +(.*[^ ])$`, 'iu')
const LETTER = /\p{L}/u
const UNIT_ONLY = new RegExp(`^${UNIT}$`, 'iu')
/** A name left after the quantity: it has a letter and is not a unit alone ("6 dl" stays a name). */
const named = (s: string) => LETTER.test(s) && !UNIT_ONLY.test(s)

/** A list item's title read as its name and its quantity ("" without one); `lead` when the quantity comes first. */
export interface ItemParts { name: string; quantity: string; lead: boolean }

/**
 * Splits a title into the item's name and its quantity (reusable-quantities D1).
 * White space is collapsed first and one trailing full stop dropped; a quantity is
 * only split off when the name left has a letter and is not a unit alone, so "2024"
 * or "6 dl" stay names.
 */
export function splitQuantity(title: string): ItemParts {
  let s = title.replace(SPACES, ' ').trim()
  if (s.endsWith('.')) s = s.slice(0, -1).trimEnd()
  const end = TRAILING.exec(s)
  if (end && named(end[1])) return { name: end[1], quantity: end[2], lead: false }
  const start = LEADING.exec(s)
  if (start && named(start[2])) return { name: start[2], quantity: start[1], lead: true }
  return { name: s, quantity: '', lead: false }
}

/** The key items match on: the normalized name, without its quantity. */
export function itemKey(title: string): string {
  return normalizeTitle(splitQuantity(title).name)
}

const sameQuantity = (a: string, b: string) => normalizeTitle(a).replace(/ /g, '').replace(',', '.') === normalizeTitle(b).replace(/ /g, '').replace(',', '.')

/**
 * The title an item gets when an add of `typed` matches it (reusable-quantities D2),
 * or null to keep its own: the typed quantity replaces the item's, where the add
 * typed it; a reopened item added without one drops its old quantity; an open item
 * keeps its own unless the add brings a different one. The item's name is kept.
 */
export function retitle(current: string, typed: string, state: 'open' | 'completed'): string | null {
  const c = splitQuantity(current)
  const t = splitQuantity(typed)
  if (!t.quantity) return state === 'completed' && c.quantity ? c.name : null
  if (c.quantity && sameQuantity(c.quantity, t.quantity)) return null
  return withTypedQuantity(c.name, typed)
}

/** An item's name with the quantity `typed` carries, where it typed it ("Cream" and "cre 6 dl" give "Cream 6 dl"). */
export function withTypedQuantity(name: string, typed: string): string {
  const t = splitQuantity(typed)
  if (!t.quantity) return name
  return t.lead ? `${t.quantity} ${name}` : `${name} ${t.quantity}`
}

/** The fields the rules read; a full Task row fits. */
export type ReusableTask = Pick<Task, 'id' | 'title' | 'project_id' | 'parent_id' | 'completed_at' | 'deleted_at'> &
  Partial<Pick<Task, 'description' | 'recurrence' | 'series_id' | 'skipped'>>

export interface ReuseMatch<T extends ReusableTask = ReusableTask> {
  task: T
  /** "completed" is reopened, "open" is left alone. */
  state: 'open' | 'completed'
}

/** A project in the reusable-list mode. */
export function isReusable(p: Pick<Project, 'reusable'> | null | undefined): boolean {
  return p?.reusable === true
}

/** A reusable list that sorts new items into aisle sections (aisles reads false while reusable is off). */
export function sortsIntoAisles(p: Pick<Project, 'reusable' | 'aisles'> | null | undefined): boolean {
  return p?.reusable === true && p.aisles === true
}

/** A live top-level item of the project; occurrence records and skips are history, not items. */
function candidate(t: ReusableTask, projectId: string): boolean {
  return t.project_id === projectId && !t.deleted_at && !t.parent_id && !t.series_id && !t.skipped
}

const byId = (a: ReusableTask, b: ReusableTask) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * The item an add of `title` to the project matches: the open match with the
 * smallest id, else the most recently completed match (ties to the smaller id),
 * else null. Titles match on their name: "Cream 6 dl" matches "Cream 3 dl".
 */
export function findMatch<T extends ReusableTask>(projectId: string, title: string, tasks: readonly T[]): ReuseMatch<T> | null {
  const key = itemKey(title)
  if (!key) return null
  let open: T | null = null
  let done: T | null = null
  for (const t of tasks) {
    if (!candidate(t, projectId) || itemKey(t.title) !== key) continue
    if (t.completed_at == null) {
      if (!open || byId(t, open) < 0) open = t
    } else if (!done || t.completed_at > (done.completed_at ?? 0) || (t.completed_at === done.completed_at && byId(t, done) < 0)) {
      done = t
    }
  }
  if (open) return { task: open, state: 'open' }
  if (done) return { task: done, state: 'completed' }
  return null
}

/**
 * The items an add would reopen (reusable-suggest): for every name with no open
 * item, the completed item `findMatch` picks for it, most recently completed first
 * (ties to the smaller id). One item per name, so a suggestion reopens exactly itself.
 */
export function reopenableItems<T extends ReusableTask>(projectId: string, tasks: readonly T[]): T[] {
  const open = new Set<string>()
  const done = new Map<string, T>()
  for (const t of tasks) {
    if (!candidate(t, projectId)) continue
    const key = itemKey(t.title)
    if (!key) continue
    if (t.completed_at == null) { open.add(key); continue }
    const best = done.get(key)
    if (!best || t.completed_at > (best.completed_at ?? 0) || (t.completed_at === best.completed_at && byId(t, best) < 0)) done.set(key, t)
  }
  return [...done].filter(([key]) => !open.has(key)).map(([, t]) => t)
    .sort((a, b) => (b.completed_at ?? 0) - (a.completed_at ?? 0) || byId(a, b))
}

/**
 * The ids a device tombstones to collapse duplicates (D4): among the project's
 * live, open, top-level items, every group of two or more with the same
 * normalized title where none has notes, subtasks, a recurrence rule or
 * anything in `attached` (ids with comments, attachments, reminders or time
 * entries) loses every item but the one with the smallest id. Sorted by id.
 */
export function duplicateLosers(projectId: string, tasks: readonly ReusableTask[], attached: ReadonlySet<string> = new Set()): string[] {
  const parents = new Set<string>()
  for (const t of tasks) if (t.parent_id && !t.deleted_at) parents.add(t.parent_id)
  const groups = new Map<string, ReusableTask[]>()
  for (const t of tasks) {
    if (!candidate(t, projectId) || t.completed_at != null) continue
    const key = normalizeTitle(t.title)
    if (!key) continue
    const g = groups.get(key)
    if (g) g.push(t)
    else groups.set(key, [t])
  }
  const losers: string[] = []
  for (const g of groups.values()) {
    if (g.length < 2) continue
    const plain = g.every((t) => !(t.description ?? '').trim() && !t.recurrence && !parents.has(t.id) && !attached.has(t.id))
    if (!plain) continue
    g.sort(byId)
    for (const t of g.slice(1)) losers.push(t.id)
  }
  return losers.sort()
}

/**
 * The deleted items of a reusable list that read as a merged duplicate in its
 * activity (D4): a top-level item in the Trash while a live item with the same
 * normalized title and a smaller id is still in the list, the one a collapse
 * keeps.
 */
export function mergedDuplicates(projectId: string, tasks: readonly ReusableTask[]): Set<string> {
  const keep = new Map<string, string>()
  for (const t of tasks) {
    if (!candidate(t, projectId)) continue
    const key = normalizeTitle(t.title)
    const cur = keep.get(key)
    if (key && (!cur || t.id < cur)) keep.set(key, t.id)
  }
  const out = new Set<string>()
  for (const t of tasks) {
    if (t.project_id !== projectId || !t.deleted_at || t.parent_id) continue
    const survivor = keep.get(normalizeTitle(t.title))
    if (survivor && survivor < t.id) out.add(t.id)
  }
  return out
}
