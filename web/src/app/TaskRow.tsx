// The task row and card (OpenSpec change ux-overhaul, task-list-presentation "One
// row anatomy", "Metadata language", "Completion feedback", "Bulk selection does
// not shift rows", "Drag feedback"; design D7). One row in every list: a fixed
// leading slot (the collapse chevron only on rows with children), one checkbox
// slot (the task's checkbox, or the selection box in its place on hover, focus or
// tick), the time column when the list has one, the title, a metadata line only when
// there is metadata, and a quiet trailing group. The board card is the same data as a card.
//
// One row language (OpenSpec change rows-v2, design D1 to D9): the row leaves out what
// the view or the group heading already says (`implied`, `omitLabel`) and colours only
// what needs attention. The time column holds the due time, else the deadline
// countdown (`timeColumn`, a fact of the whole list); the metadata line is one run of
// muted text separated by CSS middle dots; labels are the only chips (LabelChips);
// the project, the counts and the origin form the trailing group, in whose place the
// revealed actions (RowActionCluster) appear on a fine pointer.
//
// Precision rows (OpenSpec change precision-rows, design D1 to D5): a list row is one
// line from 40 rem of row width. The title leads, with the repeat mark and the counts
// beside it; the properties stand in a right-hand column of fixed cells (date, project,
// labels or deadline or sub-task progress, estimate, assignee) that drops cells from
// the end as the row narrows; the facts the column does not hold take a second line
// only when there are any. Narrower rows keep the title and one run of text under it.
// The row is its own size container (`@container/row`), so every host gets the layout
// its width allows; the rules are in index.css, "The property column".
import { plannedMinutes } from '../lib/timeBlocks'
import { isSample } from '../lib/sampleTasks'
import { hueFor, Icon, LabelChips, ProgressRing, ReadAs, ToneText, Tooltip, TruncatedText, useOverflowing, type HueName, type IconName, type Tone } from '../ui'
import { slotName, useSlotOf } from '../lib/slots'
import { useContext, memo, type ReactNode, Suspense, use, useLayoutEffect, useMemo, useRef } from 'react'
import { lazy } from '../lib/lazy'
import { RowBlockContext } from './task-list/rowBlockContext'
import { ProjectMark } from './ProjectMark'
import { WorkspaceMark } from './WorkspaceMark'
import { useTaskWorkspace } from '../lib/allWorkspaces'
import { workspaceLabel } from '../lib/workspaces'
import type { RowImplied } from '../lib/listGroups'
import { describeDeadline, describeDue, formatDate, formatTime, localDueOf, logicalToday, zoneHint, type ResolvedDateTime } from '../lib/dates'
import { formatMinutes } from '../lib/duration'
import type { Progress } from '../lib/subtasks'
import { streakLabel, type HabitStats } from '../lib/habits'
import type { Label, Project, RowProperty, Task, Workspace } from '../lib/types'
import { AssigneeChip, WaitingChip } from './AssigneePicker'
import { RowPeopleChip, useRowPeople } from './people/TaskPeople'
import { taskPeople, waitingOn } from '../lib/people'
import { rowTakesTurns } from '../lib/rotation'
import { useAttachmentCount, useCommentCount, useRowLink, useSharedProject } from './useCommentCounts'
import { notYetEncrypted, useEncryption } from '../lib/e2ee'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { prefersReducedMotion } from './motion'
import { useRowSwipe } from './task-list/RowSwipe'
import { holdForRow } from './task-list/rowHold'
import { TaskRowDrawContext } from './task-list/rowDraw'
import { dragFeedback, dropIndent, ROW_STEP_REM } from './listDrop'
import { badgeText, fieldBadges, type FieldBadge } from '../lib/fields'
import { useApplicableFields, useFieldDefs } from './useFields'
import { t } from '../lib/i18n'
import { priorityAccessibleName, priorityShort } from '../lib/priority'
import { originOf, rowOrigin } from '../lib/taskOrigin'
import { trackedLabel, trackedText } from '../lib/time'
import { useTaskTracked, useTaskTrackedWithSubtasks } from '../lib/timeEntries'
import { TrackedPair } from './TrackedPair'
import { linkOrigin, OriginChip } from './OriginChip'
import { DEADLINE_TONE, ladderTone } from './rowTone'
import { PRIORITY_RING } from '../lib/priority'
import { RowActionCluster } from './task-list/RowActionCluster'
import { useIsPanelTask } from './panel'
import { useDeadlineDates } from '../lib/deadlineDates'
import { useFullTitles } from '../lib/fullTitles'
import { rowClickMode } from '../lib/rowClickPref'
import { useAccountRowLayout, type RowLayout } from '../lib/rowLayout'
import { dayPartName, dayPartOf, dayPartWord, type DayPart } from '../lib/dayParts'
import { energyChipLabel, energyName, energyOf, type Energy } from '../lib/energy'
import { requestStatusName, requestStatusOf, type RequestStatus } from '../lib/requests'
import { sectorLabel } from '../lib/sectorNames'
import { formatSpan, spanOf } from '../lib/span'
import { usePendingDone } from '../lib/pendingDone'
import { DOUBLE_CLICK_MS, type RowClickIntent } from './rowClick'
import { WaitingOnThem } from '../lib/waitingOnThem'
import { shortAddresses } from '../lib/shortAddress'
import { startWords } from '../lib/startWords'

/** The details of an expanded row (row-expand D3), loaded on the first expand. */
const RowDetails = lazy(() => import('./task-list/RowDetails'))
// The notes preview of a board card (board-polish D6) and of a detailed row (detailed-row-notes D1): loaded with the first one shown.
const CardNotes = lazy(() => import('./CardNotes'))
// The picture cover of a board card (board-covers D5): loaded with the first board that shows covers.
const CardCover = lazy(() => import('./CardCover'))
const OneLineLabels = lazy(() => import('./OneLineLabels'))

/** The project's name; in All workspaces after its workspace's mark, read out as "Family: House" (all-workspaces D8). */
function ProjectCell({ name, workspace, named }: { name: string; workspace: Workspace | undefined; named: boolean }) {
  return (
    <span data-project="" data-workspace={workspace?.id} className="inline-flex max-w-48 min-w-0 items-center gap-1 text-meta text-muted">
      {workspace && <WorkspaceMark workspace={workspace} size={16} />}
      {workspace && named && <span className="sr-only">{workspaceLabel(workspace.name, workspace.default)}: </span>}
      <TruncatedText text={name} />
    </span>
  )
}

/** The task's workspace, its mark and name (row-workspace-chip D3): a view's opt-in Show on rows property. */
function WorkspaceChip({ workspace, rowItem = false }: { workspace: Workspace; rowItem?: boolean }) {
  const name = workspaceLabel(workspace.name, workspace.default)
  return (
    <span data-row-workspace={workspace.id} data-row-item={rowItem ? '' : undefined} className="inline-flex max-w-48 min-w-0 items-center gap-1 text-meta text-muted">
      <WorkspaceMark workspace={workspace} size={16} />
      <TruncatedText text={name} />
    </span>
  )
}

function RowLineLabels({ labels, omit, projectColumn }: { labels: Label[]; omit?: string; projectColumn: boolean }) {
  const fallback = <span className="contents" data-row-label-fallback=""><LabelChips labels={labels} omit={omit} /></span>
  return <Suspense fallback={fallback}><OneLineLabels labels={labels} omit={omit} projectColumn={projectColumn} /></Suspense>
}

/** Field values shown on a row before the rest collapse into "+n" (custom-fields). */
export const MAX_FIELD_BADGES = 3

/** Indentation stops growing after this level so deep trees stay readable on phones. */
export const MAX_INDENT = 3

/**
 * The date words of a row (calm-rows D4, rows-v2 D3): the day's words left out under a
 * heading that names it, the time left out when the time column holds it, evening left
 * out under This Evening, no repeat suffix (the repeat is its own item).
 */
export function rowDateText(due: { label: string; day: string; time: string | null } | null, dueDate: string | null, part: DayPart | null, implied: RowImplied | undefined, inColumn = false): string | null {
  // The part of the day (day-parts) shares the evening's place, left out under the heading that states it.
  const shown = part === 'evening' ? !implied?.evening : !!part && implied?.part !== part
  const suffix = shown ? dayPartWord(part) : null
  if (!due) return !shown ? null : part === 'evening' ? t('This evening') : dayPartName(part)
  const sameDay = !!implied?.date && dueDate === implied.date
  const words = sameDay ? (inColumn ? null : due.time) : inColumn ? due.day : due.label
  return [words, suffix].filter(Boolean).join(' · ') || null
}

/** One count of a row: subtask progress, notes, comments, attachments (calm-rows D7). */
export interface RowCount {
  key: 'progress' | 'notes' | 'comments' | 'attachments'
  icon?: IconName
  /** The visible text; none for an icon-only marker (notes). */
  text?: string
  /** The share done, drawn as a 12 px ring in place of an icon (task-progress D2). */
  share?: number
  /** The spoken phrase. */
  label: string
}

/** A row's counts in display order: the trailing group of a row, the end of a card's line. A new count is one more entry. */
export function rowCounts(c: { progress?: Progress; notes: boolean; comments: number; attachments: number }): RowCount[] {
  const out: RowCount[] = []
  if (c.progress && c.progress.total > 0) out.push({ key: 'progress', text: `${c.progress.done}/${c.progress.total}`, share: c.progress.done / c.progress.total, label: t('{done} of {total} subtasks completed', { done: c.progress.done, total: c.progress.total }) })
  if (c.notes) out.push({ key: 'notes', icon: 'list', label: t('Has notes') })
  if (c.comments > 0) out.push({ key: 'comments', icon: 'message-circle', text: String(c.comments), label: t('{n, plural, one {# comment} other {# comments}}', { n: c.comments }) })
  if (c.attachments > 0) out.push({ key: 'attachments', icon: 'paperclip', text: String(c.attachments), label: t('{n, plural, one {# attachment} other {# attachments}}', { n: c.attachments }) })
  return out
}

/**
 * The counts (task-list-presentation "One row anatomy"): faint until the row is hovered
 * or holds focus, then muted; always in the page and read in full, never a control.
 */
