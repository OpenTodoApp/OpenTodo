// Recurring task flows (OpenSpec change recurring-tasks, design D5; series-exceptions
// D2). Pure planning functions: given the series row and the local task set they
// return the field changes to write; ops.ts applies them in one mutateMany batch.
// Every value is a function of inputs all devices share (series id, rule, due date,
// occurrence date, the series' records), so devices acting on the same occurrence
// offline write identical entities and converge under last-writer-wins without a
// coordinator. The server's port is internal/sync/occurrences.go, pinned with this
// module by series.fixture.json.
import { addDaysISO, daysBetweenISO } from './dates'
import { occurrenceId } from './ids'
import { nextFree } from './occurrences'
import type { Change } from './ops'
import { bounded, lineageOf, pieceEnd } from './lineage'
import { followingOccurrence, parseRule, type Rule } from './recurrence'
import { turnAfterCompletion } from './rotation'
import type { Due, Task } from './types'

/** The parsed rule of an open, live series, or null when `task` is not one. */
export function seriesRule(task: Task | undefined): Rule | null {
  if (!task || !task.recurrence || task.completed_at || task.deleted_at) return null
  const parsed = parseRule(task.recurrence)
  return parsed.ok ? parsed.rule : null
}

/** The date of the occurrence the series currently stands on. */
export function occurrenceDate(series: Task, today: string): string {
  return series.due?.date ?? today
}

// ---- records (series-exceptions M3) ----

export type RecordState = 'open' | 'done' | 'skipped'

export interface OccurrenceRecord {
  task: Task
  /** The occurrence date the record stands for (RECURRENCE-ID). */
  date: string
  state: RecordState
}

/** The occurrence date a task stands for: `occurrence_date`, or its due date for a record written before the field. */
export function recordDate(task: Pick<Task, 'occurrence_date' | 'due'>): string | null {
  return task.occurrence_date ?? task.due?.date ?? null
}

/** True for an occurrence record of `seriesId`: it points at the series and has the id derived from its date. */
export function isRecordOf(seriesId: string, task: Task): boolean {
  if (task.series_id !== seriesId) return false
  const date = recordDate(task)
  return !!date && task.id === occurrenceId(seriesId, date)
}

/** True for any occurrence record (of whatever series). */
export function isOccurrenceRecord(task: Task): boolean {
  return !!task.series_id && isRecordOf(task.series_id, task)
}

/** An open occurrence record whose series is still repeating: deleting it is a skip (D3). */
export function skipsInstead(task: Task, byId: Map<string, Task>): boolean {
  return !task.completed_at && !task.deleted_at && isOccurrenceRecord(task) && !!seriesRule(byId.get(task.series_id as string))
}

export function recordState(task: Task): RecordState {
  if (!task.completed_at) return 'open'
  return task.skipped ? 'skipped' : 'done'
}

/**
 * The live occurrence records of a series. A trashed record is left out: the app
 * never trashes one (removing an occurrence is a skip, design D3), and an Undo of a
 * completion trashes the record it created so the date is free again.
 */
export function recordsOf(seriesId: string, tasks: Iterable<Task>): OccurrenceRecord[] {
  const out: OccurrenceRecord[] = []
  for (const task of tasks) {
    if (task.deleted_at || !isRecordOf(seriesId, task)) continue
    out.push({ task, date: recordDate(task) as string, state: recordState(task) })
  }
  return out
}

export interface Budget {
  /** Occurrences used before the series' current one: done and open records of the lineage, and earlier pieces' remaining occurrences. */
  taken: number
  done: number
  /** Exception dates: the dates of every record of the lineage (M4, M7). */
  except: Set<string>
  /** The dates of the series' own records. */
  own: Set<string>
  /** The last date the series produces occurrences on as a piece of its lineage (series-split D3), null when unbounded. */
  end: string | null
}

