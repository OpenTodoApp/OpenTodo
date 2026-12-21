// The reviews (OpenSpec changes `stats-and-review` D3, D4 and `open-loops-method`
// D4, D5, D6): the weekly review's seven steps in three phases, derived from the
// local rows with the definitions of lib/stats.ts and lib/method/rules.ts; the
// project walk's queue; the Daily check's focus and the Monthly look's areas;
// and the synced personal `review` row and per-project review stamps that record
// them. Pure apart from the writers at the end, each one op set.
import { toProposed } from './bulk'
import { projectFlowOf } from './flow'
import { addDaysISO, currentDayStart, daysBetweenISO, logicalDay } from './dates'
import { mutate, type Change } from './ops'
import { canEditProject, roleOf } from './sharing'
import { countedTasks, overdueOf, type StatsInput } from './stats'
import { applyBatch } from './undo'
import { db, type AssistantUndo } from './db'
import { MethodRules, waitingTasks, type MethodInput, type NextChoice } from './method/rules'
import { qualifies } from './triage'
import type { Membership, Project, Review, Task } from './types'
import { isSomeday } from './views'
import { inMaintenance, reviewEveryOf, reviewIsDue, type ReviewEvery } from './reviewCadence'
import { t, msg, translatedMap } from './i18n'

export const REVIEW_ID = 'me'
const DAY_MS = 86_400_000
/** A review is due when the last one is more than seven days old, or there was none. */
export const REVIEW_INTERVAL_MS = 7 * DAY_MS
/** The Monthly look is due after thirty days. */
export const MONTHLY_INTERVAL_MS = 30 * DAY_MS
/** Today's focus holds at most this many tasks. */
export const FOCUS_MAX = 3

export type StepId = 'clear' | 'sweep' | 'notes' | 'back' | 'waiting' | 'projects' | 'ahead' | 'someday'
export const STEP_IDS: readonly StepId[] = ['clear', 'sweep', 'notes', 'back', 'waiting', 'projects', 'ahead', 'someday']
export const STEP_TITLES = translatedMap<StepId>({
  clear: msg('Inbox'), sweep: msg('Mind sweep'), notes: msg('Notes'), back: msg('Look back'), waiting: msg('Waiting'), projects: msg('Projects'), ahead: msg('Look ahead'), someday: msg('Someday'),
})
export type PhaseId = 'clear' | 'current' | 'creative'
export const PHASE_OF: Readonly<Record<StepId, PhaseId>> = { clear: 'clear', sweep: 'clear', notes: 'clear', back: 'current', waiting: 'current', projects: 'current', ahead: 'current', someday: 'creative' }
export const PHASE_TITLES = translatedMap<PhaseId>({ clear: msg('Get clear'), current: msg('Get current'), creative: msg('Get creative') })

/** Trigger prompts of the Mind sweep: fixed copy, no data of their own. */
export const SWEEP_PROMPTS = [
  msg('Calls to return'), msg('Messages to answer'), msg('Promises to someone'), msg('Things at home to fix'), msg('Errands and shopping'),
  msg('Money, bills and paperwork'), msg('Work in progress'), msg('People to see or thank'), msg('Health and appointments'), msg('Ideas you keep coming back to'),
] as const

/** One project of the walk, with what its card shows. */
export interface WalkProject {
  project: Project
  nextAction: Task | null
  /** Open tasks that may be chosen as its next action (choose-next-action). */
  choices: NextChoice[]
  waiting: number
  deferred: number
  stalled: boolean
  /** Without a next action (method-views). */
  needsNext: boolean
  /** When this user last marked it reviewed; 0 = never. */
  reviewedAt: number
  /** The user may archive it (owner or admin of a shared project, always for their own). */
  canArchive: boolean
  /** This user's review interval for it (project-review-cadence). */
  every: ReviewEvery
  /** Due for review for this user (weekly-review "Review interval per project"). */
  due: boolean
  /** In maintenance (project-organization "Maintenance status"). */
  maintenance: boolean
}

