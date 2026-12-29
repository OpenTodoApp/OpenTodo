// The quick-add palette's field rows (OpenSpec change palette-quick-add, design D2):
// a view of the parsed line, never a second model. When, Project, Label, Priority and
// Estimate are always listed; the other attributes only when the line sets them. A
// row edits through the line: its words are selected, or its token is started.
import type { Chip, ProjectRef } from '../../lib/nlp'
import type { Project } from '../../lib/types'
import type { IconName } from '../../ui'

/** The parser can take plain references, and the UI can draw any available appearance. */
export type QuickAddProject = ProjectRef & Partial<Pick<Project, 'color' | 'icon'>>

/** The field a row stands for. */
export type FieldKind = 'when' | 'project' | 'label' | 'priority' | 'estimate' | 'start' | 'deadline' | 'recurrence' | 'reminder' | 'spent' | 'energy' | 'link' | 'assignee'

export interface FieldRow {
  kind: FieldKind
  /** The chip that sets it; none for an unset row. */
  chip?: Chip
  /** That chip's index among the line's chips (the Backspace highlight uses it). */
  chipIndex?: number
}

/** The token that sets a field, typed at the end of the line; '' for words (dates). */
export const FIELD_TOKEN: Partial<Record<FieldKind, string>> = { project: '#', label: '@', priority: 'p', estimate: '+', energy: '~', assignee: '&' }

export const FIELD_ICON: Record<FieldKind, IconName> = {
  when: 'calendar-days', project: 'folder', label: 'tag', priority: 'flag', estimate: 'clock',
  start: 'calendar-range', deadline: 'hourglass', recurrence: 'repeat', reminder: 'bell', spent: 'timer', energy: 'zap', link: 'link', assignee: 'user-round',
}

const BASE: FieldKind[] = ['when', 'project', 'label', 'priority', 'estimate']
const EXTRA: FieldKind[] = ['assignee', 'start', 'deadline', 'recurrence', 'reminder', 'spent', 'energy', 'link']

/** The row a chip belongs to: due, someday, evening and the day part are all "When"; a person of People sits with the assignee. */
export function fieldOf(kind: Chip['kind']): FieldKind {
  if (kind === 'person') return 'assignee'
  return kind === 'due' || kind === 'someday' || kind === 'sector' || kind === 'evening' || kind === 'daypart' ? 'when' : kind
}

/** The rows, in order: each base field once (one row per label), then the set extras. */
export function fieldRows(chips: readonly Chip[]): FieldRow[] {
  const of = (k: FieldKind) => chips.flatMap((chip, chipIndex) => (fieldOf(chip.kind) === k ? [{ kind: k, chip, chipIndex }] : []))
  return [
    ...BASE.flatMap((k): FieldRow[] => {
      const set = of(k)
      return set.length ? set : [{ kind: k }]
    }),
    ...EXTRA.flatMap(of),
  ]
}

/** The line with a field's token started at its end, after one space, and the caret there; a bare token already at the end is reused. */
export function startToken(value: string, kind: FieldKind): { value: string; caret: number } {
  const head = value.replace(/\s+$/, '')
  // A bare token already ends the line ("Buy primer #"): reuse it rather than start a second.
  const token = FIELD_TOKEN[kind]
  if (token && (head === token || head.endsWith(` ${token}`))) return { value: head, caret: head.length }
  const next = `${head}${head ? ' ' : ''}${FIELD_TOKEN[kind] ?? ''}`
  return { value: next, caret: next.length }
}

/** The span of the line a chip came from, from its first word to its last. */
export function chipRange(chip: Chip): { start: number; end: number } {
  return { start: Math.min(...chip.spans.map((s) => s.start)), end: Math.max(...chip.spans.map((s) => s.end)) }
}