export function RowCounts({ counts }: { counts: RowCount[] }) {
  return (
    // min-w-0 and overflow-hidden: in a very narrow panel the counts clip, never the page (they are read in full).
    <span data-row-counts="" className="flex min-w-0 items-center gap-2 overflow-clip text-meta tabular-nums text-faint transition-colors duration-(--duration-ui) group-hover:text-muted group-focus-within:text-muted">
      {counts.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-1" {...{ [`data-${c.key}`]: '' }}>
          {c.icon && <Icon name={c.icon} size="xs" />}
          {/* In the counts' own colour, faint then muted: a quiet mark, never the accent. */}
          {c.share !== undefined && <ProgressRing value={c.share} size={12} className="" />}
          <ReadAs label={c.label}>{c.text}</ReadAs>
        </span>
      ))}
    </span>
  )
}

/** The part of the day the column shows when there is no time (sidebar-brand-and-row-grid D4): none under a heading that states it. */
function shownPart(part: DayPart | null, implied: RowImplied | undefined): DayPart | null {
  return (part === 'evening' ? !implied?.evening : !!part && implied?.part !== part) ? part : null
}

/** The part of the day's icon in the time column (sidebar-brand-and-row-grid D4). */
const PART_ICON: Record<DayPart, IconName> = { morning: 'sunrise', afternoon: 'sun', evening: 'moon' }

/**
 * The time column's value (rows-v2 D3): the due time in the date tone, else the start
 * of the calendar slot that holds the task with the stack icon (calendar-slots D8),
 * else the part of the day as its icon, named in its tooltip (sidebar-brand-and-row-grid
 * D4), else the deadline countdown in its tone.
 */
function TimeCell({ time, timeTone, slot, part, deadline, deadlineLabel }: { time: string | null; timeTone: Tone; slot: { start: string; name: string } | null; part: DayPart | null; deadline: { label: string; tone: 'overdue' | 'soon' | 'later' } | null; deadlineLabel: string }) {
  return (
    <span data-row-time="" className="flex h-5 w-(--row-time-w) shrink-0 items-center">
      {time ? <ToneText tone={timeTone} data-time="">{time}</ToneText>
        : slot ? (
          <Tooltip label={t('In the slot {slot}', { slot: slot.name })}>
            <span data-row-slot="" className="inline-flex min-w-0"><ToneText tone={timeTone} icon="layers" data-time="" label={t('{time}, in the slot {slot}', { time: slot.start, slot: slot.name })}>{slot.start}</ToneText></span>
          </Tooltip>
        )
        : part ? (
          <Tooltip label={dayPartName(part)}>
            <span data-row-part={part} className="inline-flex"><ToneText tone={timeTone} icon={PART_ICON[part]} label={dayPartName(part)}>{null}</ToneText></span>
          </Tooltip>
        )
        : deadline ? <ToneText tone={DEADLINE_TONE[deadline.tone]} data-deadline="" label={deadlineLabel}>{deadline.label}</ToneText>
        : null}
    </span>
  )
}

/** A field badge (custom-fields "Field badges on a card"): the name muted, the value in the default tone. */
function FieldBadgeText({ b, rowItem = false }: { b: FieldBadge; rowItem?: boolean }) {
  return (
    <ToneText data-field-badge={b.def.id} data-row-item={rowItem ? '' : undefined}>
      {b.name}{b.value !== null && <>{' '}<span className="text-default">{b.value}</span></>}
    </ToneText>
  )
}

/** The values of the metadata line, computed once by the row. */
interface MetaValues {
  /** A start guide sample (moments-and-onboarding D4): the muted word, a fact rather than a chip. */
  sample?: boolean
  breadcrumb?: string | null
  date: string | null
  dateTone: Tone
  /** The due time the time column holds, shown in the date slot instead from 40 rem (calm-precise-desktop D2). */
  whenTime?: string | null
  /** The date slot holds the time sector of a task without a do-on date (time-sectors D4): its read-out name. */
  sectorLabel?: string | null
  hint: string | null
  zone: string
  repeat: string | null
  /** The repeat mark's accessible name and tooltip: an occurrence says what it is one of (series-exceptions D5). */
  repeatLabel: string | null
  /** The task repeats (not an occurrence of a series). */
  recurring: boolean
  deadline: { label: string; tone: 'overdue' | 'soon' | 'later' } | null
  deadlineLabel: string
  startText: string | null
  someday: boolean
  estimate: { text: ReactNode; label: string; tracked: boolean } | null
  /** The task's energy as one muted word (task-energy D6), only when set. */
  energy: Energy | null
  /** A desk request's status (desk-forms D2), only on a desk's requests. */
  request?: RequestStatus | null
  blockedBy: number
  /** The holding step's title while the task waits in sequence (project-flow-modes); the blocked marker wins. */
  waitsFor: string | null
  streak: HabitStats | null
  badges: FieldBadge[]
  assignee?: ReactNode
  /** Whom of People the task is with (task-shows-its-people D1), after the assignee. */
  people?: ReactNode
  origin?: ReactNode
  project?: ReactNode
  /** The task's workspace (row-workspace-chip), only when the view shows it. */
  space?: Workspace
  labels?: ReactNode
  counts?: ReactNode
  /** A card's subtask progress, which leads its property row (precision-boards-timeline D3). */
  progress?: RowCount
}

/** How many items the line has to show (the project and the repeat mark are placed apart). */
function metaItems(m: MetaValues): number {
  return [m.sample, m.breadcrumb, m.date, m.hint, m.repeat, m.deadline, m.startText, m.estimate, m.energy, m.request, m.blockedBy > 0 || !!m.waitsFor, m.streak, m.badges.length > 0, m.assignee, m.people, m.origin, m.space, m.labels, m.counts, m.progress].filter(Boolean).length
}

/**
 * The marker in the blocked slot: the lock with the number of open blockers, or,
 * for a step waiting in sequence (project-flow-modes D6), "After <step>", whose
 * title truncates on a narrow row. An explicit blocker is the more specific reason.
 */
function BlockMark({ m, rowItem = false }: { m: MetaValues; rowItem?: boolean }) {
  const item = rowItem ? { 'data-row-item': '' } : {}
  if (m.blockedBy > 0) return <ToneText icon="lock" data-blocked="" {...item} label={t('Blocked by {blockedBy}', { blockedBy: m.blockedBy })}>{m.blockedBy}</ToneText>
  if (!m.waitsFor) return null
  return (
    <ToneText icon="list-ordered" data-waits="" {...item} className="max-w-48" label={t('Waits for the previous step: {title}', { title: m.waitsFor })}>
      {t('After {title}', { title: m.waitsFor })}
    </ToneText>
  )
}

/** The date slot: the do-on date, or a time sector in the same place (time-sectors D4), carried over in the faint tone. */
function DateText({ m }: { m: MetaValues }) {
  if (m.sectorLabel) return <ToneText tone={m.dateTone} icon="calendar-range" data-date="" data-sector="" label={m.sectorLabel}>{m.date}</ToneText>
  return <ToneText tone={m.dateTone} icon="calendar-days" data-date="">{m.date}</ToneText>
}

/** The energy as one muted word, read as "Deep energy" (task-energy D6). */
function EnergyWord({ energy, rowItem = false }: { energy: Energy; rowItem?: boolean }) {
  return <ToneText data-energy={energy} data-row-item={rowItem ? '' : undefined} label={energyChipLabel(energy)}>{energyName(energy)}</ToneText>
}

/** A request's status as one muted word with the inbox mark (desk-forms D2). */
function RequestWord({ status, rowItem = false }: { status: RequestStatus; rowItem?: boolean }) {
  const name = requestStatusName(status)
  return <ToneText icon="inbox" data-request-status={status} data-row-item={rowItem ? '' : undefined} label={t('Request: {status}', { status: name })}>{name}</ToneText>
}

/**
 * A card's property row (precision-boards-timeline D3): the date, the estimate and the
 * subtask progress lead with their icons, the other facts and the label chips follow,
 * and the assignee ends the row.
 */
/** The repeat mark's name: an occurrence says what it is one of (series-exceptions D5). */
function repeatLabelOf(task: Task): string | null {
  if (task.recurrence) return t('repeats')
  return task.series_id ? t('One occurrence of {title}', { title: task.title || t('a repeating task') }) : null
}

function CardMeta({ m }: { m: MetaValues }) {
  const more = m.badges.slice(MAX_FIELD_BADGES)
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1" data-row-meta="card">
      {m.date && <DateText m={m} />}
      {m.estimate && <ToneText icon="clock" data-estimate="" data-tracked={m.estimate.tracked ? '' : undefined} label={m.estimate.label}>{m.estimate.text}</ToneText>}
      {m.progress && <ToneText leading={m.progress.share !== undefined && <ProgressRing value={m.progress.share} size={12} className="" />} data-progress="" label={m.progress.label}>{m.progress.text}</ToneText>}
      {m.request && <RequestWord status={m.request} />}
      {m.energy && <EnergyWord energy={m.energy} />}
      {m.sample && <ToneText data-sample="">{t('Sample')}</ToneText>}
      {m.breadcrumb && <ToneText icon="corner-down-right" label={t('In {breadcrumb}', { breadcrumb: m.breadcrumb })} data-breadcrumb="">{m.breadcrumb}</ToneText>}
      {m.hint && <ToneText tone="faint" data-zone-hint="" label={t('fixed to {zone}', { zone: m.zone })}>{m.hint}</ToneText>}
      {m.repeat && <ToneText icon="repeat" data-repeat="" data-recurring={m.recurring ? '' : undefined} label={m.repeatLabel ?? undefined}>{m.repeat}</ToneText>}
      {m.deadline && <ToneText tone={DEADLINE_TONE[m.deadline.tone]} icon="hourglass" data-deadline="" label={m.deadlineLabel}>{m.deadline.label}</ToneText>}
      {m.startText && <ToneText icon={m.someday ? 'archive' : 'calendar-days'} data-start="">{m.startText}</ToneText>}
      <BlockMark m={m} />
      {m.streak && <ToneText icon="flame" data-streak="" data-at-risk={m.streak.overdue ? '' : undefined} label={streakLabel(m.streak)}>{m.streak.current}</ToneText>}
      {m.badges.slice(0, MAX_FIELD_BADGES).map((b) => <FieldBadgeText key={b.def.id} b={b} />)}
      {more.length > 0 && (
        <ToneText data-field-more="" label={t('{count} more fields: {join}', { count: more.length, join: more.map(badgeText).join(', ') })}>+{more.length}</ToneText>
      )}
      {m.origin}
      {m.space && <WorkspaceChip workspace={m.space} />}
      {m.project}
      {m.labels && <span data-row-labels="" className="inline-flex max-w-full min-w-0">{m.labels}</span>}
      {m.counts}
      {m.people && <span data-row-people-cell="" className="inline-flex min-w-0 items-center gap-1 text-meta">{m.people}</span>}
      {m.assignee && <span data-row-assignee="" className="ms-auto inline-flex min-w-0 items-center gap-1 text-meta">{m.assignee}</span>}
    </div>
  )
}

