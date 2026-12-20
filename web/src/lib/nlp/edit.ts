// Parsing while editing a title (OpenSpec change smart-title-tokens, design D5): only
// the text typed in this edit is read; the title as it was when the edit began is
// treated as quoted, so "Review may report" never gains a date on a later edit. On
// commit the recognised attributes become one patch: scalar fields overwrite, labels
// are added to the task's, reminders are new records. A time typed alone moves only the
// time of a task due after today (title-time-keeps-date, #2378). No writes.
import { dueFromView, localDueOf, logicalToday, viewerZone } from '../dates'
import type { Due, Task } from '../types'
import { parse, type ParseContext, type ParseResult } from './parse'
import type { Span } from './tokenize'

/** The spans of `draft` that were already in `base` (the common prefix and suffix). */
export function unchangedSpans(base: string, draft: string): Span[] {
  let p = 0
  const max = Math.min(base.length, draft.length)
  while (p < max && base[p] === draft[p]) p++
  let s = 0
  while (s < max - p && base[base.length - 1 - s] === draft[draft.length - 1 - s]) s++
  const out: Span[] = []
  if (p > 0) out.push({ start: 0, end: p, text: draft.slice(0, p) })
  if (s > 0) out.push({ start: draft.length - s, end: draft.length, text: draft.slice(draft.length - s) })
  return out
}

/** Parses `draft` as quick add does, reading only what differs from `base`. */
export function parseEdit(base: string, draft: string, ctx: ParseContext): ParseResult {
  return parse(draft, { ...ctx, dismissed: [...(ctx.dismissed ?? []), ...unchangedSpans(base, draft)] })
}

/** What a committed edit writes: the task fields, the label names to add and the reminders. */
export interface EditPlan {
  patch: Partial<Pick<Task, 'title' | 'due' | 'deadline' | 'start' | 'start_time' | 'evening' | 'day_part' | 'energy' | 'priority' | 'estimate_minutes' | 'recurrence' | 'project_id'>>
  /** Label names typed, in order; resolved (and created) by the caller, then added. */
  labels: string[]
  reminders: ParseResult['reminders']
  /** URLs typed in this edit, attached as links on commit (quick-add-links D5). */
  links?: string[]
  /** The due is a time typed alone: `dueOnTaskDay` keeps the task's date when it is after today. */
  timeOnly?: true
}

/**
 * The due a time typed alone means on a task, as the viewer sees it: the task's date when
 * that is after the logical `today` and not after a `deadline` typed in the same edit;
 * otherwise (today, overdue, no date, past that deadline) the quick-add day the parser
 * gave, today or the next day the time is still ahead (title-time-keeps-date D4, D5).
 */
function viewOnTaskDay(due: Due, current: Due | null | undefined, today: string, deadline?: string | null): Due {
  const day = due.time ? localDueOf(current)?.date : undefined
  return day && day > today && !(deadline && day > deadline) ? { date: day, time: due.time } : due
}

/** What `dueOnTaskDay` needs besides the dues: whether the due is a time alone, a deadline typed in the edit, the logical today and the viewer's zone. */
export interface TaskDayOptions { timeOnly?: boolean; deadline?: string | null; today?: string; zone?: string }

/** The due a committed edit writes: a time typed alone as above, in the task's zone when it has one. Any other due stands. */
export function dueOnTaskDay(due: Due, current: Due | null | undefined, { timeOnly, deadline, today = logicalToday(), zone = viewerZone() }: TaskDayOptions): Due {
  if (!timeOnly || !current) return due
  const view = viewOnTaskDay(due, current, today, deadline)
  return dueFromView(current, view, zone) ?? view
}

/** The parse as the viewer sees it on a task with `current` as its due: the due and its chip on the day the commit writes. */
export function onTaskDay(r: ParseResult, current: Due | null | undefined, today: string): ParseResult {
  if (!r.due || !r.dueTimeOnly || !current) return r
  const due = viewOnTaskDay(r.due, current, today, r.deadline)
  return { ...r, due, chips: r.chips.map((c) => (c.kind === 'due' ? { ...c, value: due } : c)) }
}

/** The plan for a parse of an edited title; an empty patch apart from the title when nothing was recognised. */
export function editPlan(task: Pick<Task, 'title' | 'project_id'>, r: ParseResult): EditPlan {
  const patch: EditPlan['patch'] = {}
  if (r.title !== task.title) patch.title = r.title
  if (r.due) patch.due = r.due
  if (r.deadline) patch.deadline = r.deadline
  // A start phrase writes the pair: its date, and its time or none (quick-add-start).
  if (r.startDate) Object.assign(patch, { start: r.startDate, start_time: r.startTime })
  else if (r.start) patch.start = r.start
  // A part phrase writes the pair (day-parts D2).
  if (r.evening) Object.assign(patch, { evening: true, day_part: null })
  else if (r.dayPart) Object.assign(patch, { day_part: r.dayPart, evening: false })
  if (r.priority) patch.priority = r.priority
  if (r.energy) patch.energy = r.energy
  if (r.estimateMinutes) patch.estimate_minutes = r.estimateMinutes
  if (r.recurrence) patch.recurrence = r.recurrence
  if (r.projectId && r.projectId !== (task.project_id ?? null)) patch.project_id = r.projectId
  return { patch, labels: r.labels, reminders: r.reminders, ...(r.links.length ? { links: r.links } : {}), ...(r.due && r.dueTimeOnly ? { timeOnly: true as const } : {}) }
}
