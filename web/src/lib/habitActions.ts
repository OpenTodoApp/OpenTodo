// Acting on a habit (OpenSpec change habits-home, design D5, D6, D7): checking in
// (full or the tiny version), editing a past day, graduating and resuming, and
// creating or turning a task into a habit. The planners are pure functions of the
// local rows; the actions apply them as one batch with one Undo, locally first, so
// everything works offline and converges as ordinary field operations.
import { addDaysISO, formatDate, logicalToday } from './dates'
import { db, tableOf } from './db'
import { habitDays, habitGoal, habitRule, habitStep, habitTarget, isAvoidHabit, isGraduated, scheduled, type HabitMode } from './habits'
import { planAmount, type AmountChange } from './habitAmounts'
import { lineageOf } from './lineage'
import { pieceId } from './ids'
import { lineageRows } from './lineageRows'
import { nextFree } from './occurrences'
import { actOnOccurrenceUndoable, type OccurrenceResult } from './occurrenceActions'
import { getDeviceId, planTask, type Change } from './ops'
import { canonicalOf, compatibleRule, firstOccurrence, parseRule } from './recurrence'
import { recordFields, seriesBudget } from './recurring'
import { copyReminders } from './seriesPlan'
import { endedRule } from './seriesSplit'
import type { Due, Reminder, Task } from './types'
import { applyBatch } from './undo'
import type { ProposedChange } from './assistantTypes'
import { t } from './i18n'

export type { DayChoice } from './habitLog'
import type { DayChoice } from './habitLog'
import { isOverdueToday, planOverdueCheckIn, planPastDay, planSetDay, planUncheck } from './habitLog'
import { nameId } from './ids'
import { relativeFireAt } from './reminderTime'

/**
 * Whether a check-in on `today` has nothing left to answer (#3177): today is kept, or
 * an occurrence after today was already checked in early or skipped. A check-in only
 * answers today, or the habit's next occurrence early once, never one beyond it.
 */
function answeredAhead(series: Task, tasks: Iterable<Task>, today: string): boolean {
  const due = series.due?.date
  return habitDays(series, tasks, today, due && due > today ? due : today, today)
    .some((d) => d.state === 'done' || d.state === 'tiny' || (d.date > today && d.state === 'skipped'))
}

/** The last date the rule schedules before `today`, within a year; null when none. */
function lastScheduledBefore(series: Task, today: string): string | null {
  const rule = habitRule(series)
  if (!rule) return null
  const due = series.due?.date ?? today
  for (let d = addDaysISO(today, -1), i = 0; i < 366; i++, d = addDaysISO(d, -1)) if (scheduled(rule, due, d)) return d
  return null
}

/**
 * Graduate (D7): `habit_graduated_at` and the rule's `until` set to the last
 * scheduled date before today, in one batch, so older clients stop producing
 * occurrences too. Null for a task that is not an ungraduated habit with a calendar rule.
 */
export function planGraduate(series: Task, now: number, today: string): Change[] | null {
  const rule = habitRule(series)
  if (!series.habit || !rule || isGraduated(series)) return null
  const until = lastScheduledBefore(series, today) ?? addDaysISO(today, -1)
  const ends = rule.until && rule.until < until ? rule.until : until
  return [{ entity: 'task', entityId: series.id, patch: { habit_graduated_at: now, recurrence: endedRule(rule, ends) } }]
}

/**
 * Resume (D7): a new piece of the lineage from the logical today, with the rule as
 * it was before graduating (without the `until`), due on its first scheduled date
 * on or after today that is not an exception. The graduated piece keeps its flag
 * and its records, so the days in between are outside every piece's range and read
 * as unscheduled. Null when the series is not graduated or has no calendar rule.
 */