/** The bars of a priority (row-layouts D3): a shape per level, so priority never rests on colour alone. */
const PRIORITY_ICON: Record<number, IconName> = { 1: 'signal-high', 2: 'signal-medium', 3: 'signal-low' }
const PRIORITY_TEXT: Record<number, string> = { 1: 'text-p1', 2: 'text-p2', 3: 'text-p3' }

/**
 * A task's priority as a mark (row-layouts D3): the bars in the priority's colour,
 * beside the title of a one-line row (read as "Priority 1"), with "P1" after them on
 * a detailed row. Priority 4, the default, has none. A named level (priority-names)
 * reads and shows its name.
 */
export function PriorityMark({ priority, text = false }: { priority: number; text?: boolean }) {
  if (!PRIORITY_ICON[priority]) return null
  const label = priorityAccessibleName(priority)
  return (
    <span data-priority-mark={priority} className={`inline-flex shrink-0 items-center gap-0.5 text-meta font-medium ${PRIORITY_TEXT[priority]}`}>
      <Icon name={PRIORITY_ICON[priority]} size="xs" />
      {text ? <span className="max-w-40 truncate"><ReadAs label={label}>{priorityShort(priority)}</ReadAs></span> : <span className="sr-only">{label}</span>}
    </span>
  )
}

/**
 * A detailed row's lines (row-layouts D2): the parent task when it is not shown
 * above, then one details line that wraps on a narrow row or at a large text size:
 * the do date and time, the priority, the deadline, the start, the project, the
 * estimate, the assignee and the other facts, and the labels on one line, as many as
 * fit, then "+n".
 */
function DetailedMeta({ m, priority, projectMark, labels, collapseEmpty }: { m: MetaValues; priority: number | null; projectMark: ReactNode; labels: ReactNode; collapseEmpty: boolean }) {
  const more = m.badges.slice(MAX_FIELD_BADGES)
  const facts = [
    (m.date || m.hint) && (
      <span key="date" data-row-cell="date" className="inline-flex min-w-0 items-center gap-1">
        {m.date && <DateText m={m} />}
        {m.hint && <ToneText tone="faint" data-zone-hint="" label={t('fixed to {zone}', { zone: m.zone })}>{m.hint}</ToneText>}
      </span>
    ),
    priority && <PriorityMark key="priority" priority={priority} text />,
    m.deadline && <ToneText key="deadline" tone={DEADLINE_TONE[m.deadline.tone]} icon="hourglass" data-deadline="" label={m.deadlineLabel}>{m.deadline.label}</ToneText>,
    m.startText && <ToneText key="start" icon={m.someday ? 'archive' : 'calendar-days'} data-start="">{m.startText}</ToneText>,
    m.project && (
      <span key="project" data-row-cell="project" className="inline-flex min-w-0 items-center gap-1 text-meta text-muted">
        {projectMark}
        {m.project}
      </span>
    ),
    m.space && <WorkspaceChip key="workspace" workspace={m.space} />,
    m.estimate && <ToneText key="estimate" icon="clock" data-estimate="" data-tracked={m.estimate.tracked ? '' : undefined} label={m.estimate.label}>{m.estimate.text}</ToneText>,
    m.request && <RequestWord key="request" status={m.request} />,
    m.energy && <EnergyWord key="energy" energy={m.energy} />,
    m.assignee && <span key="assignee" data-row-assignee="" className="inline-flex min-w-0 items-center gap-1 text-meta">{m.assignee}</span>,
    m.people && <span key="people" data-row-people-cell="" className="inline-flex min-w-0 items-center gap-1 text-meta">{m.people}</span>,
    m.sample && <ToneText key="sample" data-sample="">{t('Sample')}</ToneText>,
    (m.blockedBy > 0 || m.waitsFor) && <BlockMark key="blocked" m={m} />,
    m.streak && <ToneText key="streak" icon="flame" data-streak="" data-at-risk={m.streak.overdue ? '' : undefined} label={streakLabel(m.streak)}>{m.streak.current}</ToneText>,
    ...m.badges.slice(0, MAX_FIELD_BADGES).map((b) => <FieldBadgeText key={b.def.id} b={b} />),
    more.length > 0 && <ToneText key="more" data-field-more="" label={t('{count} more fields: {join}', { count: more.length, join: more.map(badgeText).join(', ') })}>+{more.length}</ToneText>,
  ].filter(Boolean)
  if (collapseEmpty && !m.breadcrumb && facts.length === 0 && !labels) return null
  return (
    <div className="mt-0.5 flex min-w-0 flex-col gap-0.5" data-row-meta="detailed">
      {m.breadcrumb && <ToneText icon="corner-down-right" label={t('In {breadcrumb}', { breadcrumb: m.breadcrumb })} data-breadcrumb="" className="min-w-0">{m.breadcrumb}</ToneText>}
      {(facts.length > 0 || labels) && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5" data-row-details="">
          {facts}
          {labels && <span data-row-labels="" className="flex min-w-24 flex-1 basis-24">{labels}</span>}
        </div>
      )}
    </div>
  )
}

/** The one cell a phone row keeps (precision-phone D2): the date, else the deadline, else the assignee, else the project marker. */
export type PhoneCell = 'date' | 'deadline' | 'assignee' | 'project' | null

export function phoneCell(c: { date: boolean; deadline: boolean; assignee: boolean; project: boolean }): PhoneCell {
  return c.date ? 'date' : c.deadline ? 'deadline' : c.assignee ? 'assignee' : c.project ? 'project' : null
}

/**
 * A list row's properties (precision-rows D1, D3; sidebar-brand-and-row-grid D2): the
 * slots of the column, then the facts the column does not hold. From 40 rem of row
 * width the slots stand in their list-wide tracks in the order project, labels,
 * estimate, date, assignee, each one kind of fact; the date ends the column. The DOM
 * keeps the narrow line's reading order (date first): under 40 rem the two wrappers are
 * not boxes, so everything reads as one muted run under the title; on a phone the row
 * is one line that keeps a single cell (`data-row-phone`, precision-phone D2). The
 * deadline is never a slot: it is in the time column, else in the facts.
 */
function RowLine({ m, projectMark, projectColumn, slotsOff }: { m: MetaValues; projectMark: ReactNode; projectColumn: boolean; slotsOff?: string }) {
  const more = m.badges.slice(MAX_FIELD_BADGES)
  const phone = phoneCell({ date: !!(m.date || m.hint), deadline: !!m.deadline, assignee: !!m.assignee, project: !!m.project })
  const keep = (cell: Exclude<PhoneCell, null>) => (phone === cell ? { 'data-row-phone': '' } : {})
  const deadline = (rowItem: boolean) => m.deadline && <ToneText tone={DEADLINE_TONE[m.deadline.tone]} icon="hourglass" data-deadline="" data-row-item={rowItem ? '' : undefined} label={m.deadlineLabel}>{m.deadline.label}</ToneText>
  const rest = [
    // After the column, so it reads right after the estimate; a phone row hides the rest (precision-phone D2).
    // Whom of People it is with (task-shows-its-people D1), first of the facts, under the title from 40 rem.
    m.people && <span key="people" data-row-item="" data-row-people-cell="" className="inline-flex min-w-0 items-center gap-1 text-meta">{m.people}</span>,
    m.space && <WorkspaceChip key="workspace" workspace={m.space} rowItem />,
    m.request && <RequestWord key="request" status={m.request} rowItem />,
    m.energy && <EnergyWord key="energy" energy={m.energy} rowItem />,
    m.sample && <ToneText key="sample" data-sample="" data-row-item="">{t('Sample')}</ToneText>,
    m.breadcrumb && <ToneText key="crumb" icon="corner-down-right" label={t('In {breadcrumb}', { breadcrumb: m.breadcrumb })} data-breadcrumb="" data-row-item="">{m.breadcrumb}</ToneText>,
    m.deadline && <span key="deadline" className="contents">{deadline(true)}</span>,
    m.startText && <ToneText key="start" icon={m.someday ? 'archive' : 'calendar-days'} data-start="" data-row-item="">{m.startText}</ToneText>,
    (m.blockedBy > 0 || m.waitsFor) && <BlockMark key="blocked" m={m} rowItem />,
    m.streak && <ToneText key="streak" icon="flame" data-streak="" data-row-item="" data-at-risk={m.streak.overdue ? '' : undefined} label={streakLabel(m.streak)}>{m.streak.current}</ToneText>,
    ...m.badges.slice(0, MAX_FIELD_BADGES).map((b) => <FieldBadgeText key={b.def.id} b={b} rowItem />),
    more.length > 0 && <ToneText key="more" data-field-more="" data-row-item="" label={t('{count} more fields: {join}', { count: more.length, join: more.map(badgeText).join(', ') })}>+{more.length}</ToneText>,
  ].filter(Boolean)
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5" data-row-meta="row">
      <span className="contents" data-row-props={projectColumn ? 'project' : ''} data-slots-off={slotsOff || undefined}>
        {(m.date || m.hint || m.whenTime) && (
          <span data-row-cell="date" data-row-item="" {...keep('date')} data-when-only={!m.date && !m.hint ? '' : undefined} className="inline-flex min-w-0 items-center gap-1">
            {m.date && <DateText m={m} />}
            {/* The time the column holds, in the When slot from 40 rem (calm-precise-desktop D2); hidden from the screen reader, which reads the column. */}
            {m.whenTime && <ToneText tone={m.dateTone} data-when-time="" aria-hidden="true">{m.whenTime}</ToneText>}
            {m.hint && <ToneText tone="faint" data-zone-hint="" label={t('fixed to {zone}', { zone: m.zone })}>{m.hint}</ToneText>}
          </span>
        )}
        {m.project && (
          <span data-row-cell="project" data-row-item="" {...keep('project')} data-project-mark={projectMark ? '' : undefined} className="inline-flex min-w-0 items-center gap-1 text-meta text-muted">
            {projectMark}
            {m.project}
          </span>
        )}
        {m.labels && <span data-row-cell="labels" data-row-labels="" className="inline-flex max-w-full min-w-0 items-center">{m.labels}</span>}
        {m.estimate && <span data-row-cell="estimate" data-row-item="" className="inline-flex min-w-0 items-center"><ToneText icon="clock" data-estimate="" data-tracked={m.estimate.tracked ? '' : undefined} label={m.estimate.label}>{m.estimate.text}</ToneText></span>}
        {m.assignee && <span data-row-cell="assignee" data-row-item="" data-row-assignee="" {...keep('assignee')} className="inline-flex min-w-0 items-center gap-1 text-meta">{m.assignee}</span>}
        {/* The phone row's one cell when it is the deadline (precision-phone D2); elsewhere the deadline is in the facts. */}
        {phone === 'deadline' && <span data-row-cell="deadline" data-row-phone="" className="inline-flex min-w-0 items-center">{deadline(false)}</span>}
      </span>
      {rest.length > 0 && <span className="contents" data-row-rest>{rest}</span>}
    </div>
  )
}

