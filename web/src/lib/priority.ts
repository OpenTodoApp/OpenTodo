// The names of the four priority levels (OpenSpec change priority-names, design
// D2, D3): `user_prefs.priority_name_1` … `_4`, each the person's own word for
// the level or "" for the default ("Priority 1" in the interface language; level 4,
// the default of every task, reads as no priority: "No priority", "None" in a
// picker, priority-none D1). The stored priority of a task stays the number; only
// the label changes. Like the
// date format, DateTimePrefsProvider publishes the names as a module snapshot
// during render (setPriorityNames) and bumps the resolved date-time version, so
// every list, row and menu that follows the date format follows the names too.
// Every place that shows a level to a person reads it here (ui-lint keeps the raw
// "Priority {n}" message in this file). A workspace may rename levels for the
// person (OpenSpec change priority-names-per-workspace): the snapshot then holds
// the current workspace's names, resolved by resolvePriorityNames.
import { t } from './i18n'
import { resettable } from './moduleState'
import type { UserPrefs } from './types'

/**
 * The priority ring of an open task: coloured for P1 to P3, neutral for P4.
 * In Filled mode P1 and P2 also fill the circle, P1 more than P2 (OpenSpec change priority-ring-fill), so the
 * levels differ in lightness and not by hue alone: red and orange look alike to many people.
 */
export const PRIORITY_RING: Record<number, string> = {
  1: 'border-p1 filled-priority:bg-p1/55',
  2: 'border-p2 filled-priority:bg-p2/25',
  3: 'border-p3',
  4: 'border-input',
}

/** The longest name, in characters: it has to fit a chip and a menu row at 360 px. */
export const PRIORITY_NAME_MAX = 24

type Names = readonly [string, string, string, string]
const NONE: Names = ['', '', '', '']
let names: Names = NONE
resettable('priorityNames', () => { names = NONE })

type Row = Partial<UserPrefs> & { _e2ee?: { raw?: Record<string, unknown> } }

/**
 * The four names as shown: one line, trimmed, a longer stored value cut to 24
 * characters with an ellipsis (the row keeps it). A value this device cannot
 * decrypt, or any value while `locked`, reads as the default.
 */
export function readPriorityNames(row: Row | null | undefined, locked = false): Names {
  const one = (n: 1 | 2 | 3 | 4): string => {
    const f = `priority_name_${n}` as const
    const v = row?.[f]
    if (locked || row?._e2ee?.raw?.[f]) return ''
    return shown(v)
  }
  return [one(1), one(2), one(3), one(4)]
}

/** One stored name as shown: one line, trimmed, cut to 24 characters with an ellipsis. */
function shown(v: unknown): string {
  if (typeof v !== 'string') return ''
  const chars = [...v.replace(/\s+/g, ' ').trim()]
  return chars.length > PRIORITY_NAME_MAX ? `${chars.slice(0, PRIORITY_NAME_MAX).join('')}…` : chars.join('')
}

/** The names a workspace gives the levels, by workspace id; '' in a slot inherits the general name. */
export type WorkspacePriorityNames = Readonly<Record<string, readonly string[]>>

/**
 * The stored names per workspace (priority-names-per-workspace D1), as stored (not
 * trimmed): anything but an object of lists reads as none, a slot that is not a
 * string as empty. A value this device cannot decrypt, or any value while
 * `locked`, reads as none.
 */
export function readWorkspacePriorityNames(row: Row | null | undefined, locked = false): WorkspacePriorityNames {
  const v = row?.workspace_priority_names
  if (locked || typeof v !== 'string' || !v || row?._e2ee?.raw?.workspace_priority_names) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(v)
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  // No prototype: a stored "__proto__" or "constructor" key stays a plain entry.
  const out: Record<string, string[]> = Object.create(null) as Record<string, string[]>
  for (const [ws, list] of Object.entries(parsed)) {
    if (Array.isArray(list)) out[ws] = [0, 1, 2, 3].map((i) => (typeof list[i] === 'string' ? list[i] as string : ''))
  }
  return out
}

/** A workspace's own names, or undefined; only its own key counts. */
export function workspaceNamesOf(all: WorkspacePriorityNames, workspace: string): readonly string[] | undefined {
  return Object.hasOwn(all, workspace) ? all[workspace] : undefined
}

/**
 * Whether the stored names per workspace are hidden from this device: locked, or a
 * value it cannot decrypt. Then nothing may be written, or the names of every other
 * workspace would be replaced by this device's guess.
 */
export function workspaceNamesHidden(row: Row | null | undefined, locked: boolean): boolean {
  return locked || !!row?._e2ee?.raw?.workspace_priority_names
}

/**
 * The four names that apply in `workspace` (D2): for each level the workspace's
 * own name, else the general one, else '' (the default). `null` (All workspaces,
 * or a workspace not known yet) applies the general names.
 */
export function resolvePriorityNames(row: Row | null | undefined, workspace: string | null, locked = false): Names {
  const general = readPriorityNames(row, locked)
  const own = workspace ? workspaceNamesOf(readWorkspacePriorityNames(row, locked), workspace) : undefined
  if (!own) return general
  const one = (i: number): string => shown(own[i]) || general[i]
  return [one(0), one(1), one(2), one(3)]
}

/** Replaces the snapshot (DateTimePrefsProvider; tests). */
export function setPriorityNames(next: Names): void {
  names = next
}

/** The person's own name for a level, or '' when it has none. */
export function customPriorityName(n: number): string {
  return names[n - 1] ?? ''
}

/** A level's default name, "Priority 1" in the interface language; level 4 is "No priority" (priority-none). */
export function defaultPriorityName(n: number): string {
  return n === 4 ? t('No priority') : t('Priority {n}', { n })
}

/** Whether a level reads as no priority: level 4 while the person has not named it (priority-none). */
export function isNoPriority(n: number): boolean {
  return n === 4 && !customPriorityName(4)
}

/** A level as a word: the person's name, else "Priority 1" (level 4: "No priority"). */
export function priorityName(n: number): string {
  return customPriorityName(n) || defaultPriorityName(n)
}

/** A level where today's text is the short "P1" (row facts, chips, menus): the person's name, else "P1" (level 4: "None"). */
export function priorityShort(n: number): string {
  return customPriorityName(n) || (n === 4 ? t('None', { context: 'priority' }) : `P${n}`)
}

/**
 * What the shortcut sheet adds after the description of the shortcut `id`: for the
 * keys that set a priority (list.priority, panel.priority, vim.priority) once any
 * level has a name, " — 1 Must, 2 Should, 3 Priority 3, 4 Priority 4"; else ''.
 */
export function priorityKeysText(id: string): string {
  return id.endsWith('.priority') && names.some(Boolean) ? ` — ${[1, 2, 3, 4].map((n) => `${n} ${priorityName(n)}`).join(', ')}` : ''
}

/** What a screen reader hears: "Must, priority 1" for a named level, so the number is never lost; else "Priority 1" or "No priority". */
export function priorityAccessibleName(n: number): string {
  const name = customPriorityName(n)
  return name ? t('{name}, priority {n}', { name, n }) : defaultPriorityName(n)
}