export interface ReviewSteps {
  /** Open top-level Inbox tasks, in Inbox order. */
  inbox: Task[]
  /** Completed this week (the count Look back shows). */
  completedThisWeek: number
  overdue: Task[]
  waiting: Task[]
  /** Working projects due for review, least recently reviewed first. */
  walk: WalkProject[]
  /** Working projects not due yet or paused, in the same order ("Review them too"). */
  notDue: WalkProject[]
  /** Open tasks due today and in the next six days, by due date. */
  ahead: Task[]
  /** Someday tasks, oldest first. */
  someday: Task[]
  done: Record<StepId, boolean>
  /** What is left per step (always-done steps have nothing to finish). */
  left: Record<StepId, number>
}

export interface ReviewInput extends MethodInput {
  /** Completions this week, from lib/stats.ts `compute` with the current week. */
  completedThisWeek: number
  /** The user's review stamp per project id (project_prefs.reviewed_at). */
  reviewedAt: ReadonlyMap<string, number>
  /** The user's stored review interval per project id (project_prefs.review_every); missing reads as weekly. */
  reviewEvery?: ReadonlyMap<string, string>
  now: number
  /** Notes Resurface would bring back, past today's few (notes-resurface D7); 0 while it is off. */
  notesDue?: number
  /** The day start in minutes (day-boundary), for the logical day of a stamp; the device's by default. */
  dayStart?: number
}

/** Every working project as a walk card, never reviewed first, then the oldest stamp, then sidebar order; due or not. */
export function walkCandidates(input: ReviewInput, rules = new MethodRules(input)): WalkProject[] {
  const memberships = input.memberships as Map<string, Membership>
  const dayStart = input.dayStart ?? currentDayStart()
  return rules.working.map((project) => {
    const reviewedAt = input.reviewedAt.get(project.id) ?? 0
    const every = reviewEveryOf(input.reviewEvery?.get(project.id))
    return {
      project,
      nextAction: rules.nextActionOf(project.id),
      choices: rules.nextActionChoices(project.id),
      waiting: rules.waitingIn(project.id).length,
      deferred: rules.deferredIn(project.id).length,
      stalled: rules.stalled(project.id, input.now),
      needsNext: rules.needsNextAction(project.id),
      reviewedAt,
      canArchive: canEditProject(roleOf(project.id, memberships)),
      every,
      due: reviewIsDue(reviewedAt, every, input.today, dayStart),
      maintenance: inMaintenance(project),
    }
  }).sort((a, b) => a.reviewedAt - b.reviewedAt || a.project.position - b.project.position || a.project.name.localeCompare(b.project.name))
}

/** Reviewed in the walk: stamped and not due again yet under its interval. */
export const freshlyReviewed = (w: Pick<WalkProject, 'reviewedAt' | 'due'>): boolean => w.reviewedAt > 0 && !w.due

export function reviewSteps(input: ReviewInput): ReviewSteps {
  const shared = new Set((input.memberships as Map<string, Membership>).keys())
  const statsInput: StatsInput = { tasks: input.tasks, projects: input.projects, shared, me: input.me, today: input.today }
  // Habit series are never review task rows (habit-weekly-review): they have their own Habits section.
  const counted = countedTasks(statsInput).filter((t) => !t.habit)
  const inbox = counted.filter(qualifies).sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1))
  const overdue = overdueOf(counted, input.projects, input.today)
  const until = addDaysISO(input.today, 6)
  const archived = new Set(input.projects.filter((p) => p.archived || p.deleted_at).map((p) => p.id))
  const ahead = counted
    .filter((task) => task.completed_at === null && task.due && task.due.date >= input.today && task.due.date <= until && !(task.project_id && archived.has(task.project_id)))
    .sort((a, b) => (a.due!.date < b.due!.date ? -1 : a.due!.date > b.due!.date ? 1 : a.priority - b.priority))
  const someday = input.tasks
    .filter((task) => !task.deleted_at && !task.completed_at && !task.habit && isSomeday(task) && !(task.project_id && archived.has(task.project_id)))
    .sort((a, b) => a.created_at - b.created_at)
  const all = walkCandidates(input)
  const walk = all.filter((w) => w.due)
  const notDue = all.filter((w) => !w.due)
  // Done when nothing is due and nothing is without a next action (a paused project is out of the walk entirely).
  const projectsLeft = all.filter((w) => w.due || (w.needsNext && w.every !== 'paused')).length
  const left: Record<StepId, number> = { clear: inbox.length, sweep: 0, notes: input.notesDue ?? 0, back: overdue.length, waiting: 0, projects: projectsLeft, ahead: 0, someday: 0 }
  const done = Object.fromEntries(STEP_IDS.map((s) => [s, left[s] === 0])) as Record<StepId, boolean>
  return { inbox, completedThisWeek: input.completedThisWeek, overdue, waiting: waitingTasks(input), walk, notDue, ahead, someday, done, left }
}

