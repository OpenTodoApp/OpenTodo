// The task panel's facet lines (OpenSpec change task-panel-facets, design D1): the
// task's properties as up to five short sentences, Where, When, How, Labels and Who, each an
// ordered list of parts. The words are the list row's (describeDue, the deadline
// countdown, formatMinutes), expanded where the panel has room, so the row and the
// panel tell the same story. Pure: everything the words need comes in `ctx`.
import { daysBetweenISO, describeDeadline, describeDue, formatDate, formatInstant, formatTime, hhmmOfMinutes, logicalToday, type ResolvedDateTime } from './dates'
import { formatMinutes } from './duration'
import { t } from './i18n'
import { ruleWords } from './recurrenceWords'
import type { Due, Label, Task } from './types'
import { isNoPriority, priorityShort } from './priority'
import { dayPartOf, dayPartWord } from './dayParts'
import { energyName, energyOf } from './energy'
import { formatSpan, spanOf } from './span'
import { sectorLabel } from './sectorNames'
import { startClock } from './startClock'

export type FacetId = 'where' | 'when' | 'how' | 'labels' | 'who'

/** The When popover's segments a part opens on. */
export type WhenSegmentId = 'due' | 'start' | 'sector' | 'deadline' | 'repeat' | 'reminders'

export type PartTone = 'overdue' | 'today' | 'soon' | 'later' | 'warning'

export interface FacetPart {
  /** The property it shows and edits (`data-part`): also the editing id. */
  id: string
  text: string
  tone?: PartTone
  /** For When parts: the segment of the popover it opens. */
  segment?: WhenSegmentId
  /** A placeholder for a property revealed by the Add menu without a value yet. */
  empty?: boolean
  /** Labels render as chips on their own line (task-panel-timeline D5). */
  labels?: Label[]
  /** Read as text, never a control (an origin without a link). */
  fixed?: boolean
  /** A tooltip (the origin's stored title). */
  tip?: string
  /** The separator before this part: a chevron between a project and its section, a middle dot otherwise. */
  sep?: 'chevron'
}

export interface FacetContext {
  /** The due as displayed (the viewer's zone), or null. */
  local: Due | null
  /** The city a timed due is fixed to, when it is zoned; null when floating. */
  zoneCity?: string | null
  projectName: string
  projectArchived?: boolean
  sectionName?: string | null
  parentTitle?: string | null
  /** The origin's short text, when the task has one, its stored title and whether it links somewhere. */
  originText?: string | null
  originTitle?: string | null
  originLinked?: boolean
  /** Where the task happens, as one line (task-locations), when it has a location. */
  locationText?: string | null
  labels: Label[]
  reminders: number
  blockerTitles: string[]
  blocks: number
  assigneeName?: string | null
  /** The task's tracked time in words ("35m tracked"), while time tracking is on and there is time (task-panel-timeline D5). */
  trackedText?: string | null
  /** The tracked time is over the estimate: its part takes the danger tone (time-tracking "Tracked time over the estimate"). */
  trackedOver?: boolean
  /** A desk request's status in words and its requester (desk-forms D2), or null. */
  requestStatus?: string | null
  requesterName?: string | null
  /** Optional properties the Add menu revealed without a value yet. */
  revealed?: ReadonlySet<string>
  today?: string
  dateTime?: ResolvedDateTime
}

export interface Facets { where: FacetPart[]; when: FacetPart[]; how: FacetPart[]; labels: FacetPart[]; who: FacetPart[] }

/** "deadline Sun, Oct 25 · 9 days", "deadline today", "deadline Oct 18 · 3 days over". */
function deadlineText(deadline: string, ctx: FacetContext, today: string): string {
  const days = daysBetweenISO(today, deadline)
  if (days === 0) return t('deadline today')
  const when = formatDate(deadline, 'long', ctx.dateTime, today)
  const count = days > 0 ? t('{n, plural, one {# day} other {# days}}', { n: days }) : t('{n, plural, one {# day over} other {# days over}}', { n: -days })
  return t('deadline {date}, {count}', { date: when, count })
}