/**
 * What `for N times` has used (M6, D9): done and open records, never skipped ones,
 * leaving out the record of `exceptDate` (the occurrence being acted on), and the
 * exception dates. Given the series row (not only its id) it reads the lineage
 * (series-split D3, D4): every piece's records count and are exceptions, an earlier
 * piece that ended counts its last occurrence (completing it wrote no record), a
 * counted series also uses up what earlier pieces still have to come, and `end`
 * bounds the series to its piece.
 */
export function seriesBudget(series: Task | string, tasks: Iterable<Task>, exceptDate?: string, today?: string): Budget {
  const list = Array.isArray(tasks) ? (tasks as Task[]) : [...tasks]
  const id = typeof series === 'string' ? series : series.id
  const pieces = typeof series === 'string' ? null : lineageOf(series, list)
  let done = 0
  let open = 0
  const except = new Set<string>()
  const own = new Set<string>()
  for (const pid of pieces ? pieces.map((p) => p.task.id) : [id]) {
    for (const r of recordsOf(pid, list)) {
      except.add(r.date)
      if (pid === id) own.add(r.date)
      if (r.date === exceptDate) continue
      if (r.state === 'done') done++
      else if (r.state === 'open') open++
    }
  }
  const at = pieces ? pieces.findIndex((p) => p.task.id === id) : 0
  const before = pieces ? pieces.slice(0, at) : []
  before.forEach(({ task }, i) => {
    const last = task.due?.date
    const end = pieceEnd(pieces!, i)
    if (task.completed_at && last && !except.has(last) && (!end || last <= end)) { done++; except.add(last) }
  })
  let taken = done + open
  if (before.length && seriesRule(series as Task)?.count) {
    const on = today ?? (series as Task).due?.date ?? ''
    for (let i = 0; i < at; i++) taken += remainingOf(pieces![i].task, pieceEnd(pieces!, i), taken, except, on)
  }
  return { taken, done, except, own, end: pieces ? pieceEnd(pieces, at) : null }
}

/**
 * Why a series cannot be due on `date` (series-move-onto-exception): the state of the
 * record that makes the date an exception of its lineage, or null when the date is
 * free. A series written onto an exception date is moved on by the repair (planRepair),
 * so a date change there is refused instead of confirmed and then undone (#1971).
 */
export function exceptionOn(series: Task, date: string, tasks: Iterable<Task>): RecordState | null {
  const rule = seriesRule(series)
  if (!rule || rule.afterCompletion) return null
  const list = [...tasks]
  if (!seriesBudget(series, list).except.has(date)) return null
  for (const { task } of lineageOf(series, list)) {
    const r = recordsOf(task.id, list).find((x) => x.date === date)
    if (r) return r.state
  }
  // An earlier piece completed on that date.
  return 'done'
}

/** What an earlier piece still has to come within its range: its current occurrence and the walk to its end. */
function remainingOf(piece: Task, end: string | null, used: number, except: ReadonlySet<string>, today: string): number {
  const rule = seriesRule(piece)
  if (!rule || rule.afterCompletion || !piece.due || !today) return 0
  const r = bounded(rule, end)
  let cur = piece.due.date
  if (r.until && cur > r.until) return 0
  let n = except.has(cur) ? 0 : 1
  for (let i = 0, k = 0; i < 3700; i++) {
    const next = followingOccurrence(r, cur, today, today, used + k)
    if (next === null || next <= cur) break
    cur = next
    if (except.has(next)) continue
    k++
    n++
  }
  return n
}

/** The series' rule within its piece of the lineage: `until` no later than the day before the next piece starts. */
export function pieceRule(rule: Rule, budget: Pick<Budget, 'end'>): Rule {
  return bounded(rule, budget.end)
}

// ---- dates ----

/** The series' due on another date, keeping its time and zone (absolute-datetimes, design D7). */
function moveDue(due: Due | null, date: string): Due {
  if (!due?.time) return { date }
  return due.tz ? { date, time: due.time, tz: due.tz } : { date, time: due.time }
}

/**
 * The series' dates on another occurrence: the due date moves to `next`, and a
 * deadline and start move by the same number of calendar days (OpenSpec change
 * deadlines, design D8). A series without a deadline writes no deadline field.
 */