/** The step the screen opens on: the first that is not done, else Look ahead. */
export function firstUnfinished(done: Record<StepId, boolean>): StepId {
  return STEP_IDS.find((s) => !done[s]) ?? 'ahead'
}

/** Whether the weekly review is due: never finished, or more than seven days ago. */
export function reviewDue(completedAt: number | null | undefined, now = Date.now()): boolean {
  return !completedAt || now - completedAt > REVIEW_INTERVAL_MS
}

/** Whether the Monthly look is due: never finished, or more than thirty days ago. */
export function monthlyDue(monthlyAt: number | null | undefined, now = Date.now()): boolean {
  return !monthlyAt || now - monthlyAt > MONTHLY_INTERVAL_MS
}

/** When the last review was, in words: "today", "yesterday", "9 days ago" or "never". */
export function reviewAgo(completedAt: number | null | undefined, now = Date.now()): string {
  if (!completedAt) return t('never')
  // Logical days (day-boundary D4): a review finished at 01:00 before a 04:00 day start was "yesterday's".
  const dayStart = currentDayStart()
  const days = Math.max(0, daysBetweenISO(logicalDay(completedAt, dayStart), logicalDay(now, dayStart)))
  return days === 0 ? t('today') : days === 1 ? t('yesterday') : t('{n} days ago', { n: days })
}

/** Today's focus as stored: the ids chosen on `today`, or none when it was chosen on another day. */
export function storedFocus(review: Pick<Review, 'focus' | 'focus_date'> | null | undefined, today: string): string[] {
  if (!review || review.focus_date !== today) return []
  return review.focus.split(',').map((s) => s.trim()).filter(Boolean)
}

/** The repeating tasks done on `today`: series whose occurrence was completed, checked in or skipped that day (#3192). */
export function repeatsDoneOn(tasks: Iterable<Task>, today: string, dayStart: number = currentDayStart()): Set<string> {
  const out = new Set<string>()
  for (const x of tasks) if (x.series_id && x.completed_at && !x.deleted_at && logicalDay(x.completed_at, dayStart) === today) out.add(x.series_id)
  return out
}

/** Whether a focused task still asks for today: live, open, and not a repeating task or habit already done today. */
export function focusOpen(x: Task | undefined, doneToday: ReadonlySet<string>): x is Task {
  return !!x && !x.deleted_at && !x.completed_at && !doneToday.has(x.id)
}

/** Today's focus as shown: the stored ids that still ask for today (`focusOpen`), in the stored order. */
export function focusTasks(review: Pick<Review, 'focus' | 'focus_date'> | null | undefined, today: string, tasks: readonly Task[], byId?: ReadonlyMap<string, Task>): Task[] {
  const ids = storedFocus(review, today)
  if (!ids.length) return []
  const index = byId ?? new Map(tasks.map((x) => [x.id, x]))
  const done = repeatsDoneOn(tasks, today)
  return ids.map((id) => index.get(id)).filter((x): x is Task => focusOpen(x, done))
}

/** An area of the Monthly look: a top-level project holding sub-projects, and those of them that need attention. */
export interface Area {
  project: Project
  children: Project[]
  attention: WalkProject[]
}