/** The end of a block starting at `time` (HH:MM) and lasting `minutes`, kept on its day as the calendar draws it (23:59 at the latest). */
export function blockEnd(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number)
  return hhmmOfMinutes(Math.min(h * 60 + m + minutes, 24 * 60 - 1))
}

/** Builds the facet lines of a task. */
export function facetsOf(task: Task, ctx: FacetContext): Facets {
  const today = ctx.today ?? logicalToday()
  const revealed = ctx.revealed ?? new Set<string>()
  const date = (iso: string) => formatDate(iso, 'long', ctx.dateTime, today)

  // Where: project › section, the parent, the origin.
  const where: FacetPart[] = [{ id: 'project', text: ctx.projectArchived ? `${ctx.projectName} ${t('(archived)')}` : ctx.projectName }]
  if (ctx.sectionName) where.push({ id: 'section', text: ctx.sectionName, sep: 'chevron' })
  else if (revealed.has('section') || task.completed_at) where.push({ id: 'section', text: t('No section'), empty: true, sep: 'chevron' })
  if (ctx.parentTitle != null) where.push({ id: 'parent', text: t('under {title}', { title: ctx.parentTitle || t('Untitled') }) })
  else if (revealed.has('parent')) where.push({ id: 'parent', text: t('No parent'), empty: true })
  if (ctx.originText) where.push({ id: 'origin', text: ctx.originText, tip: ctx.originTitle || undefined, fixed: !ctx.originLinked })
  if (ctx.locationText) where.push({ id: 'location', text: ctx.locationText })
  else if (revealed.has('location')) where.push({ id: 'location', text: t('Location'), empty: true })

  // When: do on (with evening and the zone), repeat, deadline, start, reminders.
  const when: FacetPart[] = []
  const due = describeDue(ctx.local, today, undefined, ctx.dateTime)
  const span = spanOf(task)
  if (due) {
    // A timed due with an estimate is the block the calendar draws: show where it ends too (GitHub issue 356).
    const label = ctx.local?.time && task.estimate_minutes ? `${due.label}–${formatTime(blockEnd(ctx.local.time, task.estimate_minutes), ctx.dateTime)}` : due.label
    // A span reads its range, "3–5 Nov", and its start is not repeated (multi-day-tasks D2).
    const text = span ? (ctx.local?.time ? `${formatSpan(span)} ${t('until {time}', { time: formatTime(ctx.local.time, ctx.dateTime) })}` : formatSpan(span)) : label
    when.push({ id: 'due', text: ctx.zoneCity ? `${text} ${ctx.zoneCity}` : text, tone: due.tone, segment: 'due' })
  }
  // The time sector (time-sectors D2, D4): in the date's place without a do-on date;
  // beside one, read as ignored while dated so it can be cleared.
  const sector = sectorLabel(task.sector, today, ctx.dateTime)
  if (sector && !due) when.push({ id: 'sector', text: sector.text, segment: 'sector' })
  else if (sector) when.push({ id: 'sector', text: t('Sector: {name} (ignored while dated)', { name: sector.text }), segment: 'sector' })
  // The part of the day (day-parts): evening, morning or afternoon, in the evening's slot.
  const part = dayPartWord(dayPartOf(task))
  if (part) when.push({ id: 'evening', text: part, segment: 'due' })
  if (task.recurrence) when.push({ id: 'repeat', text: ruleWords(task.recurrence, true), segment: 'repeat' })
  else if (revealed.has('repeat')) when.push({ id: 'repeat', text: t('Repeat'), segment: 'repeat', empty: true })
  if (task.deadline) {
    const tone = describeDeadline(task.deadline, today, ctx.local?.date ?? null)?.tone
    when.push({ id: 'deadline', text: deadlineText(task.deadline, ctx, today), tone: tone === 'overdue' ? 'overdue' : tone === 'soon' ? 'warning' : undefined, segment: 'deadline' })
  } else if (revealed.has('deadline')) when.push({ id: 'deadline', text: t('Deadline'), segment: 'deadline', empty: true })
  if (task.start === 'someday') when.push({ id: 'when', text: t('Someday'), segment: 'start' })
  else if (task.start && !span) {
    // A start time (start-time D3) follows the date.
    const time = task.start_time ?? null
    const at = time ? `${date(task.start)} ${formatTime(time, ctx.dateTime)}` : date(task.start)
    const ahead = task.start > today || (!!time && task.start === today && `${task.start}T${time}` > startClock())
    when.push({ id: 'when', text: ahead ? t('from {date}', { date: at }) : t('since {date}', { date: at }), segment: 'start' })
  }
  else if (revealed.has('when')) when.push({ id: 'when', text: t('Start'), segment: 'start', empty: true })
  if (ctx.reminders > 0) when.push({ id: 'reminders', text: t('{reminders, plural, one {# reminder} other {# reminders}}', { reminders: ctx.reminders }), segment: 'reminders' })
  else if (revealed.has('reminders')) when.push({ id: 'reminders', text: t('Reminder'), segment: 'reminders', empty: true })
  // Nothing set: one part that reads so, and opens Do on.
  if (!due && !when.some((p) => p.id !== 'evening')) when.unshift({ id: 'due', text: t('Not scheduled'), segment: 'due', empty: true })
  else if (!due && !sector) when.unshift({ id: 'due', text: t('No date'), segment: 'due', empty: true })
  // When a completed task was completed, last; it opens its own editor (completed-at-edit).
  if (task.completed_at) when.push({ id: 'completed', text: t('completed {when}', { when: formatInstant(task.completed_at, 'long', ctx.dateTime) }) })

  // How: priority, estimate, energy (task-energy), tracked time.
  // No priority (level 4, unnamed) is the faint placeholder the other unset parts use (priority-none).
  const how: FacetPart[] = [...(ctx.requestStatus ? [{ id: 'request', text: ctx.requestStatus }] : []), isNoPriority(task.priority) ? { id: 'priority', text: t('Priority'), empty: true } : { id: 'priority', text: priorityShort(task.priority) }]
  if (task.estimate_minutes !== null) how.push({ id: 'estimate', text: formatMinutes(task.estimate_minutes) })
  else if (revealed.has('estimate')) how.push({ id: 'estimate', text: t('Estimate'), empty: true })
  const energy = energyOf(task)
  if (energy) how.push({ id: 'energy', text: energyName(energy) })
  else if (revealed.has('energy')) how.push({ id: 'energy', text: t('Energy'), empty: true })
  if (ctx.trackedText) how.push({ id: 'tracked', text: ctx.trackedText, ...(ctx.trackedOver ? { tone: 'overdue' as const } : {}) })
  // Labels: their own line, the chips alone (task-panel-timeline D5).
  const labels: FacetPart[] = ctx.labels.length ? [{ id: 'labels', text: ctx.labels.map((l) => l.name).join(', '), labels: ctx.labels }]
    : revealed.has('labels') ? [{ id: 'labels', text: t('Labels'), empty: true }] : []

  // Who: assignee, blocked by, blocks; the line is shown only when it has a part.
  const who: FacetPart[] = []
  if (ctx.requesterName) who.push({ id: 'requester', text: ctx.requesterName, fixed: true })
  if (ctx.assigneeName) who.push({ id: 'assignee', text: ctx.assigneeName })
  else if (revealed.has('assignee') || task.completed_at) who.push({ id: 'assignee', text: t('Unassigned'), empty: true })
  if (ctx.blockerTitles.length) {
    const first = ctx.blockerTitles[0] || t('Untitled')
    who.push({ id: 'blocked-by', text: ctx.blockerTitles.length === 1 ? t('waits for {title}', { title: first }) : t('waits for {n, plural, one {# task} other {# tasks}}', { n: ctx.blockerTitles.length }) })
  } else if (revealed.has('blocked-by')) who.push({ id: 'blocked-by', text: t('Blocked by'), empty: true })
  if (ctx.blocks > 0) who.push({ id: 'blocks', text: t('blocks {n}', { n: ctx.blocks }) })

  return { where, when, how, labels, who }
}