export interface TaskRowProps {
  contextual?: boolean
  /** The list has another visible top-level group before this row. */
  groupSeparator?: boolean
  task: Task
  project?: Project
  /** Already resolved: unknown and deleted label ids are not in this list. */
  labels?: Label[]
  /** Display name of the assignee, given only for tasks in shared projects (task-assignment). */
  assignee?: string | null
  assignedToMe?: boolean
  /** The names of the task's other people (multiple-assignees): the chip reads "Ben +1". */
  assigneeOthers?: readonly string[]
  selected: boolean
  showProject: boolean
  depth?: number
  progress?: Progress
  /** Open blockers (task-dependencies): above 0 the row is dimmed with a lock marker. */
  blockedBy?: number
  /** Scheduled out of the Inbox while it is on screen (inbox-scheduled-held D2): dimmed, its date saying where it went. */
  held?: boolean
  /** The title of the step this task waits for in sequence (project-flow-modes): the row is dimmed with "After <step>". */
  waitsFor?: string | null
  /** The streak of a habit (OpenSpec habits), computed once by the list: an item after the repeat. */
  habit?: HabitStats | null
  /** Title of the parent when the task is shown outside its parent's subtree. */
  breadcrumb?: string | null
  hasChildren?: boolean
  collapsed?: boolean
  /** Viewer of a shared project: the row can be opened but not completed. */
  readOnly?: boolean
  onToggle: () => void
  /** Opens the task; Shift or Ctrl/⌘ clicks tick instead when `onTick` is set (bulk-edit D3). */
  onOpen: (e?: React.MouseEvent, intent?: RowClickIntent) => void
  /** Use the select-then-edit click rule in the main task lists. */
  selectOnClick?: boolean
  /** Enables compact title editing from a short left swipe. */
  onEditTitle?: () => void
  /** The revealed Edit action (row-edit-action D1): the list's inline editor, in Show details' place. */
  onEdit?: () => void
  /** A double-click on the row opens the task's page (row-click-modes D2); without it a double-click is two clicks. */
  onOpenPage?: () => void
  /** Ticked for a bulk action (bulk-edit). */
  ticked?: boolean
  /** Checkboxes always shown: something is ticked, or touch Select mode is on. */
  showCheckbox?: boolean
  /** Select mode: a plain tap anywhere on the row ticks it instead of opening it. */
  selectMode?: boolean
  /** Tick or untick; `range` for Shift (extend from the anchor). */
  onTick?: (range: boolean) => void
  onToggleCollapse?: () => void
  /** A list row, or a board card (rows-v2 D8: the card has no column; its line leads with the time); the compact shape takes CompactRowProps. */
  shape?: 'row' | 'card'
  /** The list shows the time column (rows-v2 D2): one fact of the whole list, never per row. */
  timeColumn?: boolean
  /** The column's slots no row of the list uses (sidebar-brand-and-row-grid D2, `unusedSlots`): they take no width; with `origin`, nor does the row's end. */
  slotsOff?: string
  /** The revealed actions (rows-v2 D7); off where the screen has its own controls (Close the day, D9). */
  actions?: boolean
  /** Opens the row menu, as `.` does: the revealed More action. */
  onMore?: (from: HTMLElement) => void
  /** Stories: the revealed actions shown as if hovered. */
  forceActions?: boolean
  /** Starts a drag (board-view: move between sections; manual-ordering: place in a list). */
  onPointerDown?: (e: React.PointerEvent<HTMLLIElement>) => void
  /** A right-click: opens the row's actions menu at the pointer (task-row-context-menu). */
  onContextMenu?: (e: React.MouseEvent<HTMLLIElement>) => void
  /** A touch hold's release: the same menu at those coordinates — no event, so no cast (task-row-context-menu). */
  onRowMenu?: (x: number, y: number, row: HTMLElement) => void
  /** Starts a drag from the row's touch grip (right edge): hold selects, hold then move drags. */
  onGripDown?: (e: React.PointerEvent<HTMLElement>) => void
  /** A tap on the grip: tick the row and enter Select mode (bulk-actions on touch). */
  onGripClick?: () => void
  /** Drop target key for lib/dnd (manual-ordering): the row accepts drops before, after or inside it. */
  dropKey?: string
  /** Where the dragged task would land relative to this row (manual-ordering). */
  dropIndicator?: 'before' | 'after' | 'inside' | null
  /** Before or after a row of a tree list: the depth the task lands at, where the line starts (drop-depth). */
  dropDepth?: number
  /** A drop that moves the task elsewhere names where (view-project-drops: "Move to Home"). */
  dropNote?: string
  /** This row is the one being dragged: it lifts (an opacity change under reduced motion). */
  dragging?: boolean
  /** The columns layout shows field values in cells, so the row leaves out their values (custom-fields). */
  hideFieldBadges?: boolean
  /**
   * A row of a tree list (assistive-tech-semantics): with `depth`, the row's
   * aria-level, so the subtask hierarchy is announced and not only indented. Its
   * aria-posinset and aria-setsize, which change for every row when one leaves,
   * are written by the list (SiblingAria), so that does not draw every row again
   * (list-rendering-at-scale).
   */
  treeItem?: boolean
  /** What the view or the group heading already says (calm-rows D3); the row leaves it out. */
  implied?: RowImplied
  /** The label whose view is open: the row leaves out its chip. */
  omitLabel?: string
  /** Every member's tracked minutes on the task, when it has entries (time-tracking D4); a running entry counts to the minute. */
  tracked?: number
  /** The inline editor in place of the title and metadata (inline-task-editing). */
  inline?: ReactNode
  /** The completion sequence this row plays, if any (motion-v2). */
  /** Touch: the row follows a swipe (phone-v2 D3); the list decides (coarse pointer, nothing ticked). */
  swipe?: boolean
  /** Stories: shown mid-swipe at this offset (the gate cannot swipe). */
  forceSwipe?: number
  motion?: RowMotion
  /** The properties the view's display options hide (views-and-display D3); the task page still shows them. */
  hidden?: readonly RowProperty[]
  /** The task's workspace, given only where a view's Show on rows turns Workspace on (row-workspace-chip). */
  workspace?: Workspace
  /** The Completed view (completed-view-review D3): every row is done, so the check says it and the title reads muted, without the strikethrough. */
  logbook?: boolean
  /** The task's details are shown under the row (row-expand, task-list-presentation "Expanded rows"). */
  expanded?: boolean
  /** Shows or hides the details; without it the row cannot expand (boards, review screens). */
  onExpand?: () => void
  /** One line or detailed (row-layouts); absent follows the account's choice. A card has its own shape. */
  layout?: RowLayout
  /** A board card's 3 px leading edge in this hue (calendar-clarity "Colour by on boards"); none when absent. */
  edge?: HueName
  /** A board card shows two lines of its notes as plain text (board-polish "Notes preview on cards"). */
  notes?: boolean
  /** A board card shows its task's picture cover above the title (board-covers). */
  cover?: boolean
  /** The urgency order's score chip (urgency-sort D4), leading the trailing group; list rows only. */
  score?: ReactNode
}

const NO_HIDDEN: readonly RowProperty[] = []

/**
 * Where the row is in the completion sequence (task-list-presentation "Completion
 * feedback", motion-v2 D2, D3): `leave` while it departs (the list renders it once more
 * after the op was written), `rolled` while a repeating task rolls to its next date,
 * `restored` while Undo brings it back.
 */
export type RowMotion = 'leave' | 'rolled' | 'restored'

/**
 * The compact shape (rows-v2 D8, task-list-presentation "One row on the board, in Plan
 * and in the review screens"): the Plan's rows and the calendar's day lists. The column
 * already says the day, so the row shows the time (in the due ladder's colour), the
 * title, the estimate and the priority ring only. It is one `aria-pressed` button that
 * selects, drags and opens: a compact row has no checkbox.
 */
export interface CompactRowProps {
  shape: 'compact'
  task: Task
  /** The column's day and the row's time there (the Plan places a task on a day). */
  date: string
  time?: string
  today: string
  selected: boolean
  readOnly?: boolean
  project?: Project
  /** The phone agenda's 44 px rows. */
  large?: boolean
  onPointerDown?: (e: React.PointerEvent) => void
  /** A click or tap that does not open the row by itself; the click, for "Click a task to" (calendar-click-open). */
  onSelect: (e: React.MouseEvent) => void
  onOpen: () => void
  /** Hooks of the screen that hosts the row (`data-plan-task`). */
  attrs?: Record<`data-${string}`, string>
  /** The row's hue under the calendar's Colour by (calendar-clarity D3); the project's when absent. */
  hue?: HueName
  /** The day's place in the task's span, "Day 2 of 3" (multi-day-tasks D3). */
  position?: { n: number; of: number }
}