/** Areas (open-loops-method "Monthly look"): live top-level projects with live child projects, and top-level projects whose flow is Area (project-flow-modes), in sidebar order. */
export function areasOf(input: ReviewInput): Area[] {
  const walk = new Map(walkCandidates(input).map((w) => [w.project.id, w]))
  const live = input.projects.filter((p) => !p.deleted_at && !p.archived)
  return live.filter((p) => !p.parent_id).sort((a, b) => a.position - b.position).flatMap((project) => {
    const children = live.filter((c) => c.parent_id === project.id).sort((a, b) => a.position - b.position)
    if (!children.length && projectFlowOf(project) !== 'area') return []
    const attention = children.map((c) => walk.get(c.id)).filter((w): w is WalkProject => !!w && (w.needsNext || w.stalled))
    return [{ project, children, attention }]
  })
}

/** Records a finished weekly review through the op log (offline-safe; the latest finish wins on every device). */
export function finishReview(now = Date.now()): Promise<void> {
  return mutate('review', REVIEW_ID, { completed_at: now })
}

/** Records a finished Monthly look. */
export function finishMonthlyLook(now = Date.now()): Promise<void> {
  return mutate('review', REVIEW_ID, { monthly_at: now })
}

/** Marks a project reviewed by this user (project_prefs.reviewed_at, personal even for a shared project). */
export function markProjectReviewed(projectId: string, now = Date.now()): Promise<void> {
  return mutate('project_prefs', projectId, { reviewed_at: now })
}

/** How many of the not-due projects are paused, for the end of the walk. */
export function pausedCount(notDue: readonly Pick<WalkProject, 'every'>[]): number {
  return notDue.filter((w) => w.every === 'paused').length
}

// ---- Close the day (OpenSpec changes close-the-day, close-the-day-v2 and close-the-day-redesign) ----
// What Today, the sidebar and Reopen need; the screen's own logic is lib/closeDay.ts, loaded with it.

/** The longest line for tomorrow, in characters. */
export const TOMORROW_NOTE_MAX = 500

type CloseStamp = Pick<Review, 'closed_at'> & Partial<Pick<Review, 'closed_day'>>

/**
 * The logical date the latest close closed (close-the-day-v2 D1): the stored
 * `closed_day`, else the logical day of `closed_at` for a close written before that
 * field existed; null when the day was never closed (or was reopened).
 */
export function closedDayOf(review: CloseStamp | null | undefined): string | null {
  if (!review?.closed_at) return null
  return /^\d{4}-\d{2}-\d{2}$/.test(review.closed_day ?? '') ? review.closed_day! : logicalDay(review.closed_at, currentDayStart())
}

/**
 * Whether the user's logical `today` is closed (weekly-review "Rhythm markers",
 * "Close the day is reachable"): derived from the stored close, so every device
 * gives the same answer for the same day.
 */
export function dayClosed(review: CloseStamp | null | undefined, today: string): boolean {
  return closedDayOf(review) === today
}

/**
 * Yesterday's line for tomorrow (weekly-review "Daily check"): the note of the latest
 * close when that close closed an earlier day; null when there is none, it is empty,
 * or the day is already closed again. Needs no write to show or to hide.
 */
export function yesterdaysNote(review: (CloseStamp & Pick<Review, 'tomorrow_note'>) | null | undefined, today: string): string | null {
  const day = closedDayOf(review)
  if (!day || day >= today) return null
  return review!.tomorrow_note?.trim() || null
}

/**
 * Records a bare close: the time, the day and the trimmed note, as one op triple
 * through the outbox. The screen closes with `closeTheDay`, which carries the
 * decisions and tomorrow's first thing in the same batch.
 * @internal
 */
export function closeDay(note: string, day: string, now = Date.now()): Promise<void> {
  return mutate('review', REVIEW_ID, { closed_at: now, closed_day: day, tomorrow_note: note.trim().slice(0, TOMORROW_NOTE_MAX) })
}

/** The focus fields as the close found them, kept in the record so Reopen and Undo put them back. */
export interface FocusBefore {
  focus_date: string
  focus: string
  focus_slots: string
}

/** One field the carry-over changed (ux-feedback-2 D1): the task, the field and its value before and after. */
export interface CarryOverItem {
  id: string
  field: string
  before: unknown
  after: unknown
}

