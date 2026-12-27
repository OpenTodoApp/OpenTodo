// The fields of a task and how they show (OpenSpec change task-fields): the person's
// layout from Settings → Appearance → Layout → Task details → Fields, stored as one
// synced string of the preferences row (`task_fields`, design D1): field ids in order,
// each `+` (Always), `-` (Hidden) or bare (If set). Empty is the default (D3). Reading
// never writes: an unknown or repeated id is ignored and kept, a missing one follows
// the listed ones in the default order with its default mode.
import { useMemo } from 'react'
import { useUserPrefsRow } from './localData'
import { mutate } from './ops'
import type { UserPrefs } from './types'
import { USER_PREFS_ID } from './userPrefs'

/** The fields, in the default order (the desktop facts column's). */
export const TASK_FIELDS = [
  'do', 'sector', 'start', 'deadline', 'reminder', 'repeat',
  'priority', 'estimate', 'energy', 'assignee', 'blocked-by', 'location',
  'labels', 'project', 'section', 'parent',
] as const
export type TaskField = (typeof TASK_FIELDS)[number]
export type FieldMode = 'always' | 'set' | 'hidden'

export interface FieldLayout {
  /** Every field once, in the person's order. */
  order: TaskField[]
  mode: Record<TaskField, FieldMode>
  /** The person chose a layout (the stored value is not empty). */
  chosen: boolean
}

/** Always by default: today's phone page (D3). */
const DEFAULT_ALWAYS: ReadonlySet<TaskField> = new Set(['do', 'reminder', 'project'])

/** The id the task surfaces use for a field (the fact and facet part ids). */
const PART: Record<TaskField, string> = {
  do: 'due', sector: 'sector', start: 'when', deadline: 'deadline', reminder: 'reminders', repeat: 'repeat',
  priority: 'priority', estimate: 'estimate', energy: 'energy', assignee: 'assignee', 'blocked-by': 'blocked-by', location: 'location',
  labels: 'labels', project: 'project', section: 'section', parent: 'parent',
}
const FIELD_OF_PART = new Map(Object.entries(PART).map(([f, p]) => [p, f as TaskField]))

export const partOf = (f: TaskField): string => PART[f]
export const fieldOfPart = (part: string): TaskField | undefined => FIELD_OF_PART.get(part)

const isField = (s: string): s is TaskField => (TASK_FIELDS as readonly string[]).includes(s)

export function defaultLayout(): FieldLayout {
  const mode = {} as Record<TaskField, FieldMode>
  for (const f of TASK_FIELDS) mode[f] = DEFAULT_ALWAYS.has(f) ? 'always' : 'set'
  return { order: [...TASK_FIELDS], mode, chosen: false }
}

/** The layout from the stored value, with the fallbacks of D1. */
export function taskFieldsOf(row: Partial<UserPrefs> | null | undefined): FieldLayout {
  const layout = defaultLayout()
  const entries = (row?.task_fields ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (!entries.length) return layout
  const order: TaskField[] = []
  for (const e of entries) {
    const sign = e[0] === '+' || e[0] === '-' ? e[0] : ''
    const id = sign ? e.slice(1) : e
    if (!isField(id) || order.includes(id)) continue
    order.push(id)
    layout.mode[id] = sign === '+' ? 'always' : sign === '-' ? 'hidden' : 'set'
  }
  for (const f of TASK_FIELDS) if (!order.includes(f)) order.push(f)
  return { order, mode: layout.mode, chosen: true }
}

/** The stored form of a layout: empty when it is the default. */
export function serialize(layout: Pick<FieldLayout, 'order' | 'mode'>): string {
  const d = defaultLayout()
  const same = layout.order.every((f, i) => f === d.order[i]) && TASK_FIELDS.every((f) => layout.mode[f] === d.mode[f])
  if (same) return ''
  return layout.order.map((f) => (layout.mode[f] === 'always' ? '+' : layout.mode[f] === 'hidden' ? '-' : '') + f).join(',')
}

/** Stores a whole layout through the op log (offline-safe); the default stores empty. */
export function storeTaskFields(layout: Pick<FieldLayout, 'order' | 'mode'>): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { task_fields: serialize(layout) })
}

export function withMode(layout: FieldLayout, f: TaskField, m: FieldMode): FieldLayout {
  return { ...layout, mode: { ...layout.mode, [f]: m } }
}

/** Moves a field by `delta` places, or returns null past an end. */
export function movedField(layout: FieldLayout, f: TaskField, delta: number): FieldLayout | null {
  const i = layout.order.indexOf(f)
  const k = i + delta
  if (i < 0 || k < 0 || k >= layout.order.length || delta === 0) return null
  const order = [...layout.order]
  order.splice(i, 1)
  order.splice(k, 0, f)
  return { ...layout, order }
}

/** Clears the layout: every surface shows its default again. */
export function resetTaskFields(): Promise<void> {
  return mutate('user_prefs', USER_PREFS_ID, { task_fields: '' })
}

/** The part ids shown on every task the person may change (Always). */
export function alwaysParts(layout: FieldLayout): Set<string> {
  return new Set(layout.order.filter((f) => layout.mode[f] === 'always').map(partOf))
}

/** Whether Add may offer a part: a Hidden field is never offered (D4). */
export function offeredPart(layout: FieldLayout, part: string): boolean {
  const f = fieldOfPart(part)
  return !f || layout.mode[f] !== 'hidden'
}

/** A part's place in the person's order; parts that are not fields keep their place after the fields they follow. */
export function rankOfPart(layout: FieldLayout, part: string): number {
  const f = fieldOfPart(part)
  return f ? layout.order.indexOf(f) : -1
}

/** Sorts parts by the person's order, keeping a part that is not a field right after the one before it. */
export function sortParts<T>(layout: FieldLayout, items: readonly T[], idOf: (t: T) => string): T[] {
  let last = -1
  const keyed = items.map((item, i) => {
    const r = rankOfPart(layout, idOf(item))
    if (r >= 0) last = r
    return { item, key: r >= 0 ? r : last + 0.5, i }
  })
  return keyed.sort((a, b) => a.key - b.key || a.i - b.i).map((k) => k.item)
}

/** The person's layout from the local preferences row: right offline, follows other devices after sync. */
export function useTaskFields(): FieldLayout {
  const stored = useUserPrefsRow()?.task_fields ?? ''
  return useMemo(() => taskFieldsOf({ task_fields: stored }), [stored])
}