/**
 * An event from a popover the row opened (the Schedule picker, a menu) bubbles through React's
 * tree to the row although it happened outside the row: it is the popover's, not the row's (#3293).
 */
const outsideRow = (e: React.SyntheticEvent) => !(e.currentTarget as Node).contains(e.target as Node)

/** The row's own controls: a click on one of them is theirs, not the row's (row-and-cursor D1). */
const ROW_CONTROL = 'button, a, input, label, select, textarea, [role="button"], [role="menuitem"], [contenteditable="true"]'

/**
 * A fine-pointer press records whether the row was selected before the click.
 * Keyboard, touch and assistive-technology activation retain the open action.
 */
function useRowClicks(selectOnClick: boolean | undefined, selected: boolean | undefined, openPage: (() => void) | undefined, selectMode: boolean) {
  const opened = useRef(-Infinity)
  const press = useRef<{ selected: boolean; pointerId: number } | null>(null)
  const recordPress = (e: React.PointerEvent) => {
    // "Click a task to: Open details" (click-default D3): no press is recorded, so the click opens as Enter does.
    press.current = selectOnClick && e.button === 0 && rowClickMode() === 'select' && (e.pointerType === 'mouse' || e.pointerType === 'pen')
      && window.innerWidth >= 768 && window.matchMedia?.('(pointer: fine)').matches
      ? { selected: !!selected, pointerId: e.pointerId } : null
  }
  const clickRow = (e: React.MouseEvent, open: TaskRowProps['onOpen']) => {
    const previous = press.current
    press.current = null
    if (openPage && e.detail > 1) return
    const pointerId = (e.nativeEvent as Partial<PointerEvent>).pointerId
    if (!previous || e.detail === 0 || (pointerId !== undefined && pointerId !== previous.pointerId)) { open(e); return }
    if (!previous.selected) { open(e, 'select'); return }
    // The selected row's empty area shows it beside the list again, after an edit kept another task there (row-edit-action D3).
    if (!(e.target instanceof Element) || !e.target.closest('[data-row-title]')) { open(e, 'select'); return }
    opened.current = e.timeStamp
    open(e, 'edit')
  }
  const doubleClick = (e: React.MouseEvent<HTMLLIElement>) => {
    if (outsideRow(e)) return
    const el = e.target as Element
    if (el.closest('[data-inline-title]')) { if (e.timeStamp - opened.current > DOUBLE_CLICK_MS) return }
    else {
      const hit = el.closest(`[data-inline-editor], ${ROW_CONTROL}`)
      if (hit && e.currentTarget.contains(hit) && !hit.matches('[data-row-open]')) return
    }
    if (!selectMode && !e.shiftKey && !e.ctrlKey && !e.metaKey) openPage?.()
  }
  return { clickRow, doubleClick, recordPress, cancelPress: () => { press.current = null } }
}

const TONE_TEXT: Partial<Record<Tone, string>> ={ danger: 'text-danger', accent: 'text-accent', default: 'text-default' }

function CompactRow({ task, date, time, today, selected, readOnly = false, project, large = false, onPointerDown, onSelect, onOpen, attrs, hue, position }: CompactRowProps) {
  const priority = task.priority < 4 ? PRIORITY_RING[task.priority] : null
  const canDrag = !readOnly && onPointerDown !== undefined
  return (
    <button data-drag-id="compact-row" type="button" tabIndex={large ? 0 : -1} {...attrs} data-row-shape="compact" data-hue={hue ?? hueFor(project?.color ?? null)} aria-pressed={selected}
      onPointerDown={canDrag ? onPointerDown : undefined}
      onClick={(e) => { e.stopPropagation(); if (selected && large) onOpen(); else onSelect(e) }}
      onDoubleClick={onOpen}
      onKeyDown={large ? (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onOpen() } } : undefined}
      className={`ui-block ui-block--row flex w-full min-w-0 touch-manipulation items-center gap-x-1 px-1 text-start ${large ? 'title-phone-row min-h-11 py-1 text-body' : 'flex-wrap py-0.5 text-meta'} ${task.completed_at || date < today ? 'ui-block--past' : ''} ${selected ? 'ring-1 ring-accent' : ''} ${canDrag ? 'cursor-grab' : ''}`}>
      {/* Named by its visible content (WCAG 2.5.3 Label in Name), in reading order; only "read-only" has no visible text. */}
      {time && <span data-plan-time className={`shrink-0 tabular-nums ${TONE_TEXT[ladderTone(date, today)] ?? 'text-muted'}`}>{formatTime(time)}</span>}
      {/* In a narrow column the title takes the first line and the time, estimate and priority the second. */}
      <span className={`min-w-0 flex-1 ${large ? 'title-phone' : 'order-first basis-full truncate'} ${task.completed_at && !task.skipped ? 'line-through' : ''}`}>{task.title || t('Untitled')}</span>
      {task.completed_at && task.skipped ? <span className="sr-only">{t("Won't do")}</span> : null}
      {/* A span's place on this day (multi-day-tasks D3): "Day 2 of 3". */}
      {position && <span data-span-position className="shrink-0 text-hint tabular-nums text-muted">{t('Day {n} of {m}', { n: position.n, m: position.of })}</span>}
      {plannedMinutes(task) ? <span data-estimate className="shrink-0 text-hint tabular-nums text-muted">{formatMinutes(plannedMinutes(task)!)}</span> : null}
      {/* The row's priority ring uses the priority colour and its accessible name. */}
      {priority && (
        <span data-priority={task.priority} className="inline-flex shrink-0 items-center">
          <span aria-hidden data-priority-dot className={`h-2.5 w-2.5 rounded-full border-2 ${priority}`} /><span className="sr-only">{priorityAccessibleName(task.priority)}</span>
        </span>
      )}
      {task.completed_at ? <span className="sr-only">{t('(completed)')}</span> : null}
      {/* The deadline diamond when the row is on its deadline day (calendar-clarity D1). */}
      {task.deadline === date && !task.completed_at && <span className="inline-flex shrink-0 items-center"><span aria-hidden data-deadline-diamond className={`inline-block size-2 rotate-45 rounded-[1px] ${date < today ? 'bg-faint' : 'bg-warning'}`} /><span className="sr-only">{`, ${t('deadline today')}`}</span></span>}
      {readOnly && <span className="sr-only">{`, ${t('read-only')}`}</span>}
    </button>
  )
}

/**
 * A list row's title (task-list-width D1, D3): two lines, then an ellipsis. The whole
 * title is the open control's name, and its tooltip while it is cut; its own component,
 * so a change of "cut" re-renders the title only. With full titles on (full-task-titles)
 * the stylesheet lifts the clamp and nothing is cut, so the title is not measured.
 */
/**
 * The row's title. A web address in it reads short (inbox-row-polish D3): `shown` is the text
 * drawn, and the full title is the tooltip whenever an address was shortened, not only when
 * the line is cut. The row's open control carries the full title as its description.
 */