export function moveDates(series: Task, next: string, today: string): Record<string, unknown> {
  const out: Record<string, unknown> = { due: moveDue(series.due, next) }
  if (series.deadline) out.deadline = shiftDate(series.deadline, occurrenceDate(series, today), next)
  // A start date moves the same way; evening stays on the series (someday-and-evening D8).
  if (series.start && series.start !== 'someday') out.start = shiftDate(series.start, occurrenceDate(series, today), next)
  return out
}

/** `date` moved by as many calendar days as from `from` to `to` (Go: recurrence.ShiftDate). */
export function shiftDate(date: string, from: string, to: string): string {
  return addDaysISO(date, daysBetweenISO(from, to))
}

/** Fields an occurrence record inherits from its series, on the occurrence date `date`. */
export function recordFields(series: Task, date: string, now: number, today: string): Record<string, unknown> {
  const dates = moveDates(series, date, today)
  return {
    title: series.title, description: series.description, project_id: series.project_id, parent_id: series.parent_id,
    priority: series.priority, labels: [...series.labels], position: series.position,
    created_at: now, deleted_at: null, estimate_minutes: series.estimate_minutes, recurrence: null, series_id: series.id,
    ...dates, occurrence_date: date, completed_at: null, skipped: false,
    // Whoever created the series created its records (task-created-by D5), never the writer.
    created_by: series.created_by ?? null,
    // A re-check can revive the same record after a move. Clear its old workspace too (#4011).
    workspace_id: series.project_id || series.parent_id ? null : series.workspace_id || null,
    // Same project, same column (board-view); only sent when set.
    ...(series.section_id ? { section_id: series.section_id } : {}),
    ...(series.start === 'someday' ? { start: series.start } : {}),
    ...(series.evening ? { evening: true } : {}),
    // A span keeps its flag; its start moved with the due above (multi-day-tasks D6).
    ...(series.span ? { span: true } : {}),
    // The record keeps the part of the day (day-parts D2); only sent when set.
    ...(series.day_part ? { day_part: series.day_part } : {}),
    // And the energy (task-energy); only sent when set.
    ...(series.energy ? { energy: series.energy } : {}),
    ...(series.assignee_id ? { assignee_id: series.assignee_id } : {}),
    // And the co-assignees (multiple-assignees); only sent when set.
    ...(series.co_assignees?.length ? { co_assignees: [...series.co_assignees] } : {}),
    ...(series.location ? { location: series.location } : {}),
    // Custom field values, null included, as the server's record (custom-fields);
    // mutateMany writes one `fields.<id>` op each.
    ...(series.fields && Object.keys(series.fields).length ? { fields: { ...series.fields } } : {}),
  }
}

/**
 * The fields of an occurrence record: recordFields, except that a habit's record
 * copies no note (habit-notes D1), so a day's note starts empty and holds only what
 * was written about that day. A piece of the lineage (a split, a resume) is the
 * habit itself and keeps recordFields' copy.
 */
export function occurrenceFields(series: Task, date: string, now: number, today: string): Record<string, unknown> {
  const fields = recordFields(series, date, now, today)
  if (series.habit) delete fields.description
  return fields
}

// ---- the current occurrence ----

/**
 * The occurrence the series stands on for acting: its due date, or, when another
 * device's record made that date an exception (M5), the next free date after it.
 * Null when no free date remains (the series is at its end).
 */
export function currentOccurrence(series: Task, rule: Rule, tasks: Iterable<Task>, today: string): string | null {
  const date = occurrenceDate(series, today)
  const b = seriesBudget(series, tasks, undefined, today)
  if (b.end && date > b.end) return null
  if (!b.except.has(date) || rule.afterCompletion) return date
  // The series needs one occurrence the records have not used up.
  return nextFree(pieceRule(rule, b), date, today, today, b.taken - 1, b.except)
}

/** The series as it stands on `date` (its dates moved there when a late record moved it, M5). */
export function standOn(series: Task, date: string, today: string): Task {
  if (date === occurrenceDate(series, today)) return series
  return { ...series, ...(moveDates(series, date, today) as Partial<Task>) }
}