export function planResume(series: Task, tasks: readonly Task[], now: number, today: string, reminders: readonly Reminder[] = []): { changes: Change[]; pieceId: string } | null {
  const rule = habitRule(series)
  if (!rule || !isGraduated(series) || !series.due) return null
  const text = canonicalOf({ ...rule, until: null })
  const own = parseRule(text)
  if (!own.ok) return null
  const b = seriesBudget(series, tasks, undefined, today)
  let first: string | null = firstOccurrence(own.rule, today)
  if (b.except.has(first)) first = nextFree(own.rule, first, today, today, -1, b.except)
  if (first === null) return null
  const id = pieceId(series.id, today)
  const base = series.due
  const due = base.time ? { date: first, time: base.time, ...(base.tz ? { tz: base.tz } : {}) } : { date: first }
  const fields: Record<string, unknown> = { ...recordFields(series, first, now, today) }
  delete fields.occurrence_date
  Object.assign(fields, {
    due, recurrence: compatibleRule(text, first), series_id: null, split_from: { series: series.id, date: today },
    created_at: now, completed_at: null, deleted_at: null, habit: true, habit_graduated_at: null,
    ...(series.habit_mode ? { habit_mode: series.habit_mode } : {}),
    ...(series.habit_tiny ? { habit_tiny: series.habit_tiny } : {}),
    ...(series.habit_anchor ? { habit_anchor: series.habit_anchor } : {}),
    ...(series.rotation?.length ? { rotation: series.rotation } : {}),
    ...(series.notes_doc ? { notes_doc: series.notes_doc } : {}),
  })
  return { pieceId: id, changes: [{ entity: 'task', entityId: id, patch: fields }, ...copyReminders(series.id, id, due, reminders, now)] }
}

/** What the New habit form fills in (D9: title, how often, tiny version, anchor, part of the day). */
export interface HabitInput {
  title: string
  /** A calendar rule in any spelling the grammar accepts. */
  rule: string
  tiny: string
  anchor: string
  /** Morning, Afternoon, This Evening, or none (Any time). */
  part: 'morning' | 'afternoon' | 'evening' | null
  /** A palette hex, or "" for automatic (habits-polish D5); left out keeps the stored one. */
  color?: string
  /** Habit mode (habit-avoidance D1): '' (build) or 'avoid'; left out keeps the stored one. */
  mode?: HabitMode
  projectId?: string | null
  /** Times per week or month (habit-targets D1), with the rule every day; null for none; left out keeps the stored one. */
  target?: { count: number; period: 'week' | 'month' } | null
  /** A daily amount with its unit and step (habit-targets D2); null for none; left out keeps the stored one. */
  amount?: { goal: number; unit: string; step: number; /** The check button asks how much (habit-ask-amount D1). */ ask?: boolean } | null
  /** A check-in opens "How did it go?" (habit-note-ask D1); left out keeps the stored one. */
  askNote?: boolean
  /** Remind me at (habits-complete D6): "HH:MM" sets the due time and the reminder, null clears them, left out keeps both. */
  remindAt?: string | null
  /** More times the same day, after Remind me's (GitHub issue #2459): "HH:MM" each, at most MAX_REMIND_ALSO; left out keeps them. */
  remindAlso?: string[]
}

/** How many more reminder times a habit takes beside Remind me (#2459). */
export const MAX_REMIND_ALSO = 5

/** The id of the n-th later reminder of a habit (1-based, #2459): the same on every device. */
export function habitExtraReminderId(taskId: string, n: number): string {
  return nameId('habit-reminder', `${taskId}:${n}`)
}

const minutesOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const hhmmOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** The later times a habit is reminded at (#2459): its later reminders after the due time, the same day, in order. */
export function remindAlsoOf(task: Pick<Task, 'id' | 'due'> | null | undefined, reminders: readonly Reminder[]): string[] {
  const time = task?.due?.time
  if (!task || !time) return []
  const base = minutesOf(time)
  const out: number[] = []
  for (let n = 1; n <= MAX_REMIND_ALSO; n++) {
    const r = reminders.find((x) => x.id === habitExtraReminderId(task.id, n))
    const off = r && !r.deleted_at && r.kind === 'relative' ? r.offset_minutes ?? 0 : 0
    if (off > 0 && base + off < 24 * 60) out.push(base + off)
  }
  return out.sort((a, b) => a - b).map(hhmmOf)
}

/**
 * The writes of the later times (#2459) for a habit whose due (with its time) is `due`:
 * one relative reminder per time, at its minutes after the due time, the rest removed.
 * A time not after the due time on the same day is left out.
 */
export function planRemindAlso(taskId: string, due: Due, times: readonly string[], reminders: readonly Reminder[], now: number): Change[] {
  const base = due.time ? minutesOf(due.time) : null
  const offsets = base === null ? [] : [...new Set(times.map(minutesOf))].filter((m) => m > base && m < 24 * 60).sort((a, b) => a - b).map((m) => m - base).slice(0, MAX_REMIND_ALSO)
  const changes: Change[] = []
  for (let n = 1; n <= MAX_REMIND_ALSO; n++) {
    const id = habitExtraReminderId(taskId, n)
    const own = reminders.find((r) => r.id === id)
    const off = offsets[n - 1]
    if (off === undefined) {
      if (own && !own.deleted_at) changes.push({ entity: 'reminder', entityId: id, patch: { deleted_at: now } })
      continue
    }
    const fire = relativeFireAt(due, off)
    if (own && !own.deleted_at && own.kind === 'relative' && own.offset_minutes === off && own.fire_at === fire) continue
    changes.push({ entity: 'reminder', entityId: id, patch: own
      ? { kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
      : { task_id: taskId, kind: 'relative', offset_minutes: off, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null } })
  }
  return changes
}

/** The id of the form's reminder on a habit (habits-complete D6): the same on every device. */
export function habitReminderId(taskId: string): string {
  return nameId('habit-reminder', taskId)
}

const atDue = (r: Pick<Reminder, 'kind' | 'offset_minutes' | 'deleted_at'>) => !r.deleted_at && r.kind === 'relative' && r.offset_minutes === 0

/** What Remind me at shows (D6): the due time while the habit has a live reminder at it, else nothing. */
export function remindTimeOf(task: Pick<Task, 'due'> | null | undefined, reminders: readonly Reminder[]): string {
  return task?.due?.time && reminders.some(atDue) ? task.due.time : ''
}

/**
 * The writes of Remind me at (D6) for a habit whose due becomes `due`: a time sets the
 * due time and the derived reminder at 0 minutes; null removes the reminders at the due
 * time and the time itself. Returns the task's due patch (or undefined) and the reminder changes.
 */
export function planRemind(taskId: string, due: Due, remindAt: string | null, reminders: readonly Reminder[], now: number): { due?: Due; changes: Change[] } {
  if (remindAt === null) {
    // No Remind me: the later times go with it (#2459).
    const live = [...reminders.filter(atDue), ...reminders.filter((r) => !r.deleted_at && !atDue(r) && Array.from({ length: MAX_REMIND_ALSO }, (_, i) => habitExtraReminderId(taskId, i + 1)).includes(r.id))]
    if (!live.length) return { changes: [] }
    const { time: _time, ...rest } = due
    return { due: rest, changes: live.map((r) => ({ entity: 'reminder' as const, entityId: r.id, patch: { deleted_at: now } })) }
  }
  const next: Due = { ...due, time: remindAt }
  const id = habitReminderId(taskId)
  const fire = relativeFireAt(next, 0)
  const own = reminders.find((r) => r.id === id)
  const patch = own
    ? { kind: 'relative', offset_minutes: 0, fire_at: fire, delivered_at: null, dismissed_at: null, deleted_at: null }
    : { task_id: taskId, kind: 'relative', offset_minutes: 0, fire_at: fire, delivered_at: null, dismissed_at: null, created_at: now, deleted_at: null }
  return { due: next, changes: [{ entity: 'reminder', entityId: id, patch }] }
}

/**
 * Why a habit cannot be made from a rule: none (ok), not a valid rule, or a
 * completion-relative rule for an avoidance habit, whose clean days follow the
 * calendar (habit-gap D1: a build habit may count from its last check-in).
 */
export function habitRuleProblem(rule: string, avoid = false): 'invalid' | 'after-completion' | null {
  const p = parseRule(rule)
  if (!p.ok) return 'invalid'
  return avoid && p.rule.afterCompletion ? 'after-completion' : null
}

/** The habit fields of the form, as a task patch. */
function habitPatch(input: HabitInput): Record<string, unknown> {
  const avoid = input.mode === 'avoid'
  return {
    habit: true, habit_tiny: avoid ? '' : input.tiny.trim(), habit_anchor: input.anchor.trim(),
    evening: input.part === 'evening', day_part: input.part === 'morning' || input.part === 'afternoon' ? input.part : null,
    ...(input.mode !== undefined ? { habit_mode: input.mode } : {}),
    ...(input.color !== undefined ? { habit_color: input.color } : {}),
    ...(input.askNote !== undefined ? { habit_ask_note: input.askNote } : {}),
    ...(input.target !== undefined ? { habit_target: !avoid && input.target ? Math.min(31, Math.max(1, Math.floor(input.target.count))) : 0, habit_period: !avoid ? (input.target?.period ?? '') : '' } : {}),
    ...(input.amount !== undefined ? {
      habit_amount: !avoid && input.amount && input.amount.goal > 0 ? input.amount.goal : 0,
      habit_unit: !avoid ? (input.amount?.unit.trim() ?? '') : '', habit_step: !avoid && input.amount && input.amount.step > 0 ? input.amount.step : 1,
      habit_ask: !avoid && !!input.amount?.ask,
    } : {}),
  }
}

/**
 * Make it a habit (D9): the task keeps its calendar rule, or gets the form's; the flag,
 * tiny version, anchor and part of the day in the same batch. Null for an invalid
 * rule, or a completion-relative one for an avoidance habit (habitRuleProblem).
 */
export function planMakeHabit(task: Task, input: HabitInput, today: string, reminders: readonly Reminder[] = [], now = Date.now()): Change[] | null {
  if (habitRuleProblem(input.rule, input.mode === 'avoid')) return null
  const p = parseRule(input.rule)
  if (!p.ok) return null
  const patch: Record<string, unknown> = { ...habitPatch(input), title: input.title.trim() || task.title }
  // A repeating task without a due date gets its first date too (habits-polish D2):
  // without one a habit has no current occurrence, no check button and no numbers.
  const due = task.due ?? { date: firstOccurrence(p.rule, today) }
  if (!task.due) patch.due = due
  if (task.recurrence !== p.canonical) patch.recurrence = compatibleRule(p.canonical, due.date)
  if (input.remindAt === undefined && input.remindAlso === undefined) return [{ entity: 'task', entityId: task.id, patch }]
  const own = reminders.filter((r) => r.task_id === task.id)
  const remind = input.remindAt === undefined ? { due: undefined, changes: [] as Change[] } : planRemind(task.id, due, input.remindAt, own, now)
  if (remind.due) patch.due = remind.due
  // The later times follow the (new) due time; none without Remind me (#2459).
  const timed = remind.due ?? due
  const also = input.remindAlso !== undefined && input.remindAt !== null ? planRemindAlso(task.id, timed, input.remindAlso, own, now) : []
  return [{ entity: 'task', entityId: task.id, patch }, ...remind.changes, ...also]
}

/** The rule the form proposes for a task (D9): its own rule (a completion-relative one is then refused), else `every day`. */
export function proposedRule(task: Pick<Task, 'recurrence'> | null | undefined): string {
  return task?.recurrence || 'every day'
}

// ---- the actions (one batch, one Undo) ----

async function apply(changes: Change[], label: string) {
  await getDeviceId()
  const proposed: ProposedChange[] = []
  for (const c of changes) {
    const local = await tableOf(c.entity).get(c.entityId)
    proposed.push({ entity: c.entity, entityId: c.entityId, patch: c.patch, ...(local ? {} : { create: true }) })
  }
  const entry = await applyBatch(proposed, { source: 'action', label })
  return entry ? { entry, label } : null
}

/** Whether the habit's check button asks how much to add (habit-ask-amount D1): an amount habit with `habit_ask`. */
export async function asksAmount(seriesId: string): Promise<boolean> {
  const series = await db.tasks.get(seriesId)
  return !!series?.habit_ask && habitGoal(series) > 0
}

/** Whether a check-in of the habit opens "How did it go?" (habit-note-ask D1): only one that asks. */
export async function asksNote(seriesId: string): Promise<boolean> {
  const series = await db.tasks.get(seriesId)
  return !!series?.habit_ask_note
}

/**
 * Check in the current occurrence (D5): completes it exactly as completing the task does; `tiny` logs the tiny version.
 * An amount habit adds its step to today instead (habit-targets D2), checking in once the amount is reached.
 * An avoidance habit never checks in or moves its anchor date (slips are logged via setPastDay).
 */
export async function checkIn(seriesId: string, tiny = false, opts: { now?: number; today?: string } = {}): Promise<OccurrenceResult | null> {
  const series = await db.tasks.get(seriesId)
  if (series && isAvoidHabit(series)) return null
  if (series && habitGoal(series)) {
    const r = await changeAmount(seriesId, { add: habitStep(series) }, opts)
    return r ? { ...r, recordId: null } : null
  }
  const today = opts.today ?? logicalToday()
  const rows = await lineageRows(seriesId)
  // A target habit's series moves past dates that only hold records, so it can stand on
  // another day than today (#2648): the check-in then records today and leaves the series.
  if (series && habitTarget(series) && series.due && series.due.date !== today) {
    const changes = planPastDay(series, rows, today, tiny ? 'tiny' : 'done', opts.now ?? Date.now(), today)
    const r = changes && await apply(changes, t('Checked in'))
    return r ? { ...r, recordId: changes[0].entityId } : null
  }
  // A check-in answers today, or the next occurrence early on a day the habit is not
  // due: never a later one, so repeated taps cannot walk the series ahead (#3177).
  if (series && !habitTarget(series) && answeredAhead(series, rows, today)) return null
  // An overdue habit's check-in is for today (#2798).
  const overdue = series && isOverdueToday(series, today) ? planOverdueCheckIn(series, rows, tiny, opts.now ?? Date.now(), today) : null
  if (overdue) {
    const r = await apply(overdue, t('Checked in'))
    return r ? { ...r, recordId: overdue[0].entityId } : null
  }
  return actOnOccurrenceUndoable(seriesId, null, { kind: 'complete', ...(tiny ? { tiny: true } : {}) }, opts)
}

export { isOverdueToday, planOverdueCheckIn } from './habitLog'

/** Add to, subtract from or set a day's amount (habit-targets D2) with an Undo offer. */
export async function changeAmount(seriesId: string, how: AmountChange, opts: { now?: number; today?: string; date?: string } = {}) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const today = opts.today ?? logicalToday()
  const rows = await lineageRows(seriesId)
  const ids = lineageOf(series, rows).map((p) => p.task.id)
  const tallies = await db.habitTallies.where('series_id').anyOf(ids).toArray()
  const plan = planAmount(series, rows, tallies, opts.date ?? today, how, await getDeviceId(), opts.now ?? Date.now(), today)
  if (!plan) return null
  const unit = series.habit_unit ?? ''
  return apply(plan.changes, unit ? t('{amount} of {goal} {unit}', { amount: plan.amount, goal: plan.goal, unit }) : t('{amount} of {goal}', { amount: plan.amount, goal: plan.goal }))
}

/** Set a past day (D6) or an avoidance habit's day with an Undo offer. */
export async function setPastDay(seriesId: string, date: string, choice: DayChoice, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const changes = planSetDay(series, await lineageRows(seriesId), date, choice, now, today)
  const label = choice === 'clear'
    ? (isAvoidHabit(series) ? t('Slip cleared') : t('Day cleared'))
    : choice === 'slipped'
      ? t('Slip logged')
      : t('Day changed')
  const r = changes ? await apply(changes, label) : null
  return r ? { ...r, recordId: choice === 'clear' ? null : changes![0].entityId } : null
}

/**
 * Write a day's note on its record (habit-notes D2), in its own batch so Undo takes
 * back the note and keeps the check-in. Null when the record is gone (undone).
 */
export async function setDayNote(recordId: string, text: string) {
  const record = await db.tasks.get(recordId)
  if (!record || record.deleted_at) return null
  const note = text.trim()
  if (note === (record.description ?? '').trim()) return null
  return apply([{ entity: 'task', entityId: recordId, patch: { description: note } }], note ? t('Note saved') : t('Note removed'))
}

/** Graduate a habit (D7) with an Undo offer. */
export async function graduate(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  const changes = series ? planGraduate(series, now, today) : null
  return changes ? apply(changes, t('Habit graduated')) : null
}

/** Resume a graduated habit (D7) with an Undo offer. */
export async function resume(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const reminders = await db.reminders.where('task_id').equals(seriesId).toArray()
  const plan = planResume(series, await lineageRows(seriesId), now, today, reminders.filter((r) => !r.deleted_at))
  return plan ? apply(plan.changes, t('Habit resumed')) : null
}

/** Create a habit from the form (D9): one task, one batch, one Undo. */
export async function createHabit(input: HabitInput) {
  if (habitRuleProblem(input.rule, input.mode === 'avoid')) return null
  const planned = await planTask({ title: input.title, recurrence: input.rule, project_id: input.projectId ?? null })
  const patch: Record<string, unknown> = { ...planned.change.patch, ...habitPatch(input) }
  const extra: Change[] = []
  if (input.remindAt) {
    const due = (patch.due as Due | null | undefined) ?? { date: firstOccurrence(input.rule, logicalToday()) }
    const remind = planRemind(planned.id, due, input.remindAt, [], Date.now())
    patch.due = remind.due
    extra.push(...remind.changes, ...planRemindAlso(planned.id, remind.due ?? due, input.remindAlso ?? [], [], Date.now()))
  }
  const r = await apply([{ entity: 'task', entityId: planned.id, patch }, ...extra], t('Habit created'))
  return r ? { ...r, id: planned.id } : null
}

/** Make an existing task a habit (D9), or save an edited habit (habits-polish D4), with an Undo offer. */
export async function makeHabit(taskId: string, input: HabitInput, today = logicalToday()) {
  const task = await db.tasks.get(taskId)
  const reminders = input.remindAt !== undefined || input.remindAlso !== undefined ? await db.reminders.where('task_id').equals(taskId).toArray() : []
  const changes = task ? planMakeHabit(task, input, today, reminders) : null
  return changes ? apply(changes, task?.habit ? t('Habit saved') : t('Habit created')) : null
}

/** Take back today's check-in (habits-complete D4) with an Undo offer. */
export async function uncheckToday(seriesId: string, now = Date.now(), today = logicalToday()) {
  const series = await db.tasks.get(seriesId)
  if (!series) return null
  const changes = planUncheck(series, await lineageRows(seriesId), today, now)
  return changes ? apply(changes, t('Check-in taken back')) : null
}

/**
 * Not today (#3816): a habit with a weekly or monthly target leaves Today until its next
 * scheduled day after today, nothing counted: no record is written, only the series' date
 * moves, so the target, the period's check-ins, the streak and strength stay as they are.
 * Null when the habit has no target or is not offered today.
 */
export async function notToday(seriesId: string, opts: { today?: string } = {}) {
  const series = await db.tasks.get(seriesId)
  const today = opts.today ?? logicalToday()
  if (!series?.due || !series.recurrence || !habitTarget(series) || series.due.date > today) return null
  const rule = parseRule(series.recurrence)
  if (!rule.ok) return null
  const tomorrow = addDaysISO(today, 1)
  const next = firstOccurrence(rule.rule, tomorrow)
  const label = next === tomorrow ? t('Not today: back tomorrow') : t('Not today: back {date}', { date: formatDate(next, 'long') })
  return apply([{ entity: 'task', entityId: seriesId, patch: { due: { ...series.due, date: next } } }], label)
}

/** Skip today (habits-complete D5): the current occurrence skipped as a repeating task's Skip does, with an Undo offer. For an avoidance habit, writes today's skipped record without moving the series. */
export async function skipToday(seriesId: string, opts: { now?: number; today?: string } = {}) {
  const series = await db.tasks.get(seriesId)
  if (series && isAvoidHabit(series)) {
    const today = opts.today ?? logicalToday()
    const changes = planPastDay(series, await lineageRows(seriesId), today, 'skipped', opts.now ?? Date.now(), today)
    return changes ? apply(changes, t('Day skipped')) : null
  }
  return actOnOccurrenceUndoable(seriesId, null, { kind: 'skip' }, opts)
}