/**
 * What the latest close changed, stored on the review row as `carry_over` so Reopen
 * works on every device. `focus` (close-the-day-redesign) is additive: a 1.0 reader
 * checks `date` and `items` only and ignores it.
 */
export interface CarryOverRecord {
  date: string
  items: CarryOverItem[]
  focus?: FocusBefore
}

/** The stored carry-over, or null when there is none or it does not parse. */
export function carryOverOf(review: Pick<Review, 'carry_over'> | null | undefined): CarryOverRecord | null {
  if (!review?.carry_over) return null
  try {
    const r = JSON.parse(review.carry_over) as CarryOverRecord
    if (typeof r?.date !== 'string' || !Array.isArray(r.items)) return null
    const f = r.focus
    const focus = f && typeof f.focus_date === 'string' && typeof f.focus === 'string' ? { focus_date: f.focus_date, focus: f.focus, focus_slots: typeof f.focus_slots === 'string' ? f.focus_slots : '' } : undefined
    return { date: r.date, items: r.items, ...(focus ? { focus } : {}) }
  } catch {
    return null
  }
}

/** The stamp of the latest close as stored now (Close the day checks whether its Undo put the day back). */
export async function closedAtNow(): Promise<number> {
  return (await db.review.get(REVIEW_ID))?.closed_at ?? 0
}

/** Whether "Reopen the day" is offered: the user's logical `today` is closed. */
export function canReopenDay(review: CloseStamp | null | undefined, today: string): boolean {
  return dayClosed(review, today)
}

export interface ReopenResult {
  entry: AssistantUndo | null
  label: string
  /** Tasks put back. */
  restored: number
  /** Titles of tasks left alone because they changed after the close. */
  skipped: string[]
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Reopens a day closed today (weekly-review "Reopen the day", ux-feedback-2 D1):
 * ONE undoable batch writes each recorded field back to its value before the
 * carry-over where the task still holds the value the carry-over wrote (others
 * are left alone and named), puts the focus back from the record unless a focus was
 * chosen for that day since, clears `closed_at` and `closed_day`, empties
 * `carry_over`, and keeps the line for tomorrow. A record from another day restores
 * only the stamp.
 */
export async function reopenDay(today: string): Promise<ReopenResult> {
  const review = await db.review.get(REVIEW_ID)
  if (!canReopenDay(review, today)) return { entry: null, label: '', restored: 0, skipped: [] }
  const record = carryOverOf(review)
  const changes: Change[] = []
  const skipped: string[] = []
  const ofToday = !!record && record.date === today
  if (ofToday) {
    const byTask = new Map<string, CarryOverItem[]>()
    for (const it of record!.items) byTask.set(it.id, [...(byTask.get(it.id) ?? []), it])
    for (const [id, items] of byTask) {
      const task = await db.tasks.get(id)
      if (!task || task.deleted_at) continue
      const row = task as unknown as Record<string, unknown>
      if (items.some((it) => !same(row[it.field], it.after))) {
        skipped.push(task.title)
        continue
      }
      changes.push({ entity: 'task', entityId: id, patch: Object.fromEntries(items.map((it) => [it.field, it.before])) })
    }
  }
  const restored = changes.length
  const label = restored
    ? t('{n, plural, one {Day reopened, # task back in Today} other {Day reopened, # tasks back in Today}}', { n: restored })
    : t('Day reopened')
  const proposed = await toProposed(changes)
  const focus = ofToday && record!.focus && review?.focus_date !== today ? record!.focus : null
  const patch: Record<string, unknown> = { ...(focus ?? {}), closed_at: 0, closed_day: '', carry_over: '' }
  const base: Record<string, unknown> = { focus_date: review?.focus_date ?? '', focus: review?.focus ?? '', focus_slots: review?.focus_slots ?? '', closed_at: review?.closed_at ?? 0, closed_day: review?.closed_day ?? '', carry_over: review?.carry_over ?? '' }
  proposed.push({ entity: 'review', entityId: REVIEW_ID, patch, base: Object.fromEntries(Object.keys(patch).map((f) => [f, base[f]])) })
  const entry = await applyBatch(proposed, { source: 'bulk', label })
  return { entry, label, restored, skipped }
}