export type CompletionPlan =
  | { kind: 'roll'; changes: Change[]; recordId: string; next: string }
  | { kind: 'end' }

/**
 * Completing the series' current occurrence: create the occurrence record and move
 * the series to the next occurrence that is not an exception, or report that the
 * end condition is reached (the caller then completes the series like a plain task).
 * A rotating series also passes the turn to the next person (OpenSpec change
 * chore-rotation, D2): `members` are the series' project's current members, as
 * this device knows them; the record keeps who held the occurrence.
 */
export function planCompletion(
  series: Task, rule: Rule, tasks: Iterable<Task>, now: number, today: string, members?: ReadonlySet<string>,
): CompletionPlan {
  const list = [...tasks]
  const current = currentOccurrence(series, rule, list, today)
  if (current === null) return { kind: 'end' }
  // A habit counted from its last check-in records the day it is done, early or late (habit-gap D3).
  const date = gapDay(series, rule, today) ?? current
  const at = standOn(series, date, today)
  const b = seriesBudget(at, list, date, today)
  const next = nextFree(pieceRule(rule, b), at.due?.date ?? null, today, today, b.taken, b.except)
  if (next === null) return { kind: 'end' }
  const recordId = occurrenceId(series.id, date)
  return {
    kind: 'roll', recordId, next,
    changes: [
      // A habit's full completion says it is not the tiny version (habits-home D5), so a concurrent tiny log converges.
      { entity: 'task', entityId: recordId, patch: { ...occurrenceFields(at, date, now, today), completed_at: now, ...(series.habit ? { tiny: false } : {}) } },
      { entity: 'task', entityId: series.id, patch: withTurn(moveDates(at, next, today), at, members) },
    ],
  }
}

/** Today for a build habit whose rule counts from completion (habit-gap D3): its record stands on the day it is acted on. */
function gapDay(series: Task, rule: Rule, today: string): string | null {
  return series.habit && rule.afterCompletion && series.habit_mode !== 'avoid' ? today : null
}

/** The series' patch with the next assignee of its rotation, when the turn passes. */
function withTurn(patch: Record<string, unknown>, at: Task, members: ReadonlySet<string> | undefined): Record<string, unknown> {
  const next = turnAfterCompletion(at, members)
  return next ? { ...patch, assignee_id: next } : patch
}

/** Skips never count towards `for N times` (a negative count never reaches the end). */
const UNCOUNTED = -1

/**
 * The occurrence after the current one for skip: calendar rules use the schedule
 * (so two devices skipping the same occurrence land on the same date), completion-
 * relative rules count from today; exception dates are jumped over. Null when it
 * would pass `until`.
 */
export function nextOnSkip(series: Task, rule: Rule, today: string, tasks: Iterable<Task> = []): string | null {
  const b = seriesBudget(series, tasks, undefined, today)
  return nextFree(pieceRule(rule, b), series.due?.date ?? null, today, today, UNCOUNTED, b.except)
}

/**
 * Skipping the current occurrence moves the series on. For a habit it also writes
 * the occurrence record (same derived id a completion writes) marked `skipped`, in
 * the same batch, so a skipped day is distinguishable from a missed one and two
 * devices skipping (or one completing, one skipping) converge to one record
 * (OpenSpec habits, design D2). A plain series writes only the due change (D3).
 */
export function planSkip(series: Task, rule: Rule, now: number, today: string, tasks: Iterable<Task> = []): Change[] | null {
  const list = [...tasks]
  const current = currentOccurrence(series, rule, list, today)
  if (current === null) return null
  const date = gapDay(series, rule, today) ?? current
  const at = standOn(series, date, today)
  const next = nextOnSkip(at, rule, today, list)
  if (!next) return null
  const move: Change = { entity: 'task', entityId: series.id, patch: moveDates(at, next, today) }
  if (!series.habit) return [move]
  return [
    { entity: 'task', entityId: occurrenceId(series.id, date), patch: { ...occurrenceFields(at, date, now, today), completed_at: now, skipped: true } },
    move,
  ]
}