function RowTitle({ title, shown = title, tone, waiting, undecryptable, unencrypted, measure }: { title: string; shown?: string; tone: string; waiting: boolean; undecryptable: boolean; unencrypted: boolean; measure: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const full = useFullTitles()
  const cut = useOverflowing(ref, shown, measure && !undecryptable && !full)
  return (
    <Tooltip label={title} disabled={!cut && shown === title}>
      <div ref={ref} className={`user-text min-w-0 text-body line-clamp-2 break-words ${tone}`} data-row-title data-waiting={waiting ? '' : undefined}>
        {undecryptable ? <span className="italic text-faint"><ReadAs label={t('This title could not be decrypted with this device\'s key')}>{title}</ReadAs></span>
          : shown || <span className="italic text-faint">{t('Untitled')}</span>}
        {unencrypted && (
          <span className="ms-2 rounded-chip bg-warning-soft px-1.5 py-0.5 align-middle text-hint text-on-warning-soft">
            <ReadAs label={t('The server still holds this text unencrypted; it is encrypted after the next sync of an unlocked device.')}>{t('not yet encrypted')}</ReadAs>
          </span>
        )}
      </div>
    </Tooltip>
  )
}

/** A web address in the title reads short in the row only (inbox-row-polish D3); an undecryptable title is shown as it is. */
function useShortTitle(title: string, undecryptable: boolean) {
  const theirs = useContext(WaitingOnThem)
  return useMemo(() => {
    if (undecryptable) return { text: title, shortened: false }
    const mine = theirs?.(title) ?? title, short = shortAddresses(mine)
    return mine === title ? short : { ...short, shortened: true }
  }, [title, undecryptable, theirs])
}

/** The marks beside a list row's title in one run on its first baseline (sidebar-brand-and-row-grid D3): smaller than the title, 12 px icons. */
function RowMarks({ priority, hiddenPriority, m, counts }: { priority: number | null; hiddenPriority: number | null; m: MetaValues; counts: RowCount[] }) {
  const spoken = hiddenPriority && <span className="sr-only">{priorityAccessibleName(hiddenPriority)}</span>
  if (!priority && !m.repeat && counts.length === 0) return spoken
  return (
    <span data-row-marks="" className="row-marks">
      {priority && <PriorityMark priority={priority} />}
      {spoken}
      {m.repeat && <ToneText tone="faint" icon="repeat" data-repeat="" data-recurring={m.recurring ? '' : undefined} label={m.repeatLabel ?? m.repeat} className="shrink-0">{null}</ToneText>}
      {counts.length > 0 && <RowCounts counts={counts} />}
    </span>
  )
}

/**
 * Memoized (large-list-performance D1): a list re-renders a row only when one of its
 * props changes, so callers pass stable handlers and per-row values (`selected` is a
 * boolean, not the list's selected id).
 */
export const TaskRow = memo(function TaskRow(props: TaskRowProps | CompactRowProps) {
  const draw = use(TaskRowDrawContext)
  if (props.shape === 'compact') return <CompactRow {...props} />
  // The phone UI draws a list's row itself (phone-all-screens D3); a card stays a card.
  return draw && props.shape !== 'card' ? draw(props) : <FullRow {...props} />
})

function RowTrailing({ score, origin, revealed, forceActions }: { score?: ReactNode; origin: ReactNode; revealed: boolean; forceActions: boolean }) {
  // Revealed actions float at the row's end. The shared trailing slot keeps their position stable.
  return (
    <span data-row-trailing="" className={`ms-auto flex h-5 min-w-0 items-center justify-end gap-2 transition-opacity duration-(--duration-ui) ${revealed ? (forceActions ? 'md:pointer-fine:opacity-0' : 'md:pointer-fine:group-hover:opacity-0 md:pointer-fine:group-has-[[data-row-actions]:focus-within]:opacity-0 md:pointer-fine:group-has-[[data-row-actions]_[aria-expanded=true]]:opacity-0 md:pointer-fine:group-has-[[data-urgency-chip]:focus-visible]:opacity-100!') : ''}`}>
      {score}{origin && <span className="flex shrink-0">{origin}</span>}
    </span>
  )
}

/**
 * A row's deadline: the countdown and its tone (deadlines), or with deadlines as dates
 * (deadline-dates D1) the date in the countdown's place and tone; and the accessible name, with the countdown.
 */
function rowDeadline(task: Task, off: boolean, asDate: boolean, resolved: ResolvedDateTime): { deadline: { label: string; tone: 'overdue' | 'soon' | 'later' } | null; deadlineLabel: string } {
  const countdown = off ? null : describeDeadline(task.deadline, undefined, task.due ? localDueOf(task.due).date : null)
  if (!countdown) return { deadline: null, deadlineLabel: '' }
  const date = formatDate(task.deadline!, 'long', resolved)
  // The accessible name keeps the countdown either way, so a passed deadline is said in words, not only by colour.
  const deadlineLabel = t('Deadline {date}, {label}', { date, label: countdown.label })
  return { deadline: asDate ? { ...countdown, label: formatDate(task.deadline!, 'compact', resolved) } : countdown, deadlineLabel }
}

/**
 * The row's tracked time: one shared, ticking map for every row (time-tracking D4), with
 * the subtasks' time when they have some (#4243); stories and tests may pass the figure.
 */
function useRowTracked(taskId: string, given: number | undefined): { tracked: number | undefined; withSubtasks: boolean } {
  const own = useTaskTracked(taskId)
  const tree = useTaskTrackedWithSubtasks(taskId)
  if (given !== undefined) return { tracked: given, withSubtasks: false }
  return { tracked: tree ?? own, withSubtasks: tree !== undefined }
}

/** The estimate item, with the tracked time beside it once there is some (time-tracking). */
function rowEstimate(task: Task, tracked: number | undefined, withSubtasks = false): MetaValues['estimate'] {
  // A parent's figure counts its subtasks' time too (#4243): the bare sum in the row's narrow column, the words in its name.
  const label = (l: string) => (withSubtasks ? t('{tracked}, with subtasks', { tracked: l }) : l)
  return tracked !== undefined
    ? { text: plannedMinutes(task) ? <TrackedPair tracked={tracked} estimate={plannedMinutes(task)!} /> : withSubtasks ? formatMinutes(tracked) : trackedText(tracked, null), label: label(trackedLabel(tracked, plannedMinutes(task) ?? null)), tracked: true }
    : plannedMinutes(task) ? { text: formatMinutes(plannedMinutes(task)!), label: t('Estimate {minutes}', { minutes: formatMinutes(plannedMinutes(task)!) }), tracked: false } : null
}

/** The row's person: the assignee chip, or the person outside the app it waits on (people-outside-the-app D3). */
function rowPerson(task: Task, assignee: string | null | undefined, me: boolean | undefined, others: readonly string[] | undefined) {
  if (assignee && taskPeople(task).length) return <AssigneeChip id={taskPeople(task)[0]} name={assignee} me={me} turns={rowTakesTurns(task)} others={others} />
  return waitingOn(task) ? <WaitingChip task={task} /> : null
}


function FullRow({ task, contextual = false, project, labels = [], assignee, assigneeOthers, assignedToMe = false, selected, showProject, depth = 0, groupSeparator, progress, blockedBy = 0, held = false, waitsFor = null, habit = null, breadcrumb, hasChildren = false, collapsed = false, readOnly = false, onToggle, onOpen, selectOnClick, onOpenPage, onEditTitle, onEdit, onToggleCollapse, shape = 'row', timeColumn = false, slotsOff, actions = true, onMore, forceActions = false, onPointerDown, onContextMenu, onRowMenu, onGripDown, onGripClick, dropKey, dropIndicator = null, dropDepth, dropNote, dragging = false, ticked = false, showCheckbox = false, selectMode = false, onTick, hideFieldBadges = false, treeItem = false, implied, omitLabel, tracked: trackedProp, inline, motion, swipe = false, forceSwipe, hidden = NO_HIDDEN, workspace: space, logbook = false, expanded = false, onExpand, layout, edge, notes = false, cover = false, score }: TaskRowProps) {
  const card = shape === 'card'
  // The row's layout (row-layouts D1): the list's own choice, else the account's; a card keeps its shape.
  const accountLayout = useAccountRowLayout()
  const detailed = !card && (layout ?? accountLayout) === 'detailed'
  const hides = (p: RowProperty) => hidden.includes(p)
  const deadlineDates = useDeadlineDates()
  const { tracked, withSubtasks } = useRowTracked(task.id, trackedProp)
  const dt = useDateTimeFormat()
  const due = describeDue(task.due, undefined, undefined, dt.resolved)
  // The local day of the due, for the due ladder (page-rhythm D7).
  const dueDay = task.due ? localDueOf(task.due).date : null
  const done = !!task.completed_at
  // Start dates, Someday and This Evening (someday-and-evening D2): they say why a
  // task is in Later, or in Today without a date.
  const start = task.start ?? null
  const span = spanOf(task)
  const startText = done || !start || hides('start') || (start === 'someday' && implied?.someday) ? null : startWords(start, task.start_time ?? null, span, dt.resolved)
  const { deadline, deadlineLabel } = rowDeadline(task, done || hides('deadline'), deadlineDates, dt.resolved)
  // The column (rows-v2 D2, D3): the due time, else the deadline countdown; the line never repeats it.
  const column = timeColumn && !card && !hides('date') && !detailed
  const timeInColumn = column && !!due?.time
  // A task a calendar slot holds shows the slot's start (calendar-slots D8).
  const slotted = useSlotOf(task)
  const slotInColumn = column && !due?.time && slotted ? { start: formatTime(slotted.start), name: slotName(slotted) } : null
  const part = done ? null : dayPartOf(task)
  const partInColumn = column && !due?.time && !slotInColumn ? shownPart(part, implied) : null
  // A date does not fit the time column (deadline-dates D1): it stays with the row's facts.
  const deadlineInColumn = column && !due?.time && !slotInColumn && !partInColumn && !!deadline && !deadlineDates
  const comments = useCommentCount(task.id)
  const attachments = useAttachmentCount(task.id)
  // End-to-end encryption (OpenSpec e2ee): content the server still holds in
  // plaintext is marked until an unlocked device has re-written it.
  const enc = useEncryption()
  // One shared membership map for every row, not a live query per row (large-list-performance).
  const shared = useSharedProject(task.project_id, enc.enabled)
  const unencrypted = notYetEncrypted(task as unknown as Record<string, unknown>, 'task', !shared)
  const undecryptable = !!task._e2ee?.raw?.title, shortTitle = useShortTitle(task.title, undecryptable)
  // The name controls read for the task ("Complete Buy milk"); ciphertext is never read out.
  const name = undecryptable || !task.title ? t('Untitled') : task.title
  const counts = rowCounts({ progress, notes: !!task.description && !(detailed && !hides('notes')), comments, attachments }) // a detailed row shows them (detailed-row-notes D1)
  // Custom field values of the task's project (custom-fields): three values, then "+n".
  const fieldDefs = useFieldDefs()
  const fieldsOf = useApplicableFields()
  // Tracked time joins the estimate: one item, `35m / 1h`, the tracked figure in the danger tone once over (time-tracking).
  const estimate = hides('estimate') ? null : rowEstimate(task, tracked, withSubtasks)
  // Where the task came from (task-origin D7), quiet; an import's id is never shown (row-title-first-on-phones), nor a note's title, which the task's own title already repeats (note-tasks D2).
  const origin = hides('origin') ? null : rowOrigin(originOf(task))
  // Without an origin, the task's first link attachment takes its place, opening the page itself (row-link D1).
  const link = useRowLink(task.id)
  const originChip = origin ? <OriginChip origin={origin} quiet iconOnly={origin.kind === 'import' || origin.kind === 'note'} />
    : link && !hides('origin') ? <OriginChip origin={linkOrigin(link)} quiet attached /> : null
  // In All workspaces the chip carries the task's workspace: its mark before the project, its name without one (all-workspaces D8).
  const workspace = useTaskWorkspace(task, showProject && !hides('project') && !space)
  const projectName = showProject && !hides('project') ? project?.name ?? (workspace ? workspaceLabel(workspace.name, workspace.default) : null) : null
  const hint = zoneHint(task.due)
  const withPeople = useRowPeople(task) // whom of People it is with, read once for every row (task-shows-its-people D1)
  // A task without a do-on date shows its time sector in the date slot (time-sectors D4); a dated task never does.
  const sector = !task.due && !hides('date') ? sectorLabel(task.sector, logicalToday(), dt.resolved) : null
  const m: MetaValues = {
    sample: isSample(task),
    breadcrumb,
    date: hides('date') ? null : sector ? sector.text : span ? formatSpan(span) : rowDateText(due, dueDay, partInColumn ? null : part, implied, timeInColumn),
    dateTone: dueDay ? ladderTone(dueDay, logicalToday()) : sector?.carried ? 'faint' : 'muted', whenTime: timeInColumn ? due!.time : null,
    sectorLabel: sector?.label ?? null,
    hint, zone: task.due?.tz ?? '', repeatLabel: repeatLabelOf(task),
    repeat: task.recurrence ? t('repeats') : task.series_id ? t('occurrence') : null, recurring: !!task.recurrence,
    deadline: deadlineInColumn ? null : deadline, deadlineLabel,
    startText, someday: start === 'someday',
    estimate, energy: hides('energy') ? null : energyOf(task), request: project?.desk ? requestStatusOf(task) : null, blockedBy: done ? 0 : blockedBy, waitsFor: done ? null : waitsFor, streak: habit && !done ? habit : null,
    badges: hideFieldBadges ? [] : fieldBadges(task, fieldDefs, dt.resolved, fieldsOf),
    assignee: hides('assignee') ? null : rowPerson(task, assignee, assignedToMe, assigneeOthers),
    people: hides('assignee') || withPeople.length === 0 ? null : <RowPeopleChip people={withPeople} />,
    origin: null, space,
    labels: card ? <LabelChips labels={labels} omit={omitLabel} /> : <RowLineLabels labels={labels} omit={omitLabel} projectColumn={showProject && !hides('project')} />,
    counts: null,
  }
  if (hides('labels') || !labels.some((l) => l.id !== omitLabel)) m.labels = null
  // The project: a cell of a list row's column (precision-rows D1), the end of a card's line.
  if (projectName) m.project = <ProjectCell name={projectName} workspace={workspace} named={!!project} />
  // The subtask progress stays in the counts beside the title (sidebar-brand-and-row-grid D2); a card leads its property row with it.
  const progressCount = counts.find((c) => c.key === 'progress')
  if (card) {
    // The card's progress leads its property row; the other counts close it (precision-boards-timeline D3).
    const rest = counts.filter((c) => c.key !== 'progress')
    m.progress = progressCount
    m.counts = rest.length > 0 ? <RowCounts counts={rest} /> : null
  }
  const priority = !done && task.priority < 4 ? task.priority : null
  const projectMark = projectName && project?.color && !card ? <ProjectMark project={project} size="xs" /> : null
  const meta = card ? (metaItems(m) > 0 || m.project) && <CardMeta m={m} />
    : detailed ? <DetailedMeta m={m} priority={hides('priority_details') ? null : priority} projectMark={projectMark} collapseEmpty={priority !== null && hides('priority_details')}
      labels={m.labels && <LabelChips labels={labels} omit={omitLabel} fit />} />
    : (metaItems({ ...m, repeat: null }) > 0 || m.project) && <RowLine m={m} projectMark={projectMark} projectColumn={showProject && !hides('project')} slotsOff={slotsOff} />
  // Expanded rows (row-expand D2): a list row may show its details under it; never a card, the row edited in place or a departing row.
  const canExpand = !!onExpand && !card && !inline && motion !== 'leave'
  const showDetails = canExpand && expanded
  const detailsId = `row-details-${task.id}`
  // A viewer's row reveals Show details only (row-expand D2); an editor's all four actions.
  // The row shown in the panel keeps its title whole: its actions are in the panel (state-fixes, index.css).
  const inPanel = useIsPanelTask(task.id)
  const revealed = !card && !inline && actions && (!readOnly || canExpand)

  const departing = motion === 'leave'
  // The tick the user just gave shows before the write comes back (list-rendering-at-scale D3).
  const checked = usePendingDone(task) || departing, wontDo = checked && !departing && !!task.completed_at && !!task.skipped // wont-do D4: a dash, no strike
  const rowRef = useRowHeight(departing)
  // In a long list's block (incremental-list-updates D5) the lists around the row are presentational: it says it is an item.
  const inBlock = use(RowBlockContext)
  // Swipe right completes, left schedules, on touch rows the user may edit (phone-v2 D3).
  const swiping = useRowSwipe({ task, enabled: swipe && !card && !readOnly && !inline && !departing, onComplete: onToggle, onEditTitle, force: forceSwipe, rowEl: rowRef })
  const feedback = dragFeedback(prefersReducedMotion())
  const lift = dragging ? feedback.lift : ''
  // The origin is a link, so it never sits inside the open button: on a card it ends the
  // card at the top right, as before rows-v2 (a link nested in a button is invalid).
  // A list where no row has an origin or a score keeps no empty end (list-alignment D4): the title takes that room.
  const endOff = !score && !!slotsOff?.split(' ').includes('origin')
  const trailing = card ? originChip && <span data-row-trailing="" className="ms-auto flex shrink-0 items-start">{originChip}</span>
    : (originChip || score || (!inline && !endOff)) && <RowTrailing score={score} origin={originChip} revealed={revealed} forceActions={forceActions} />

  const grip = !!(onGripDown && (contextual ? onMore : onGripClick && onTick)) && !readOnly && !inline && !departing
  const { clickRow, doubleClick, recordPress, cancelPress } = useRowClicks(selectOnClick, selected, onOpenPage, selectMode)
  // The swipe takes the press first (rowSwipe), then the drag owner — or, with no drag, the row's own touch hold (task-row-context-menu).
  const handlePointerDown = (e: React.PointerEvent<HTMLLIElement>) => {
    if (outsideRow(e)) return
    recordPress(e); if (swipe) swiping.onPointerDown(e)
    holdForRow(e, onPointerDown, onRowMenu)
  }

  return (
    <li data-drag-id="task-row"
      ref={rowRef}
      role={inBlock ? 'listitem' : undefined}
      // A departing row is not a row of the list: no id for the cursor, drops or tests.
      data-task-id={departing ? undefined : task.id}
      data-departing={departing ? task.id : undefined}
      data-rolled={motion === 'rolled' || undefined}
      data-restored={motion === 'restored' || undefined}
      aria-hidden={departing || undefined}
      inert={departing || undefined}
      data-depth={depth}
      data-contextual={contextual || undefined}
      data-held={held || undefined}
      data-task-group-separator={groupSeparator && !card && !departing && !dragging && dropIndicator !== 'before' ? '' : undefined}
      data-drop-target={dropKey}
      data-draggable={onPointerDown ? '' : undefined}
      data-swipeable={swipe && !card && !readOnly && !inline && !departing ? '' : undefined}
      data-ticked={ticked || undefined}
      data-dragging={dragging || undefined}
      aria-current={selected || undefined}
      data-in-panel={inPanel || undefined}
      aria-level={card || !treeItem ? undefined : depth + 1}
      onPointerDown={handlePointerDown}
      onPointerCancel={cancelPress}
      // The row's empty area selects, or opens on touch. Drags and swipes swallow their click.
      onClick={inline || departing ? undefined : (e) => {
        const hit = (e.target as Element).closest(ROW_CONTROL)
        if (outsideRow(e) || (hit && e.currentTarget.contains(hit))) return
        if (onTick && !readOnly && (selectMode || e.shiftKey || e.ctrlKey || e.metaKey)) { onTick(e.shiftKey); return }
        clickRow(e, selectOnClick ? onOpen : () => onOpen())
      }}
      onDoubleClick={onOpenPage && !departing ? doubleClick : undefined} onContextMenu={onContextMenu}
      style={depth ? { paddingInlineStart: rowIndent(depth) } : undefined}
      data-expanded={showDetails || undefined}
      data-row-layout={detailed ? 'detailed' : undefined} {...(card && edge ? { 'data-hue': edge, 'data-card-edge': '' } : {})}
      className={`group relative flex items-start gap-2 rounded-control px-2 ${showDetails || (card && cover) ? 'flex-wrap' : ''} ${card ? '' : '@container/row'} ${card && edge ? 'border-s-3 border-s-hue-solid' : ''} ${swipe ? 'touch-pan-y' : ''} transition-[opacity,transform,box-shadow] duration-(--duration-emphasis) ease-calm ${card ? 'py-2.5 border border-default bg-surface shadow-1 dark:bg-raised' : 'row-pad'} ${card || dragging || dropIndicator || inline || showDetails ? '' : 'row-offscreen'} ${dropIndicator === 'inside' ? feedback.inside : ''} ${ticked ? 'bg-accent-soft' : selected ? (card ? 'ring-1 ring-accent/50' : 'row-selected') : card ? '' : 'row-hover'} ${lift}`}
    >
      {(dropIndicator === 'before' || dropIndicator === 'after') && (
        // The drop position: a line with a dot at its start (task-list-presentation "Drag feedback").
        // In a tree list it starts at the indent of the depth the task lands at (drop-depth).
        <span aria-hidden="true" data-drop-indicator={dropIndicator} data-drop-depth={dropDepth}
          style={dropDepth !== undefined ? { insetInlineStart: dropIndent(dropDepth, MAX_INDENT) } : undefined}
          className={`${feedback.line} ${dropIndicator === 'before' ? '-top-px' : '-bottom-px'}`} />
      )}
      {dropIndicator && dropNote && (
        <span data-drop-note className={`pointer-events-none absolute end-2 z-raised rounded-control bg-accent px-1.5 text-meta text-on-accent ${dropIndicator === 'after' ? '-bottom-2.5' : '-top-2.5'}`}>{dropNote}</span>
      )}
      {card ? cover && <Suspense fallback={null}><CardCover task={task} /></Suspense> : (
        // A card's picture cover above its title (board-covers D5); a row's leading slot ("One row anatomy", list-alignment D1): no width before the checkbox
        // on a fine pointer, so checkboxes line up with the group bar in tree and flat views;
        // the chevron of a row with children hangs before the checkbox.
        <span className="row-lead flex h-5" data-leading-slot>
          {onToggleCollapse && hasChildren && <FoldButton collapsed={collapsed} onToggle={onToggleCollapse} label={collapsed ? t('Expand subtasks') : t('Collapse subtasks')} />}
        </span>
      )}
      {/* One slot for both boxes ("Bulk selection does not shift rows"): the task's
          checkbox, replaced by the selection box only while a selection is in progress
          (a row is ticked, or touch Select mode), in the same 20 px square, so the title
          never moves. Hover and focus never swap them: a click on the circle always
          completes (row-checkbox-completes); on touch its 44 px button is stacked above the row (phone-touch-focus D1). */}
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center self-start pointer-coarse:z-1" data-row-controls data-selecting={onTick && !readOnly && (showCheckbox || ticked) ? '' : undefined}>
        <button
          type="button"
          aria-label={done ? t('Reopen {title}', { title: name }) : t('Complete {title}', { title: name })}
          onClick={onToggle}
          disabled={readOnly}
          className={`group/check touch-target press-selected press-inset inline-flex items-center justify-center rounded-full pointer-fine:-m-0.5 pointer-fine:size-6 pointer-coarse:-m-3 ${onTick && !readOnly && (showCheckbox || ticked) ? 'invisible' : ''}`}
        >
          <span data-check-mark className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors duration-(--duration-ui) ${checked ? 'bg-faint border-input text-on-accent' : `${PRIORITY_RING[task.priority]} group-hover/check:bg-success-soft`}`}>
            {checked && <Icon name={wontDo ? 'minus' : 'check'} size="xs" />}
          </span>
        </button>
        {onTick && !readOnly && <RowTick name={name} ticked={ticked} showCheckbox={showCheckbox} onTick={onTick} />}
      </span>
      {column && <TimeCell time={due?.time ?? null} slot={slotInColumn} part={partInColumn} timeTone={dueDay ? ladderTone(dueDay, logicalToday()) : 'muted'} deadline={deadlineInColumn ? deadline : null} deadlineLabel={deadlineLabel} />}
      {inline ?? <button type="button" className="flex min-w-0 flex-1 flex-col text-start pointer-fine:-my-px pointer-fine:py-px" data-row-open
        aria-description={[contextual ? t('Subtask shown for context') : '', shortTitle.shortened ? task.title : ''].filter(Boolean).join('. ') || undefined}
        aria-expanded={canExpand ? showDetails : undefined} aria-controls={showDetails ? detailsId : undefined}
        onClick={(e) => {
          // Shift+click extends, Ctrl/⌘+click toggles the tick instead of opening (bulk-edit D3); in Select mode a tap does.
          if (onTick && !readOnly && (selectMode || e.shiftKey || e.ctrlKey || e.metaKey)) { e.preventDefault(); onTick(e.shiftKey); return }
          clickRow(e, onOpen)
        }}>
        <div className={card ? '' : 'flex min-w-0 items-baseline gap-2'} data-row-head>
        <RowTitle title={task.title} shown={shortTitle.text} tone={checked ? (logbook ? 'text-muted' : wontDo ? 'text-faint' : 'text-faint line-through') : contextual || held || blockedBy > 0 || (waitsFor && !done) ? 'text-muted' : ''} waiting={!!waitsFor && !done}
          undecryptable={undecryptable} unencrypted={unencrypted} measure={!inline && !departing} />{wontDo && <span className="sr-only">{t("Won't do")}</span>}
        {!card && <RowMarks priority={detailed || hides('priority_details') ? null : priority} hiddenPriority={hides('priority_details') ? priority : null} m={m} counts={counts} />}
        </div>
        {task.description && (card ? notes : detailed && !hides('notes')) && <Suspense fallback={null}><CardNotes task={task} /></Suspense>}
        {meta}
      </button>}
      {trailing}
      {canExpand && (
        // Touch from 768 px (row-expand D2, phone-row-controls D1): one disclosure at the row's end, clear of the grip; below 768 px only while expanded (a tap opens the task).
        <span data-row-expand="" className={`flex h-5 w-5 shrink-0 items-center justify-center md:pointer-fine:hidden ${showDetails ? '' : 'max-md:hidden'} ${grip ? 'pointer-coarse:me-3' : ''}`}>
          <button type="button" aria-expanded={showDetails} aria-controls={showDetails ? detailsId : undefined}
            aria-label={showDetails ? t('Hide details') : t('Show details')} onClick={onExpand}
            className="touch-target press-selected press-inset flex h-5 w-5 items-center justify-center rounded-chip pointer-coarse:rounded-full text-faint hover:bg-hover hover:text-muted pointer-coarse:-m-3">
            <Icon name="chevron-down" size="xs" className={`transition-transform duration-(--duration-ui) ${showDetails ? 'rotate-180' : ''}`} />
          </button>
        </span>
      )}
      {revealed && <RowActionCluster task={task} onMore={onMore} onEdit={onEdit} force={forceActions} editable={!readOnly}
        details={canExpand ? { expanded: showDetails, controls: detailsId, onToggle: onExpand! } : undefined} />}
      {grip && <RowGrip name={name} ticked={ticked} showCheckbox={showCheckbox} onDown={onGripDown!} onClick={onGripClick!} onMore={contextual ? onMore : undefined} />}
      {showDetails && (
        // Indented under the title column: past the leading slot, the checkbox and the time column (row-expand D3).
        // The id lives here, so `aria-controls` names an element while the lazy details still load.
        <div id={detailsId} role="group" aria-label={t('Details of {title}', { title: name })} className={`min-w-0 basis-full ps-[calc(var(--row-lead)+1.75rem)] ${column ? 'md:ps-[calc(var(--row-lead)+2.25rem+var(--row-time-w))]' : ''}`}>
          <Suspense fallback={null}>
            <RowDetails task={task} readOnly={readOnly} childrenShown={!!onToggleCollapse && hasChildren && !collapsed} onOpen={() => onOpen()} />
          </Suspense>
        </div>
      )}
      {swipe && swiping.layers}
    </li>
  )
}

/**
 * A row's fold arrow (list-alignment D1), in a leading slot that takes no width: it hangs
 * before the checkbox, 4 px clear of it on a fine pointer, so its 2 px focus ring keeps a gap; on a coarse pointer its 44 px
 * area ends where the checkbox's begins and reaches back over the indent and the page's
 * gutter (phone-row-controls D2), its glyph at the end of the area.
 */
export function FoldButton({ collapsed, onToggle, label, attrs }: { collapsed: boolean; onToggle: () => void; label: string; attrs?: Record<`data-${string}`, string> }) {
  return (
    <span className="relative flex w-0 self-stretch">
      <button type="button" aria-label={label} aria-expanded={!collapsed} onClick={onToggle} {...attrs}
        className="group/fold absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-chip text-faint hover:bg-sunken hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus dark:hover:bg-raised end-[calc(0.25rem-var(--row-lead))] h-6 w-5 pointer-coarse:end-[calc(0.75rem-var(--row-lead))] pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:justify-end pointer-coarse:hover:bg-transparent pointer-coarse:focus-visible:outline-transparent pointer-coarse:active:animate-none">
        {/* On touch the ring is the glyph's 28 px circle, not the 44 px area's square (its outline turns transparent), 2 px clear of the checkbox. */}
        <span data-fold-mark className="pointer-events-none flex items-center justify-center rounded-full pointer-coarse:-me-2 pointer-coarse:size-7 pointer-coarse:shrink-0 pointer-coarse:group-active/fold:bg-selected pointer-coarse:group-focus-visible/fold:outline-2 pointer-coarse:group-focus-visible/fold:outline-focus"><Icon name="chevron-right" size="xs" className={`transition-transform duration-(--duration-ui) ${collapsed ? '' : 'rotate-90'}`} /></span>
      </button>
    </span>
  )
}

/** A row's inline-start padding at a depth (list-alignment D1): the 8 px inset, then one checkbox and its gap per level. */
export const rowIndent = (depth: number): string => `${Math.min(depth, MAX_INDENT) * ROW_STEP_REM + 0.5}rem`

/**
 * The row's selection box, drawn by the app rather than the platform (bulk-actions on
 * touch): it fills the same 20 px slot as the completion circle it stands in for,
 * identically on every device, instead of taking whatever size and offset the browser
 * gave the native control.
 */
function RowTick({ name, ticked, showCheckbox, onTick }: { name: string; ticked: boolean; showCheckbox?: boolean; onTick: (range: boolean) => void }) {
  return (
    <label className={`absolute inset-0 cursor-pointer items-center justify-center pointer-fine:-inset-0.5 pointer-coarse:-inset-3.5 ${showCheckbox || ticked ? 'inline-flex' : 'hidden'}`}>
      <input type="checkbox" className="row-tick size-5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" checked={ticked} aria-label={t('Select {title}', { title: name })} data-tick
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); onTick(e.shiftKey) }} onChange={() => {}} />
    </label>
  )
}

/**
 * The touch grip at a row's right edge (task-row-context-menu follow-up, bulk-actions
 * on touch): a tap ticks the row and enters Select mode, a hold selects it, a hold
 * then a move drags — so the row body's own press stays tap-to-open, swipe and
 * hold-for-menu, and never selects words under the finger. A coarse pointer only
 * (hidden before it renders): a fine pointer drags the row anywhere and ticks through
 * the same box as before.
 */
function RowGrip({ name, ticked, showCheckbox, onDown, onClick, onMore }: { name: string; ticked: boolean; showCheckbox?: boolean; onDown: (e: React.PointerEvent<HTMLElement>) => void; onClick: () => void; onMore?: (from: HTMLElement) => void }) {
  // While Select mode shows the checkboxes the tick box is the row's one announced
  // control: the grip leaves the tree and the tab order, so TalkBack and VoiceOver do
  // not stop on two controls with the same name (bulk-actions on touch).
  const quiet = !onMore && !!(showCheckbox || ticked)
  return (
    <span data-row-grip="" className="me-1 hidden h-5 w-5 shrink-0 items-center justify-center self-start pointer-coarse:flex">
      <button
        type="button"
        aria-label={onMore ? t('More actions') : t('Select {title}', { title: name })}
        aria-pressed={onMore ? undefined : ticked}
        aria-hidden={quiet || undefined}
        tabIndex={quiet ? -1 : undefined}
        // A hold then a move drags the row: the row's own alternatives (accessibility-aa D3).
        data-drag-id="task-row"
        onPointerDown={(e) => { e.stopPropagation(); onDown(e) }}
        onClick={onMore ? (e) => onMore(e.currentTarget) : onClick}
        className="touch-target press-selected press-inset pointer-coarse:-m-3 flex select-none items-center justify-center rounded-chip pointer-coarse:rounded-full text-faint touch-none hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Icon name="grip-vertical" size="sm" />
      </button>
    </span>
  )
}

/**
 * Measures a departing row so its collapse starts from its own height (motion-v2 D3),
 * where the browser cannot animate from `auto` itself (`interpolate-size`): measuring
 * laid out the list in the commit that drew the ghost (about 15 ms in the phone profile
 * of the 2,000-row list, incremental-list-updates).
 */
function useRowHeight(departing: boolean) {
  const ref = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (departing && el && !animatesAuto()) el.style.setProperty('--row-h', `${el.offsetHeight}px`)
  }, [departing])
  return ref
}

const animatesAuto = (): boolean => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('interpolate-size', 'allow-keywords')

/** The board card: the same row data as a card (sections-and-boards "Card content"). */
export function TaskCard(props: Omit<TaskRowProps, 'shape'>) {
  return <TaskRow {...props} shape="card" />
}
