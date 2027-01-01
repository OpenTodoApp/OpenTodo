// Glue between parse() and the quick-add input; pure so it can be unit tested.
import type { Due, Priority } from '../types'
import type { Chip, ParseResult } from './parse'
import type { ReminderPhrase } from './reminders'
import type { Span } from './tokenize'

/** Only the attributes the line set explicitly; the view fills in the rest. */
export interface QuickAddInput {
  title: string
  due?: Due
  project_id?: string
  /** The section a `#Project/Section` token named (#3784). */
  section_id?: string
  /** Label ids (never names). */
  labels?: string[]
  priority?: Priority
  estimate_minutes?: number
  /** Minutes already spent (`30m/2h`, time-tracking D10). */
  spent_minutes?: number
  /** "YYYY-MM-DD" (deadlines). */
  deadline?: string
  /** "someday" (someday-and-evening), or the start date of a start phrase (quick-add-start). */
  start?: string
  /** "HH:MM" of a start phrase with a time (quick-add-start). */
  start_time?: string
  evening?: boolean
  /** Morning or Afternoon (day-parts D5). */
  day_part?: 'morning' | 'afternoon'
  /** Deep, Medium or Low from a `~` token (task-energy D4). */
  energy?: 'deep' | 'medium' | 'low' | 'minimal'
  /** The time sector from a sector phrase (time-sectors D8). */
  sector?: string
  /** The canonical rule (quick-add-recurrence). */
  recurrence?: string
  /** Typed reminders; createTask resolves them against the final due. */
  reminders?: ReminderPhrase[]
  /** The notes typed under the line (quick-add-notes D2); never parsed. */
  description?: string
  /** URLs to attach as links (quick-add-links D2). */
  links?: string[]
  /** The person of People an `&name` named (people-in-quick-add D2): linked in the creating batch. */
  person_id?: string
  /** Files pasted into the field (quick-add-files D1), attached to the new task. */
  files?: File[]
  /** Someone the task waits on, taken from the add bar's suggestions (bottom-bar D4). */
  waiting_on?: string
  /** The member an `&name` named (quick-add-assignee); the server re-checks membership. */
  assignee_id?: string
}

/** The slice of a label the resolver needs. */
export interface LabelRef {
  id: string
  name: string
  color?: string
  position?: number
  created_at?: number
  deleted_at?: number | null
}

/** Same key as `labelKey` in lib/labels.ts: names are unique ignoring case and surrounding space. */
export function labelNameKey(name: string): string {
  return name.trim().toLocaleLowerCase()
}

/**
 * The existing, non-deleted label a typed `@name` refers to, ignoring case. If sync
 * produced two labels with the same name, the first in sidebar order (position,
 * created_at, id) wins, so every device resolves the same id.
 */
export function findLabel(name: string, labels: readonly LabelRef[]): LabelRef | undefined {
  const key = labelNameKey(name)
  if (!key) return undefined
  const pick = (same: (l: LabelRef) => boolean) => {
    let best: LabelRef | undefined
    for (const l of labels) {
      if (l.deleted_at || !same(l)) continue
      if (!best || compareLabels(l, best) < 0) best = l
    }
    return best
  }
  // Exactly the name first; then the name with spaces, dashes and underscores folded, so
  // the `@deep-work` a suggestion inserts finds "deep work" (smart-title-tokens D2).
  const fold = (s: string) => labelNameKey(s).replace(/[\s_-]+/g, '')
  return pick((l) => labelNameKey(l.name) === key) ?? pick((l) => fold(l.name) === fold(name))
}

function compareLabels(a: LabelRef, b: LabelRef): number {
  return (a.position ?? 0) - (b.position ?? 0) || (a.created_at ?? 0) - (b.created_at ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/**
 * Turn a parse into `createTask` input. Each typed `@name` becomes the id of the
 * existing label with that name (ignoring case); a name with no label is created
 * once through `createLabel` (the picker's helper, so it syncs and gets a palette
 * colour). Ids keep the order typed, without duplicates.
 */
export async function toTaskInput(
  r: ParseResult,
  deps: { labels: readonly LabelRef[]; createLabel: (name: string) => Promise<string> },
): Promise<QuickAddInput> {
  const out: QuickAddInput = { title: r.title }
  if (r.due) out.due = r.due
  if (r.deadline) out.deadline = r.deadline
  if (r.startDate) {
    out.start = r.startDate
    if (r.startTime) out.start_time = r.startTime
  } else if (r.start) out.start = r.start
  if (r.sector) out.sector = r.sector
  if (r.evening) out.evening = true
  else if (r.dayPart) out.day_part = r.dayPart
  if (r.recurrence) out.recurrence = r.recurrence
  if (r.reminders.length) out.reminders = r.reminders
  if (r.projectId) out.project_id = r.projectId
  if (r.projectId && r.sectionId) out.section_id = r.sectionId
  if (r.labels.length) {
    const ids: string[] = []
    const created = new Map<string, string>()
    for (const name of r.labels) {
      const key = labelNameKey(name)
      if (!key) continue
      let id = findLabel(name, deps.labels)?.id ?? created.get(key)
      if (!id) {
        id = await deps.createLabel(name.trim())
        created.set(key, id)
      }
      if (!ids.includes(id)) ids.push(id)
    }
    if (ids.length) out.labels = ids
  }
  if (r.priority) out.priority = r.priority
  if (r.energy) out.energy = r.energy
  if (r.estimateMinutes) out.estimate_minutes = r.estimateMinutes
  if (r.spentMinutes) out.spent_minutes = r.spentMinutes
  if (r.links.length) out.links = r.links
  if (r.assigneeId) out.assignee_id = r.assigneeId
  if (r.personId) out.person_id = r.personId
  return out
}

/** Tokens typed a character at a time (`#home`, `@call`, `p1`, `+30m`, `30m/2h`, `~deep`, a link, `&sam`). */
const TOKEN_KINDS: ReadonlySet<Chip['kind']> = new Set(['project', 'label', 'priority', 'estimate', 'spent', 'energy', 'link', 'assignee', 'person'])

/**
 * Index of the chip Backspace may highlight: the last chip, and only when its text
 * ends the line (ignoring trailing spaces) and the caret is at the very end with no
 * selection. A token the caret still touches is being typed, so Backspace edits it
 * (#2219); after whitespace it highlights as usual. Otherwise -1, and Backspace edits text.
 */
export function chipAtCaret(chips: readonly Chip[], value: string, selStart: number | null, selEnd: number | null): number {
  if (chips.length === 0 || selStart !== value.length || selEnd !== value.length) return -1
  const end = value.trimEnd().length
  let last = -1
  let lastEnd = -1
  chips.forEach((c, i) => {
    const e = Math.max(...c.spans.map((s) => s.end))
    if (e > lastEnd) {
      lastEnd = e
      last = i
    }
  })
  if (lastEnd !== end) return -1
  return end === value.length && TOKEN_KINDS.has(chips[last].kind) ? -1 : last
}

/** Add a chip's spans to the dismissed list (deduplicated). */
export function dismissChip(dismissed: readonly Span[], chip: Chip): Span[] {
  const out = [...dismissed]
  for (const s of chip.spans) if (!out.some((d) => d.start === s.start && d.end === s.end && d.text === s.text)) out.push(s)
  return out
}
